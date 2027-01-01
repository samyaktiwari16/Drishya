import { useCallback, useEffect, useRef, useState } from "react";
import {
  LiveKitRoom,
  VideoConference,
  useAudioPlayback,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { ConnectionState, RoomEvent, Track } from "livekit-client";
import {
  AlertTriangle,
  ArrowLeft,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  Users,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import meetingsApi from "../services/meetingsApi";

const AUDIO_CAPTURE_DEFAULTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

// Module-level constants prevent LiveKitRoom from recreating the Room instance on re-render
const LIVEKIT_ROOM_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  audioCaptureDefaults: AUDIO_CAPTURE_DEFAULTS,
  publishDefaults: {
    dtx: true,
    red: true,
  },
};

const LIVEKIT_CONNECT_OPTIONS = {
  autoSubscribe: true,
};

/**
 * Ensures reliable two-way voice and Google Meet-style host mic moderation inside LiveKitRoom:
 * 1) Publishes microphone FIRST, independently of camera, so a webcam failure
 *    or camera denial never prevents voice from working both ways.
 * 2) Explicitly subscribes to remote audio tracks on TrackPublished as a safeguard.
 * 3) Detects browser autoplay blocking (canPlayAudio === false) and provides both
 *    a visible "Enable Voice" button and automatic unlock on the next user gesture.
 * 4) Gives the meeting conductor (isRoomHost) single-click Mute All / Unmute All
 *    and per-participant Mute / Unmute controls via POST /meetings/moderate/.
 * 5) Listens for trusted server-originated moderation data packets (participant === undefined)
 *    to sync local mic UI and display an "Unmute Now" prompt when requested by the host.
 */
function TwoWayAudioController({
  meetingId,
  wantAudio,
  wantVideo,
  isRoomHost,
  roomName,
  onMediaWarning,
}) {
  const room = useRoomContext();
  const { canPlayAudio, startAudio } = useAudioPlayback();
  const { isMicrophoneEnabled } = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const micTracks = useTracks([{ source: Track.Source.Microphone, withPlaceholder: false }]);

  const [micError, setMicError] = useState("");
  const [enablingMic, setEnablingMic] = useState(false);
  const [canPublish, setCanPublish] = useState(true);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(false);
  const [moderatingKey, setModeratingKey] = useState(""); // "" | "all-mute" | "all-unmute" | identity
  const [unmutePrompt, setUnmutePrompt] = useState(null); // { by: string } | null
  const publishedInitialRef = useRef(false);
  const hostMutedRef = useRef(false);

  const remoteAudioCount = micTracks.filter(
    (t) => !t.participant.isLocal && t.publication?.isSubscribed && !t.publication?.isMuted
  ).length;

  const getParticipantMicState = useCallback(
    (participant) => {
      const trackRef = micTracks.find((t) => t.participant.identity === participant.identity);
      if (trackRef?.publication) {
        return {
          hasTrack: true,
          isMuted: Boolean(trackRef.publication.isMuted),
        };
      }
      const pubs = Array.from(participant.audioTrackPublications.values());
      const micPub = pubs.find((p) => p.source === Track.Source.Microphone);
      if (!micPub) return { hasTrack: false, isMuted: true };
      return { hasTrack: true, isMuted: Boolean(micPub.isMuted) };
    },
    [micTracks]
  );

  const handleEnableMic = useCallback(async () => {
    if (!room) return;
    setEnablingMic(true);
    setMicError("");
    try {
      await room.localParticipant.setMicrophoneEnabled(true, AUDIO_CAPTURE_DEFAULTS);
      hostMutedRef.current = false;
      setUnmutePrompt(null);
      toast.success("Microphone is live.");
    } catch (err) {
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone permission denied. Allow microphone access in browser settings."
          : err?.name === "NotFoundError"
          ? "No microphone detected on this device."
          : err?.message || "Could not start microphone.";
      setMicError(msg);
      onMediaWarning?.(msg);
      toast.error(msg);
    } finally {
      setEnablingMic(false);
    }
  }, [room, onMediaWarning]);

  const handleUnlockAudio = useCallback(async () => {
    if (!room) return;
    try {
      await startAudio();
    } catch {
      try {
        await room.startAudio();
      } catch {
        // Browser may still require a direct click gesture
      }
    }
  }, [room, startAudio]);

  const handleModerate = useCallback(
    async (action, targetIdentity = "all", targetName = "all participants") => {
      if (!isRoomHost || !meetingId) return;
      const busyKey = targetIdentity === "all" ? `all-${action}` : targetIdentity;
      setModeratingKey(busyKey);
      try {
        const res = await meetingsApi.moderateMic(meetingId, action, targetIdentity);
        const count = res.data?.affected_identities?.length ?? 0;
        if (targetIdentity === "all") {
          toast.success(
            action === "mute"
              ? `Muted ${count} participant(s).`
              : `Sent unmute request to ${count} participant(s).`
          );
        } else {
          toast.success(
            action === "mute"
              ? `Muted ${targetName}.`
              : `Requested ${targetName} to unmute.`
          );
        }
      } catch (err) {
        toast.error(
          err?.response?.data?.detail || `Failed to ${action} ${targetName}.`
        );
      } finally {
        setModeratingKey("");
      }
    },
    [isRoomHost, meetingId]
  );

  // Publish mic FIRST (sequentially before camera), enforce remote audio subscriptions,
  // and handle trusted server-originated moderation commands.
  useEffect(() => {
    if (!room) return;

    const ensureRemoteAudioSubscribed = (publication) => {
      if (
        publication &&
        publication.kind === Track.Kind.Audio &&
        !publication.isSubscribed
      ) {
        try {
          publication.setSubscribed(true);
        } catch {
          // Ignore if room is disconnecting
        }
      }
    };

    const syncPermissions = () => {
      const allowed = room.localParticipant.permissions?.canPublish;
      setCanPublish(allowed !== false);
    };

    const publishMediaSequentially = async () => {
      syncPermissions();
      if (publishedInitialRef.current) return;
      publishedInitialRef.current = true;

      // Unlock playback immediately if browser permits it
      room.startAudio().catch(() => {});

      // Ensure already-present remote audio tracks are subscribed
      room.remoteParticipants.forEach((p) => {
        p.audioTrackPublications.forEach((pub) => ensureRemoteAudioSubscribed(pub));
      });

      const allowed = room.localParticipant.permissions?.canPublish !== false;
      if (!allowed) {
        onMediaWarning?.(
          "You joined in listen-only mode (microphone publishing is disabled by the host)."
        );
        return;
      }

      // 1) Microphone FIRST — isolated so camera errors never block two-way voice
      if (wantAudio) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true, AUDIO_CAPTURE_DEFAULTS);
          setMicError("");
        } catch (err) {
          const msg =
            err?.name === "NotAllowedError"
              ? "Microphone permission denied. Click 'Retry Mic' after allowing access."
              : err?.name === "NotFoundError"
              ? "No microphone found. You can still listen and chat."
              : err?.message || "Microphone could not start. Click 'Retry Mic'.";
          setMicError(msg);
          onMediaWarning?.(msg);
        }
      }

      // 2) Camera SECOND — independent failure handling
      if (wantVideo) {
        try {
          await room.localParticipant.setCameraEnabled(true);
        } catch (err) {
          const camMsg =
            err?.name === "NotAllowedError"
              ? "Camera permission denied — voice is still active."
              : err?.name === "NotFoundError"
              ? "No camera detected — voice is still active."
              : "Camera unavailable — voice is still active.";
          onMediaWarning?.(camMsg);
        }
      }
    };

    const handleTrackPublished = (publication) => {
      ensureRemoteAudioSubscribed(publication);
    };

    const handleConnected = () => {
      publishMediaSequentially();
    };

    const handlePermissionsChanged = () => {
      syncPermissions();
    };

    const handleDataReceived = async (payload, senderParticipant, _kind, topic) => {
      if (topic !== "drishya-moderation") return;
      // Only trust server-originated moderation messages (senderParticipant is undefined)
      if (senderParticipant) return;

      let msg;
      try {
        msg = JSON.parse(new TextDecoder().decode(payload));
      } catch {
        return;
      }
      if (msg?.type !== "host_mic_control") return;

      const byLabel = msg.by || "The host";

      if (msg.action === "mute") {
        hostMutedRef.current = true;
        setUnmutePrompt(null);
        try {
          await room.localParticipant.setMicrophoneEnabled(false);
        } catch {
          // Server already muted the published track
        }
        toast.info(`${byLabel} muted your microphone.`);
      } else if (msg.action === "unmute") {
        if (hostMutedRef.current) {
          try {
            await room.localParticipant.setMicrophoneEnabled(true, AUDIO_CAPTURE_DEFAULTS);
            hostMutedRef.current = false;
            setUnmutePrompt(null);
            toast.success(`${byLabel} unmuted your microphone.`);
            return;
          } catch {
            // Browser requires direct user click gesture; fall through to prompt banner
          }
        }
        setUnmutePrompt({ by: byLabel });
        toast.info(`${byLabel} asked you to unmute your microphone.`);
      }
    };

    room.on(RoomEvent.Connected, handleConnected);
    room.on(RoomEvent.TrackPublished, handleTrackPublished);
    room.on(RoomEvent.ParticipantPermissionsChanged, handlePermissionsChanged);
    room.on(RoomEvent.DataReceived, handleDataReceived);

    if (room.state === ConnectionState.Connected) {
      publishMediaSequentially();
    }

    return () => {
      room.off(RoomEvent.Connected, handleConnected);
      room.off(RoomEvent.TrackPublished, handleTrackPublished);
      room.off(RoomEvent.ParticipantPermissionsChanged, handlePermissionsChanged);
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room, wantAudio, wantVideo, onMediaWarning]);

  // Auto-unlock remote audio playback on the user's very next click/tap/keypress
  useEffect(() => {
    if (!room || canPlayAudio) return;

    const unlock = () => {
      handleUnlockAudio();
    };

    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, [room, canPlayAudio, handleUnlockAudio]);

  return (
    <div className="mb-2 space-y-2">
      {/* High-visibility unlock bar when browser blocks incoming call audio */}
      {!canPlayAudio && (
        <button
          type="button"
          onClick={handleUnlockAudio}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-lg transition-colors cursor-pointer"
        >
          <VolumeX size={16} />
          <span>Browser muted incoming voice — Tap here to enable 2-way audio</span>
        </button>
      )}

      {/* Host Unmute Request Banner for participants */}
      {unmutePrompt && !isMicrophoneEnabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/70 px-4 py-2.5 text-xs text-emerald-100 shadow-lg">
          <span className="inline-flex items-center gap-2 font-medium">
            <Mic size={15} className="text-emerald-400 shrink-0" />
            <span>
              <strong>{unmutePrompt.by}</strong> asked you to unmute your microphone.
            </span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleEnableMic}
              disabled={enablingMic}
              className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-50"
            >
              {enablingMic ? "Enabling…" : "Unmute Now"}
            </button>
            <button
              type="button"
              onClick={() => setUnmutePrompt(null)}
              aria-label="Dismiss prompt"
              className="rounded-lg p-1 text-emerald-300 hover:bg-emerald-900/60 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Compact live two-way audio status + host moderation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {!canPublish ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
              <MicOff size={13} />
              <span>Listen-only mode</span>
            </span>
          ) : micError ? (
            <button
              type="button"
              onClick={handleEnableMic}
              disabled={enablingMic}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <MicOff size={12} />
              <span>{enablingMic ? "Starting Mic…" : "Mic blocked — Retry Mic"}</span>
            </button>
          ) : isMicrophoneEnabled ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <Mic size={13} />
              <span>Your Mic: Live</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={handleEnableMic}
              disabled={enablingMic}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-300 hover:text-emerald-300 cursor-pointer disabled:opacity-50"
            >
              <MicOff size={13} className="text-rose-400" />
              <span>{enablingMic ? "Enabling…" : "Your Mic: Muted (Click to unmute)"}</span>
            </button>
          )}

          <span className="inline-flex items-center gap-1.5 font-semibold">
            {canPlayAudio ? (
              <>
                <Volume2 size={13} className="text-emerald-400" />
                <span className="text-emerald-400">Speakers: On</span>
              </>
            ) : (
              <button
                type="button"
                onClick={handleUnlockAudio}
                className="inline-flex items-center gap-1 text-amber-300 underline cursor-pointer"
              >
                <VolumeX size={13} />
                <span>Speakers: Blocked (Tap)</span>
              </button>
            )}
          </span>

          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <Users size={13} />
            <span>
              {remoteParticipants.length} remote
              {remoteParticipants.length > 0 &&
                ` • ${remoteAudioCount} mic${remoteAudioCount === 1 ? "" : "s"} active`}
            </span>
          </span>
        </div>

        {/* Host-Only Google Meet Style Mic Controls */}
        {isRoomHost && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="hidden lg:inline-flex items-center gap-1 font-semibold text-emerald-400 mr-1">
              <ShieldCheck size={13} />
              <span>Host ({roomName})</span>
            </span>

            <button
              type="button"
              onClick={() => handleModerate("mute", "all")}
              disabled={remoteParticipants.length === 0 || moderatingKey !== ""}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-600/20 hover:bg-rose-600 hover:text-white px-2.5 py-1 font-bold text-rose-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Mute all participants' microphones"
            >
              <MicOff size={12} />
              <span>{moderatingKey === "all-mute" ? "Muting…" : "Mute All"}</span>
            </button>

            <button
              type="button"
              onClick={() => handleModerate("unmute", "all")}
              disabled={remoteParticipants.length === 0 || moderatingKey !== ""}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600 hover:text-white px-2.5 py-1 font-bold text-emerald-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Unmute / request unmute for all participants"
            >
              <Mic size={12} />
              <span>{moderatingKey === "all-unmute" ? "Unmuting…" : "Unmute All"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowParticipantsPanel((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                showParticipantsPanel
                  ? "border-emerald-500 bg-emerald-600 text-white"
                  : "border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/60"
              }`}
              title="Manage individual participant microphones"
            >
              <Users size={12} />
              <span>Controls ({remoteParticipants.length})</span>
            </button>
          </div>
        )}
      </div>

      {/* Host-Only Individual Participant Mic Control Panel */}
      {isRoomHost && showParticipantsPanel && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/95 p-3.5 shadow-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-400" />
                <span>Participant Microphone Controls</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Mute or unmute individual participants, or use Mute All / Unmute All above.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowParticipantsPanel(false)}
              aria-label="Close participant controls"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {remoteParticipants.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-400">
              No other participants have joined yet.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-48 overflow-y-auto pr-1">
              {remoteParticipants.map((p) => {
                const micState = getParticipantMicState(p);
                const label = p.name || p.identity;
                const isBusy = moderatingKey === p.identity;
                const nextAction = micState.isMuted ? "unmute" : "mute";

                return (
                  <div
                    key={p.identity}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{label}</p>
                      <p
                        className={`text-[10px] font-medium ${
                          !micState.hasTrack
                            ? "text-slate-500"
                            : micState.isMuted
                            ? "text-rose-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {!micState.hasTrack
                          ? "Mic not active"
                          : micState.isMuted
                          ? "Muted"
                          : "Speaking / Live"}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy || moderatingKey.startsWith("all-")}
                      onClick={() => handleModerate(nextAction, p.identity, label)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 ${
                        micState.isMuted
                          ? "border-emerald-500/40 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          : "border-rose-500/40 bg-rose-600/20 text-rose-300 hover:bg-rose-600 hover:text-white"
                      }`}
                    >
                      {micState.isMuted ? <Mic size={12} /> : <MicOff size={12} />}
                      <span>
                        {isBusy ? "…" : micState.isMuted ? "Unmute" : "Mute"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Reusable LiveKit Cloud video conferencing room for Drishya.
 * Fetches a short-lived JWT from POST /meetings/token/ using the shared api.js client.
 */
export default function DrishyaMeetingRoom({
  meetingId,
  roomTitle = "Drishya Meeting",
  onDisconnected,
  onBack,
  video = true,
  audio = true,
  className = "",
}) {
  const [connection, setConnection] = useState(null); // { token, url, room, is_host, is_room_host, can_publish }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const handleBack = useCallback(() => {
    setConnection(null);
    if (onBack) {
      onBack();
    } else {
      onDisconnected?.();
    }
  }, [onBack, onDisconnected]);

  useEffect(() => {
    let active = true;

    const fetchToken = async () => {
      if (!meetingId) {
        if (active) {
          setError("Invalid meeting ID.");
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setError("");
      setMediaError("");

      try {
        const res = await meetingsApi.getLiveKitToken(meetingId);
        if (!active) return;

        const data = res.data || {};
        const serverUrl = (data.url || import.meta.env.VITE_LIVEKIT_URL || "").trim();

        if (!data.token) {
          setError("Server did not return a valid LiveKit access token.");
          setConnection(null);
          return;
        }
        if (!serverUrl) {
          setError(
            "LiveKit server URL is missing. Configure LIVEKIT_URL on the backend or VITE_LIVEKIT_URL on the frontend."
          );
          setConnection(null);
          return;
        }

        setConnection({
          token: data.token,
          url: serverUrl,
          room: data.room,
          is_host: Boolean(data.is_host),
          is_room_host: Boolean(data.is_room_host),
          can_publish: data.can_publish !== false,
        });
      } catch (err) {
        if (!active) return;
        const status = err?.response?.status;
        const detail = err?.response?.data?.detail;
        if (status === 401) {
          setError("Your session has expired. Please sign in again to join this meeting.");
        } else if (status === 403) {
          setError(detail || "You are not authorized to join this meeting.");
        } else if (status === 503) {
          setError(detail || "LiveKit video service is not configured on the server yet.");
        } else {
          setError(detail || "Unable to connect to the LiveKit meeting room.");
        }
        setConnection(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchToken();

    return () => {
      active = false;
    };
  }, [meetingId, retryCount]);

  const handleRoomDisconnected = useCallback(() => {
    setConnection(null);
    onDisconnected?.();
  }, [onDisconnected]);

  const handleMediaDeviceFailure = useCallback((failure) => {
    const label = failure ? String(failure) : "permission denied or unavailable";
    const msg = `Camera/microphone issue (${label}). Check browser permissions and click 'Retry Mic' if needed.`;
    setMediaError(msg);
    toast.warning(msg);
  }, []);

  const handleRoomError = useCallback((err) => {
    const msg = err?.message || "A LiveKit connection error occurred.";
    toast.error(msg);
    if (/permission|denied|notallowed/i.test(msg)) {
      setMediaError(
        "Camera or microphone permission was denied. Allow access in browser settings to speak or share video."
      );
    }
  }, []);

  if (loading) {
    return (
      <div
        className={`h-[80vh] w-full rounded-xl border border-slate-800 bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-200 ${className}`}
      >
        <div className="size-10 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
        <p className="text-sm font-semibold">Connecting to {roomTitle}…</p>
        <p className="text-xs text-slate-400">Requesting secure LiveKit session token</p>
      </div>
    );
  }

  if (error || !connection) {
    return (
      <div
        className={`h-[80vh] w-full rounded-xl border border-slate-800 bg-slate-950 flex items-center justify-center p-6 ${className}`}
      >
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-7 text-center space-y-4 shadow-2xl">
          <div className="mx-auto size-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
            <VideoOff size={26} />
          </div>
          <h2 className="text-lg font-bold text-white">Unable to Join Meeting</h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {error || "No active LiveKit connection available."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Back to Meetings</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-2.5 ${className}`}>
      {mediaError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3.5 py-2 text-xs text-amber-200">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0 text-amber-400" />
            <span>{mediaError}</span>
          </span>
        </div>
      )}

      {/* audio/video are published sequentially by TwoWayAudioController so camera issues never block mic */}
      <LiveKitRoom
        token={connection.token}
        serverUrl={connection.url}
        connect={true}
        audio={false}
        video={false}
        options={LIVEKIT_ROOM_OPTIONS}
        connectOptions={LIVEKIT_CONNECT_OPTIONS}
        onDisconnected={handleRoomDisconnected}
        onMediaDeviceFailure={handleMediaDeviceFailure}
        onError={handleRoomError}
        className="w-full"
      >
        <TwoWayAudioController
          meetingId={meetingId}
          wantAudio={audio}
          wantVideo={video}
          isRoomHost={connection.is_room_host}
          roomName={connection.room}
          onMediaWarning={setMediaError}
        />

        <div
          data-lk-theme="default"
          className="h-[78vh] w-full rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl"
        >
          <VideoConference />
        </div>
      </LiveKitRoom>
    </div>
  );
}
