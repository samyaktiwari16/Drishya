import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Hand,
  MessageSquare,
  Users,
  PhoneOff,
  Copy,
  Check,
  Send,
  ShieldCheck,
  GraduationCap,
  Radio,
  ArrowLeft,
  X,
  Sparkles,
  Power,
  Volume2,
  WifiOff,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import meetingsApi from "../../services/meetingsApi";

function buildDefaultIceServers() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun4.l.google.com:19302" },
  ];
  const turnRaw = import.meta.env?.VITE_TURN_URLS || "";
  const turnUrls = turnRaw
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);
  if (turnUrls.length > 0) {
    const entry = { urls: turnUrls.length > 1 ? turnUrls : turnUrls[0] };
    if (import.meta.env?.VITE_TURN_USERNAME) {
      entry.username = import.meta.env.VITE_TURN_USERNAME;
    }
    if (import.meta.env?.VITE_TURN_CREDENTIAL) {
      entry.credential = import.meta.env.VITE_TURN_CREDENTIAL;
    }
    servers.push(entry);
  }
  return servers;
}

const DEFAULT_ICE_SERVERS = buildDefaultIceServers();

const AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

const VIDEO_CONSTRAINTS = {
  facingMode: "user",
  width: { ideal: 1280 },
  height: { ideal: 720 },
};

function VideoTile({
  stream,
  participant,
  isLocal,
  isSpotlight,
  connState,
  onAudioBlocked,
  audioUnlockNonce,
  turnConfigured,
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const videoTrackKeyRef = useRef("");
  const audioTrackKeyRef = useRef("");

  // Bind video tracks only when the video track IDs actually change
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const videoTracks = stream ? stream.getVideoTracks().filter((t) => t.readyState !== "ended") : [];
    const nextKey = videoTracks.map((t) => t.id).sort().join(",");
    if (videoTrackKeyRef.current !== nextKey) {
      videoTrackKeyRef.current = nextKey;
      videoEl.srcObject = videoTracks.length ? new MediaStream(videoTracks) : null;
    }
    if (videoTracks.length) {
      videoEl.play().catch(() => {});
    }
  }, [stream]);

  // Bind remote audio tracks separately so video/snapshot updates never reset audio playback
  useEffect(() => {
    const audioEl = audioRef.current;
    if (isLocal || !audioEl) return;
    const audioTracks = stream ? stream.getAudioTracks().filter((t) => t.readyState !== "ended") : [];
    const nextKey = audioTracks.map((t) => t.id).sort().join(",");
    if (audioTrackKeyRef.current !== nextKey) {
      audioTrackKeyRef.current = nextKey;
      audioEl.srcObject = audioTracks.length ? new MediaStream(audioTracks) : null;
    }
    audioEl.muted = false;
    audioEl.volume = 1;
    if (audioTracks.length) {
      audioEl
        .play()
        .then(() => {
          onAudioBlocked?.(false);
        })
        .catch((err) => {
          if (err?.name === "NotAllowedError") {
            onAudioBlocked?.(true);
          }
        });
    }
  }, [stream, isLocal, audioUnlockNonce, onAudioBlocked]);

  const hasLiveVideoTrack =
    Boolean(stream) &&
    stream.getVideoTracks().some((t) => t.enabled && t.readyState === "live");
  const showVideo =
    hasLiveVideoTrack &&
    (participant?.is_screen_sharing || !participant?.is_camera_off);

  const displayName = participant?.full_name || participant?.username || "Participant";
  const roleLabel = participant?.role || "";

  const connBadge =
    !isLocal && connState && connState !== "connected"
      ? connState === "failed"
        ? {
            label: turnConfigured ? "Connection failed" : "Connection failed (TURN needed)",
            cls: "bg-rose-600/90 text-white border-rose-400/50",
          }
        : connState === "reconnecting"
        ? {
            label: "Reconnecting…",
            cls: "bg-amber-500/90 text-slate-950 border-amber-300/60",
          }
        : {
            label: "Connecting…",
            cls: "bg-slate-800/90 text-slate-200 border-slate-600/60",
          }
      : null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border bg-slate-900 flex items-center justify-center transition-all ${
        isSpotlight
          ? "border-emerald-500/60 shadow-2xl shadow-emerald-950/50 col-span-full row-span-2 min-h-[320px] sm:min-h-[420px]"
          : participant?.is_hand_raised
          ? "border-amber-400/80 shadow-lg shadow-amber-950/30 min-h-[210px] sm:min-h-[250px]"
          : "border-slate-800 hover:border-slate-700 min-h-[210px] sm:min-h-[250px]"
      }`}
    >
      {/* Dedicated Audio Playback for Remote Peers (stays active even when camera is off) */}
      {!isLocal && <audio ref={audioRef} autoPlay playsInline className="sr-only" />}

      {/* Live WebRTC Video Stream (never display:none so hardware decoder stays active) */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`size-full object-cover ${isLocal && !participant?.is_screen_sharing ? "-scale-x-100" : ""} ${
          showVideo ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"
        }`}
      />

      {/* Fallback Avatar when Camera is Off or Unavailable */}
      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-3 p-6 text-center z-0">
          <div className="relative">
            <div className="size-20 sm:size-24 rounded-full bg-linear-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-2xl sm:text-3xl font-extrabold text-white shadow-xl border-4 border-slate-800">
              {displayName.charAt(0).toUpperCase()}
            </div>
            {!participant?.is_muted && (
              <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-emerald-500 text-slate-950 border-2 border-slate-900">
                <Mic size={12} />
              </span>
            )}
          </div>
          <div>
            <p className="text-sm font-bold text-white">{displayName}</p>
            <p className="text-[11px] text-slate-400">
              {participant?.is_muted ? "Camera Off • Muted" : "Camera Off • Audio Active"}
            </p>
          </div>
        </div>
      )}

      {/* Top Left Badges: Hand Raised / Screen Share / Connection State */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 z-10 max-w-[90%]">
        {participant?.is_hand_raised && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 text-slate-950 px-2.5 py-1 text-[11px] font-bold shadow-md animate-bounce">
            <Hand size={12} />
            <span>Hand Raised</span>
          </span>
        )}
        {participant?.is_screen_sharing && (
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 text-white px-2.5 py-1 text-[11px] font-bold shadow-md">
            <MonitorUp size={12} />
            <span>Presenting</span>
          </span>
        )}
        {connBadge && (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold shadow-md backdrop-blur-md ${connBadge.cls}`}
          >
            {connState === "failed" && <WifiOff size={11} />}
            <span>{connBadge.label}</span>
          </span>
        )}
      </div>

      {/* Bottom Name & Mic Pill */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-xl bg-slate-950/80 backdrop-blur-md px-3 py-1.5 border border-white/10 max-w-[85%]">
          <span className="text-xs font-bold text-white truncate">
            {displayName} {isLocal ? "(You)" : ""}
          </span>
          {roleLabel && (
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300 border border-emerald-500/30 shrink-0">
              {roleLabel}
            </span>
          )}
        </div>

        <div
          className={`flex size-8 items-center justify-center rounded-xl backdrop-blur-md border shrink-0 ${
            participant?.is_muted
              ? "bg-rose-600/90 border-rose-400/50 text-white"
              : "bg-slate-950/80 border-white/10 text-emerald-400"
          }`}
        >
          {participant?.is_muted ? <MicOff size={14} /> : <Mic size={14} />}
        </div>
      </div>
    </div>
  );
}

export default function VideoMeetPage() {
  const { roomCode } = useParams();
  const navigate = useNavigate();

  const normalizedCode = (roomCode || "").trim().toUpperCase();

  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [room, setRoom] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);

  // Pre-join lobby vs active call state
  const [joined, setJoined] = useState(false);

  // Local media controls
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [mediaWarning, setMediaWarning] = useState("");
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioUnlockNonce, setAudioUnlockNonce] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [syncError, setSyncError] = useState("");
  const [turnConfigured, setTurnConfigured] = useState(
    Boolean(import.meta.env?.VITE_TURN_URLS)
  );
  const [peerConnStates, setPeerConnStates] = useState({});

  // Sidebars
  const [sidePanel, setSidePanel] = useState(null); // null | "chat" | "participants"
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [copied, setCopied] = useState(false);

  // WebRTC & Live Flag Refs
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const [localStreamState, setLocalStreamState] = useState(null);
  const peersRef = useRef({}); // { [peerUserId]: RTCPeerConnection }
  const peerJoinedAtRef = useRef({}); // { [peerUserId]: string }
  const disconnectTimersRef = useRef({}); // { [peerUserId]: timeoutId }
  const peerConnStatesRef = useRef({}); // { [peerUserId]: string }
  const remoteStreamsRef = useRef({}); // { [peerUserId]: MediaStream }
  const pendingIceRef = useRef({}); // { [peerUserId]: RTCIceCandidateInit[] }
  const makingOfferRef = useRef({}); // { [peerUserId]: boolean }
  const ignoreOfferRef = useRef({}); // { [peerUserId]: boolean }
  const [remoteStreams, setRemoteStreams] = useState({}); // { [peerUserId]: MediaStream }
  const outgoingSignalsRef = useRef([]);
  const lastSignalIdRef = useRef(0);
  const lastMsgIdRef = useRef(0);
  const lastSyncErrorToastRef = useRef(0);
  const lobbyVideoRef = useRef(null);
  const chatEndRef = useRef(null);

  const isMutedRef = useRef(isMuted);
  const isCameraOffRef = useRef(isCameraOff);
  const isHandRaisedRef = useRef(isHandRaised);
  const isScreenSharingRef = useRef(isScreenSharing);
  const joinedRef = useRef(joined);
  const triggerSyncRef = useRef(null);
  const iceFlushTimerRef = useRef(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    isCameraOffRef.current = isCameraOff;
  }, [isCameraOff]);
  useEffect(() => {
    isHandRaisedRef.current = isHandRaised;
  }, [isHandRaised]);
  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);
  useEffect(() => {
    joinedRef.current = joined;
  }, [joined]);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "STUDENT"
  ).toUpperCase();
  const username =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "User";

  // 1. Load room details & initialize preview camera
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      setLoading(true);
      setAccessError("");
      try {
        const res = await meetingsApi.getRoomDetail(normalizedCode);
        if (!mounted) return;
        setRoom(res.data.room);
        setParticipants(res.data.participants || []);
        setMessages(res.data.messages || []);
        setCurrentUserId(res.data.current_user_id);

        if (res.data.messages?.length) {
          lastMsgIdRef.current = res.data.messages[res.data.messages.length - 1].id;
        }

        if (res.data.room?.status === "ENDED") {
          setAccessError("This class or meeting has already ended.");
          setLoading(false);
          return;
        }
      } catch (err) {
        if (!mounted) return;
        setAccessError(
          err.response?.data?.detail || "You cannot access this video room or the code is invalid."
        );
        setLoading(false);
        return;
      }

      // Load dynamic STUN + optional TURN ICE server config from backend
      try {
        const iceRes = await meetingsApi.getIceServers();
        if (mounted && Array.isArray(iceRes.data?.iceServers) && iceRes.data.iceServers.length > 0) {
          iceServersRef.current = iceRes.data.iceServers;
          setTurnConfigured(Boolean(iceRes.data.turn_configured));
        }
      } catch {
        // Fallback to DEFAULT_ICE_SERVERS (Google STUN + optional VITE_TURN_*)
      }

      // Attempt camera & microphone access with graceful fallback
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: VIDEO_CONSTRAINTS,
            audio: AUDIO_CONSTRAINTS,
          });
          if (!mounted) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          stream.getAudioTracks().forEach((t) => {
            t.enabled = !isMutedRef.current;
          });
          stream.getVideoTracks().forEach((t) => {
            t.enabled = !isCameraOffRef.current;
          });
          localStreamRef.current = stream;
          setLocalStreamState(stream);
        } else {
          setIsCameraOff(true);
          setIsMuted(true);
          setMediaWarning("Camera/microphone API unavailable (requires HTTPS or localhost). Joined in viewer/chat mode.");
        }
      } catch {
        // Fallback 1: try audio-only
        try {
          if (navigator.mediaDevices?.getUserMedia) {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: AUDIO_CONSTRAINTS,
              video: false,
            });
            if (!mounted) {
              audioOnly.getTracks().forEach((t) => t.stop());
              return;
            }
            audioOnly.getAudioTracks().forEach((t) => {
              t.enabled = !isMutedRef.current;
            });
            localStreamRef.current = audioOnly;
            setLocalStreamState(audioOnly);
            setIsCameraOff(true);
            setMediaWarning("Camera not detected. Audio & Chat enabled.");
          } else {
            throw new Error("no mediaDevices");
          }
        } catch {
          // Fallback 2: try video-only
          try {
            if (navigator.mediaDevices?.getUserMedia) {
              const videoOnly = await navigator.mediaDevices.getUserMedia({
                video: VIDEO_CONSTRAINTS,
                audio: false,
              });
              if (!mounted) {
                videoOnly.getTracks().forEach((t) => t.stop());
                return;
              }
              videoOnly.getVideoTracks().forEach((t) => {
                t.enabled = !isCameraOffRef.current;
              });
              localStreamRef.current = videoOnly;
              setLocalStreamState(videoOnly);
              setIsMuted(true);
              setMediaWarning("Microphone not detected or permission denied. Camera & Chat enabled.");
            } else {
              throw new Error("no mediaDevices");
            }
          } catch {
            setIsCameraOff(true);
            setIsMuted(true);
            setMediaWarning("No camera/microphone detected or permission denied. You can still watch, listen, share screen & chat.");
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    return () => {
      mounted = false;
      if (iceFlushTimerRef.current) clearTimeout(iceFlushTimerRef.current);
      Object.values(disconnectTimersRef.current).forEach((t) => clearTimeout(t));
      disconnectTimersRef.current = {};
      if (joinedRef.current) {
        meetingsApi.leaveRoom(normalizedCode).catch(() => {});
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
      peerJoinedAtRef.current = {};
      peerConnStatesRef.current = {};
      remoteStreamsRef.current = {};
      pendingIceRef.current = {};
    };
  }, [normalizedCode]);

  // Attach preview stream in pre-join lobby
  useEffect(() => {
    if (!joined && lobbyVideoRef.current && localStreamState) {
      lobbyVideoRef.current.srcObject = localStreamState;
    }
  }, [joined, localStreamState]);

  // Real-time microphone level meter in pre-join lobby
  useEffect(() => {
    if (joined || isMuted || !localStreamState) {
      return;
    }
    const audioTrack = localStreamState.getAudioTracks()[0];
    if (!audioTrack || audioTrack.readyState !== "live") {
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    let ctx;
    let rafId;
    try {
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          sum += data[i];
        }
        const avg = sum / data.length;
        setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
        rafId = requestAnimationFrame(sample);
      };
      rafId = requestAnimationFrame(sample);
    } catch {
      // Ignore AudioContext restriction in pre-join lobby
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx) ctx.close().catch(() => {});
    };
  }, [joined, isMuted, localStreamState]);

  const scheduleSignalFlush = useCallback(() => {
    if (iceFlushTimerRef.current) return;
    iceFlushTimerRef.current = setTimeout(() => {
      iceFlushTimerRef.current = null;
      triggerSyncRef.current?.();
    }, 120);
  }, []);

  const setPeerConnState = useCallback((peerUserId, nextState) => {
    if (peerConnStatesRef.current[peerUserId] === nextState) return;
    peerConnStatesRef.current[peerUserId] = nextState;
    setPeerConnStates((prev) => {
      if (prev[peerUserId] === nextState) return prev;
      return { ...prev, [peerUserId]: nextState };
    });
  }, []);

  const cleanupPeer = useCallback((peerUserId) => {
    if (disconnectTimersRef.current[peerUserId]) {
      clearTimeout(disconnectTimersRef.current[peerUserId]);
      delete disconnectTimersRef.current[peerUserId];
    }
    const pc = peersRef.current[peerUserId];
    if (pc) {
      pc.close();
      delete peersRef.current[peerUserId];
    }
    delete peerJoinedAtRef.current[peerUserId];
    delete peerConnStatesRef.current[peerUserId];
    delete remoteStreamsRef.current[peerUserId];
    delete pendingIceRef.current[peerUserId];
    delete makingOfferRef.current[peerUserId];
    delete ignoreOfferRef.current[peerUserId];
    setPeerConnStates((prev) => {
      if (!(peerUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });
    setRemoteStreams((prev) => {
      if (!prev[peerUserId]) return prev;
      const copy = { ...prev };
      delete copy[peerUserId];
      return copy;
    });
  }, []);

  // Push an SDP offer for `peerUserId` cleanly with glare-safe tracking
  const sendOfferToPeer = useCallback(
    async (peerUserId, pc, options = {}) => {
      if (!pc || pc.signalingState === "closed") return;
      try {
        makingOfferRef.current[peerUserId] = true;
        const offer = await pc.createOffer(options);
        await pc.setLocalDescription(offer);
        outgoingSignalsRef.current.push({
          recipient_id: peerUserId,
          signal_type: "offer",
          payload: pc.localDescription.toJSON(),
        });
        scheduleSignalFlush();
      } catch {
        // Ignore transient offer failure during close/race
      } finally {
        makingOfferRef.current[peerUserId] = false;
      }
    },
    [scheduleSignalFlush]
  );

  // Create or retrieve RTCPeerConnection for a peer user
  const createPeerConnection = useCallback(
    (peerUserId, { attachInitialTransceivers = true } = {}) => {
      if (peersRef.current[peerUserId]) {
        return peersRef.current[peerUserId];
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      const remoteStream = new MediaStream();
      remoteStreamsRef.current[peerUserId] = remoteStream;
      pendingIceRef.current[peerUserId] = [];
      setPeerConnState(peerUserId, "connecting");

      const activeVideoTrack =
        isScreenSharingRef.current && screenStreamRef.current
          ? screenStreamRef.current.getVideoTracks()[0]
          : localStreamRef.current?.getVideoTracks()[0];
      const activeAudioTrack = localStreamRef.current?.getAudioTracks()[0];

      // Always create sendrecv audio + video transceivers on the offerer so two-way media works even when tracks are added later
      if (attachInitialTransceivers) {
        if (activeAudioTrack) {
          pc.addTransceiver(activeAudioTrack, {
            direction: "sendrecv",
            streams: [localStreamRef.current],
          });
        } else {
          pc.addTransceiver("audio", { direction: "sendrecv" });
        }

        const videoOwnerStream =
          isScreenSharingRef.current && screenStreamRef.current
            ? screenStreamRef.current
            : localStreamRef.current;
        if (activeVideoTrack && videoOwnerStream) {
          pc.addTransceiver(activeVideoTrack, {
            direction: "sendrecv",
            streams: [videoOwnerStream],
          });
        } else {
          pc.addTransceiver("video", { direction: "sendrecv" });
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          outgoingSignalsRef.current.push({
            recipient_id: peerUserId,
            signal_type: "ice",
            payload: event.candidate.toJSON(),
          });
          scheduleSignalFlush();
        }
      };

      const publishRemoteSnapshot = () => {
        const currentStream = remoteStreamsRef.current[peerUserId];
        if (!currentStream) return;
        setRemoteStreams((prev) => ({
          ...prev,
          [peerUserId]: new MediaStream(currentStream.getTracks()),
        }));
      };

      pc.ontrack = (event) => {
        const peerStream = remoteStreamsRef.current[peerUserId] || new MediaStream();
        remoteStreamsRef.current[peerUserId] = peerStream;

        const incomingTrack = event.track;
        // Replace any stale track of the same kind so stream swaps reflect cleanly
        peerStream.getTracks().forEach((existing) => {
          if (existing.kind === incomingTrack.kind && existing.id !== incomingTrack.id) {
            peerStream.removeTrack(existing);
          }
        });
        if (!peerStream.getTracks().some((t) => t.id === incomingTrack.id)) {
          peerStream.addTrack(incomingTrack);
        }

        incomingTrack.onunmute = publishRemoteSnapshot;
        incomingTrack.onmute = publishRemoteSnapshot;
        incomingTrack.onended = publishRemoteSnapshot;
        publishRemoteSnapshot();
      };

      const clearDisconnectTimer = () => {
        if (disconnectTimersRef.current[peerUserId]) {
          clearTimeout(disconnectTimersRef.current[peerUserId]);
          delete disconnectTimersRef.current[peerUserId];
        }
      };

      const scheduleIceRestart = () => {
        if (!currentUserId || currentUserId >= peerUserId) return;
        clearDisconnectTimer();
        disconnectTimersRef.current[peerUserId] = setTimeout(() => {
          delete disconnectTimersRef.current[peerUserId];
          const activePc = peersRef.current[peerUserId];
          if (
            activePc &&
            activePc.signalingState !== "closed" &&
            (activePc.iceConnectionState === "disconnected" || activePc.iceConnectionState === "failed")
          ) {
            sendOfferToPeer(peerUserId, activePc, { iceRestart: true });
          }
        }, 3000);
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === "connected" || state === "completed") {
          clearDisconnectTimer();
          setPeerConnState(peerUserId, "connected");
        } else if (state === "checking" || state === "new") {
          setPeerConnState(peerUserId, "connecting");
        } else if (state === "disconnected") {
          setPeerConnState(peerUserId, "reconnecting");
          scheduleIceRestart();
        } else if (state === "failed") {
          clearDisconnectTimer();
          setPeerConnState(peerUserId, "failed");
          if (currentUserId && currentUserId < peerUserId) {
            sendOfferToPeer(peerUserId, pc, { iceRestart: true });
          }
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "closed") {
          cleanupPeer(peerUserId);
        } else if (state === "connected") {
          clearDisconnectTimer();
          setPeerConnState(peerUserId, "connected");
        } else if (state === "disconnected") {
          setPeerConnState(peerUserId, "reconnecting");
          scheduleIceRestart();
        } else if (state === "failed") {
          clearDisconnectTimer();
          setPeerConnState(peerUserId, "failed");
          if (currentUserId && currentUserId < peerUserId) {
            sendOfferToPeer(peerUserId, pc, { iceRestart: true });
          }
        }
      };

      peersRef.current[peerUserId] = pc;
      return pc;
    },
    [cleanupPeer, currentUserId, scheduleSignalFlush, sendOfferToPeer, setPeerConnState]
  );

  // Bind local audio/video tracks onto existing sendrecv transceivers so toggling mic/cam works without renegotiation glare
  const bindLocalTracksToPeer = useCallback(
    async (peerUserId, pc, { allowRenegotiate = false } = {}) => {
      const activeAudioTrack = localStreamRef.current?.getAudioTracks()[0] || null;
      const activeVideoTrack =
        isScreenSharingRef.current && screenStreamRef.current
          ? screenStreamRef.current.getVideoTracks()[0] || null
          : localStreamRef.current?.getVideoTracks()[0] || null;

      let needsOffer = false;
      for (const transceiver of pc.getTransceivers()) {
        const kind = transceiver.receiver?.track?.kind || transceiver.sender?.track?.kind;
        if (kind === "audio") {
          if (transceiver.direction !== "sendrecv") {
            transceiver.direction = "sendrecv";
            needsOffer = true;
          }
          await transceiver.sender.replaceTrack(activeAudioTrack);
        } else if (kind === "video") {
          if (transceiver.direction !== "sendrecv") {
            transceiver.direction = "sendrecv";
            needsOffer = true;
          }
          await transceiver.sender.replaceTrack(activeVideoTrack);
        }
      }

      if (allowRenegotiate && needsOffer) {
        await sendOfferToPeer(peerUserId, pc);
      }
    },
    [sendOfferToPeer]
  );

  const syncAllPeersLocalMedia = useCallback(async () => {
    for (const [pid, pc] of Object.entries(peersRef.current)) {
      await bindLocalTracksToPeer(Number(pid), pc, { allowRenegotiate: true }).catch(() => {});
    }
  }, [bindLocalTracksToPeer]);

  // Join active room
  const handleJoinNow = async () => {
    try {
      // Unlock audio autoplay on user click gesture
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        ctx.resume().catch(() => {}).finally(() => {
          ctx.close().catch(() => {});
        });
      }

      const res = await meetingsApi.joinByCode(normalizedCode);
      setRoom(res.data.room);
      setParticipants(res.data.participants || []);
      setCurrentUserId(res.data.current_user_id);
      // Backend already cleared stale signals for this user on join; start at 0 so no concurrent offer is skipped
      lastSignalIdRef.current = 0;
      peerJoinedAtRef.current = {};
      outgoingSignalsRef.current = [];
      setAudioBlocked(false);
      setSyncError("");
      setJoined(true);
      toast.success("Connected to live session!");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to enter video call.");
    }
  };

  // WebRTC + Adaptive Sync Polling Loop while in call (stable deps: uses refs for toggles)
  useEffect(() => {
    if (!joined || !currentUserId) return;

    let active = true;
    let inFlight = false;
    let rerunQueued = false;
    let pollTimer = null;

    const flushPendingIce = async (peerId, pc) => {
      const queued = pendingIceRef.current[peerId];
      if (!queued?.length || !pc.remoteDescription) return;
      pendingIceRef.current[peerId] = [];
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore invalid candidate
        }
      }
    };

    const computeNextDelay = (activeParticipants) => {
      if (outgoingSignalsRef.current.length > 0) return 500;
      const otherIds = activeParticipants
        .filter((p) => p.user_id !== currentUserId)
        .map((p) => p.user_id);
      const anyNegotiating = otherIds.some(
        (id) => peerConnStatesRef.current[id] !== "connected"
      );
      return anyNegotiating ? 1200 : 3000;
    };

    const scheduleNextPoll = (delayMs) => {
      if (!active) return;
      if (pollTimer) clearTimeout(pollTimer);
      pollTimer = setTimeout(runSync, delayMs);
    };

    const runSync = async () => {
      if (!active) return;
      if (inFlight) {
        rerunQueued = true;
        return;
      }
      inFlight = true;

      const batchSignals = outgoingSignalsRef.current.splice(0, outgoingSignalsRef.current.length);
      let nextDelay = 1500;

      try {
        const res = await meetingsApi.syncRoom(normalizedCode, {
          is_muted: isMutedRef.current,
          is_camera_off: isCameraOffRef.current,
          is_hand_raised: isHandRaisedRef.current,
          is_screen_sharing: isScreenSharingRef.current,
          outgoing_signals: batchSignals,
          since_signal_id: lastSignalIdRef.current,
          since_msg_id: lastMsgIdRef.current,
        });

        if (!active) return;

        setSyncError("");

        if (res.data.ended || res.data.room?.status === "ENDED") {
          joinedRef.current = false;
          toast.info("The host has ended this video session.");
          navigate("/meetings");
          return;
        }

        if (res.data.room) setRoom(res.data.room);

        const activeParticipants = res.data.participants || [];
        setParticipants(activeParticipants);

        // Tear down stale PeerConnections immediately when a peer leaves & rejoins fast (<25s)
        const activeIds = new Set(activeParticipants.map((p) => p.user_id));
        for (const p of activeParticipants) {
          if (p.user_id === currentUserId) continue;
          const prevJoinedAt = peerJoinedAtRef.current[p.user_id];
          if (prevJoinedAt && p.joined_at && prevJoinedAt !== p.joined_at) {
            cleanupPeer(p.user_id);
          }
          if (p.joined_at) {
            peerJoinedAtRef.current[p.user_id] = p.joined_at;
          }
        }

        // Append new chat messages
        const newMsgs = res.data.messages || [];
        if (newMsgs.length > 0) {
          lastMsgIdRef.current = newMsgs[newMsgs.length - 1].id;
          setMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            const unique = newMsgs.filter((m) => !ids.has(m.id));
            return [...prev, ...unique];
          });
        }

        // Process incoming WebRTC signals in chronological order
        const incomingSignals = res.data.signals || [];
        for (const sig of incomingSignals) {
          if (sig.id > lastSignalIdRef.current) {
            lastSignalIdRef.current = sig.id;
          }
          const senderId = sig.sender_id;
          if (!senderId || senderId === currentUserId) continue;

          // If an existing connection is dead/closed and a fresh offer arrives, rebuild it cleanly
          const existingPc = peersRef.current[senderId];
          if (
            sig.signal_type === "offer" &&
            existingPc &&
            (existingPc.connectionState === "failed" ||
              existingPc.connectionState === "closed" ||
              existingPc.iceConnectionState === "failed")
          ) {
            cleanupPeer(senderId);
          }

          // If we haven't created a PC yet and we receive an offer, don't pre-add unbound transceivers!
          const pc = createPeerConnection(senderId, {
            attachInitialTransceivers: sig.signal_type !== "offer",
          });

          try {
            if (sig.signal_type === "offer") {
              const polite = currentUserId > senderId;
              const offerCollision =
                Boolean(makingOfferRef.current[senderId]) || pc.signalingState !== "stable";
              ignoreOfferRef.current[senderId] = !polite && offerCollision;
              if (ignoreOfferRef.current[senderId]) {
                continue;
              }

              await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
              await bindLocalTracksToPeer(senderId, pc, { allowRenegotiate: false });
              await flushPendingIce(senderId, pc);

              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              outgoingSignalsRef.current.push({
                recipient_id: senderId,
                signal_type: "answer",
                payload: pc.localDescription.toJSON(),
              });
              scheduleSignalFlush();
            } else if (sig.signal_type === "answer") {
              ignoreOfferRef.current[senderId] = false;
              if (pc.signalingState === "have-local-offer") {
                await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
                await flushPendingIce(senderId, pc);
              }
            } else if (sig.signal_type === "ice") {
              if (ignoreOfferRef.current[senderId]) continue;
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(sig.payload));
              } else {
                pendingIceRef.current[senderId] = pendingIceRef.current[senderId] || [];
                pendingIceRef.current[senderId].push(sig.payload);
              }
            }
          } catch {
            // Ignore transient signaling race; next negotiation recovers cleanly
          }
        }

        // Initiate offers deterministically (lower userId sends initial offer to higher userId)
        for (const p of activeParticipants) {
          if (p.user_id !== currentUserId && !peersRef.current[p.user_id]) {
            if (currentUserId < p.user_id) {
              const pc = createPeerConnection(p.user_id, { attachInitialTransceivers: true });
              await sendOfferToPeer(p.user_id, pc);
            }
          }
        }

        // Clean up disconnected peers
        Object.keys(peersRef.current).forEach((pid) => {
          const numId = Number(pid);
          if (!activeIds.has(numId)) {
            cleanupPeer(numId);
          }
        });

        nextDelay = computeNextDelay(activeParticipants);
      } catch (err) {
        // Re-queue failed outgoing signals on temporary network hiccup
        if (batchSignals.length) {
          outgoingSignalsRef.current.unshift(...batchSignals);
        }
        const statusCode = err?.response?.status;
        const now = Date.now();
        if (statusCode === 429) {
          nextDelay = 5000;
          setSyncError("Call sync is being rate-limited (429). Retrying shortly…");
          if (now - lastSyncErrorToastRef.current > 12000) {
            lastSyncErrorToastRef.current = now;
            toast.error("Meeting sync rate limit reached (429). Retrying in 5s.");
          }
        } else if (statusCode === 403 || statusCode === 401) {
          nextDelay = 4000;
          setSyncError("Session permission or login expired. Please refresh or rejoin.");
          if (now - lastSyncErrorToastRef.current > 12000) {
            lastSyncErrorToastRef.current = now;
            toast.error(err.response?.data?.detail || "Meeting access expired.");
          }
        } else {
          nextDelay = 2500;
          setSyncError("Connection to meeting server interrupted. Reconnecting…");
        }
      } finally {
        inFlight = false;
        if (rerunQueued && active) {
          rerunQueued = false;
          runSync();
        } else {
          scheduleNextPoll(nextDelay);
        }
      }
    };

    triggerSyncRef.current = runSync;
    runSync();

    return () => {
      active = false;
      triggerSyncRef.current = null;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [
    joined,
    currentUserId,
    normalizedCode,
    navigate,
    createPeerConnection,
    bindLocalTracksToPeer,
    sendOfferToPeer,
    scheduleSignalFlush,
    cleanupPeer,
  ]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sidePanel]);

  // Toggle Microphone (acquires audio lazily if missing)
  const toggleMic = async () => {
    const nextMuted = !isMutedRef.current;
    if (!nextMuted && !localStreamRef.current?.getAudioTracks()?.length && navigator.mediaDevices?.getUserMedia) {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS });
        const track = audioStream.getAudioTracks()[0];
        if (track) {
          track.enabled = true;
          if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream([track]);
          } else {
            localStreamRef.current.addTrack(track);
          }
          if (!isScreenSharingRef.current) {
            setLocalStreamState(new MediaStream(localStreamRef.current.getTracks()));
          }
          await syncAllPeersLocalMedia();
        }
      } catch {
        toast.error("Microphone permission denied or unavailable.");
        return;
      }
    }

    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    triggerSyncRef.current?.();
  };

  // Toggle Camera (acquires video lazily if missing)
  const toggleCamera = async () => {
    const nextOff = !isCameraOffRef.current;
    if (!nextOff && !localStreamRef.current?.getVideoTracks()?.length && navigator.mediaDevices?.getUserMedia) {
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS });
        const track = videoStream.getVideoTracks()[0];
        if (track) {
          track.enabled = true;
          if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream([track]);
          } else {
            localStreamRef.current.addTrack(track);
          }
          if (!isScreenSharingRef.current) {
            setLocalStreamState(new MediaStream(localStreamRef.current.getTracks()));
          }
          await syncAllPeersLocalMedia();
        }
      } catch {
        toast.error("Camera permission denied or unavailable.");
        return;
      }
    }

    isCameraOffRef.current = nextOff;
    setIsCameraOff(nextOff);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !nextOff;
      });
    }
    triggerSyncRef.current?.();
  };

  const handleEnableRemoteAudio = () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      ctx.resume().catch(() => {}).finally(() => {
        ctx.close().catch(() => {});
      });
    }
    setAudioBlocked(false);
    setAudioUnlockNonce((n) => n + 1);
  };

  // Toggle Hand Raise
  const toggleHandRaise = () => {
    const next = !isHandRaisedRef.current;
    isHandRaisedRef.current = next;
    setIsHandRaised(next);
    triggerSyncRef.current?.();
  };

  const stopScreenShareInternal = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    isScreenSharingRef.current = false;
    setIsScreenSharing(false);
    setLocalStreamState(localStreamRef.current ? new MediaStream(localStreamRef.current.getTracks()) : null);
    await syncAllPeersLocalMedia();
    triggerSyncRef.current?.();
  }, [syncAllPeersLocalMedia]);

  // Screen Sharing Toggle
  const toggleScreenShare = async () => {
    if (isScreenSharingRef.current) {
      await stopScreenShareInternal();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen sharing is unavailable in this browser context (use localhost or HTTPS).");
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = screenStream;
      isScreenSharingRef.current = true;
      setIsScreenSharing(true);
      setLocalStreamState(screenStream);

      const screenTrack = screenStream.getVideoTracks()[0];
      if (screenTrack) {
        screenTrack.onended = () => {
          stopScreenShareInternal();
        };
      }

      await syncAllPeersLocalMedia();
      triggerSyncRef.current?.();
    } catch {
      toast.error("Screen sharing was cancelled or unavailable.");
    }
  };

  // Send Chat
  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setSendingChat(true);
    try {
      const res = await meetingsApi.sendChat(normalizedCode, chatInput.trim());
      lastMsgIdRef.current = res.data.id;
      setMessages((prev) => [...prev, res.data]);
      setChatInput("");
    } catch {
      toast.error("Failed to send message.");
    } finally {
      setSendingChat(false);
    }
  };

  // Leave Call
  const handleLeaveCall = async () => {
    joinedRef.current = false;
    try {
      await meetingsApi.leaveRoom(normalizedCode);
    } catch {
      // Ignore leave error
    }
    navigate("/meetings");
  };

  // Host End Call for All
  const handleEndCallForAll = async () => {
    joinedRef.current = false;
    try {
      await meetingsApi.endRoom(normalizedCode);
      toast.success("Session ended for all participants.");
      navigate("/meetings");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Only the host can end the session.");
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(normalizedCode);
    setCopied(true);
    toast.success(`Copied join code: ${normalizedCode}`);
    setTimeout(() => setCopied(false), 2000);
  };

  const isHost = room && currentUserId && room.host_id === currentUserId;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
        <div className="size-10 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
        <p className="text-xs sm:text-sm text-slate-400">Preparing Drishya Meet Room...</p>
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4 shadow-2xl">
          <div className="mx-auto size-14 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center border border-rose-500/30">
            <VideoOff size={26} />
          </div>
          <h2 className="text-xl font-bold">Unable to Enter Video Room</h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{accessError}</p>
          <button
            type="button"
            onClick={() => navigate("/meetings")}
            className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            Back to Classes & Meetings Hub
          </button>
        </div>
      </div>
    );
  }

  // PRE-JOIN LOBBY (Google Meet / Zoom Green Room)
  if (!joined) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        <header className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => navigate("/meetings")}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Back to Hub</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold bg-slate-900 border border-slate-700 px-3 py-1 rounded-lg text-emerald-400">
              {normalizedCode}
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-4xl w-full grid lg:grid-cols-12 gap-8 items-center">
            {/* Video Preview */}
            <div className="lg:col-span-7">
              <div className="relative aspect-video rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl flex items-center justify-center">
                {!isCameraOff && localStreamState?.getVideoTracks()?.length > 0 ? (
                  <video
                    ref={lobbyVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="size-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="size-24 rounded-full bg-linear-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-3xl font-extrabold">
                      {username.charAt(0).toUpperCase()}
                    </div>
                    <p className="text-xs text-slate-400">Camera is off</p>
                  </div>
                )}

                {/* Preview Mic/Cam Controls */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                      isMuted
                        ? "bg-rose-600 border-rose-500 text-white"
                        : "bg-slate-900/90 border-slate-700 text-white hover:bg-slate-800"
                    }`}
                    title={isMuted ? "Unmute Mic" : "Mute Mic"}
                  >
                    {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
                  </button>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                      isCameraOff
                        ? "bg-rose-600 border-rose-500 text-white"
                        : "bg-slate-900/90 border-slate-700 text-white hover:bg-slate-800"
                    }`}
                    title={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
                  >
                    {isCameraOff ? <VideoOff size={20} /> : <Video size={20} />}
                  </button>
                </div>
              </div>
              {mediaWarning && (
                <p className="mt-2.5 text-[11px] text-amber-400 text-center">{mediaWarning}</p>
              )}
              {localStreamState?.getAudioTracks()?.length > 0 && (
                <div className="mt-3 flex items-center justify-center gap-2.5 text-[11px] text-slate-400">
                  {isMuted ? (
                    <span className="inline-flex items-center gap-1.5 text-rose-400">
                      <MicOff size={12} />
                      <span>Microphone muted</span>
                    </span>
                  ) : (
                    <>
                      <Mic size={12} className={micLevel > 8 ? "text-emerald-400" : "text-slate-500"} />
                      <div className="w-36 h-2 rounded-full bg-slate-800 overflow-hidden border border-slate-700/70">
                        <div
                          className="h-full bg-linear-to-r from-emerald-500 to-teal-400 transition-all duration-75"
                          style={{ width: `${localStreamState?.getAudioTracks()[0]?.readyState === "live" ? micLevel : 0}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-medium text-slate-400 w-20">
                        {localStreamState?.getAudioTracks()[0]?.readyState === "live" && micLevel > 8 ? "Voice detected" : "Mic ready"}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Room Details & Join Button */}
            <div className="lg:col-span-5 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-300">
                  {room?.room_type === "CLASS" ? <GraduationCap size={13} /> : <ShieldCheck size={13} />}
                  <span>
                    {room?.room_type === "CLASS" ? "Live Classroom" : "Leadership & Faculty Meeting"}
                  </span>
                </span>
                <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {room?.title}
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                  Hosted by <strong className="text-slate-200">{room?.host_name}</strong> ({room?.host_role})
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Room Code</span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 font-mono font-bold text-emerald-400 hover:underline cursor-pointer"
                  >
                    <span>{normalizedCode}</span>
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Currently in Call</span>
                  <span className="font-bold text-white">{participants.length} Participant(s)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Joining As</span>
                  <span className="font-bold text-emerald-300">{username} ({userRole})</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleJoinNow}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-emerald-600 to-teal-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all cursor-pointer"
              >
                <Sparkles size={16} />
                <span>{isHost ? "Start & Enter Room" : "Join Call Now"}</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Build local participant representation + remotes
  const localParticipant = {
    user_id: currentUserId,
    username,
    full_name: username,
    role: userRole,
    is_muted: isMuted,
    is_camera_off: isCameraOff && !isScreenSharing,
    is_hand_raised: isHandRaised,
    is_screen_sharing: isScreenSharing,
  };

  const remoteParticipants = participants.filter((p) => p.user_id !== currentUserId);
  const totalCount = 1 + remoteParticipants.length;

  const gridColsClass =
    totalCount === 1
      ? "grid-cols-1 max-w-4xl mx-auto"
      : totalCount === 2
      ? "grid-cols-1 md:grid-cols-2"
      : totalCount <= 4
      ? "grid-cols-1 sm:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="h-screen bg-slate-950 text-white flex flex-col overflow-hidden">
      {/* Top Call Bar */}
      <header className="h-14 px-4 sm:px-6 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-8 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Radio size={15} className="animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-white truncate">{room?.title}</h1>
              <span className="hidden sm:inline-block rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/20">
                {room?.room_type === "CLASS" ? "Live Class" : "Meeting"}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Host: {room?.host_name} • {participants.length} Active
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-mono font-bold text-emerald-400 hover:border-emerald-500/60 transition-colors cursor-pointer"
            title="Copy Room Code to Share"
          >
            <span>{normalizedCode}</span>
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </div>
      </header>

      {/* Optional Autoplay Audio Unlock or Sync Error Banner */}
      {(audioBlocked || syncError) && (
        <div className="px-4 py-2 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-center gap-3 text-xs shrink-0 z-20">
          {audioBlocked && (
            <button
              type="button"
              onClick={handleEnableRemoteAudio}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-3.5 py-1 shadow-md transition-colors cursor-pointer"
            >
              <Volume2 size={14} />
              <span>Browser muted call audio — Click to Enable Audio</span>
            </button>
          )}
          {syncError && (
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
              <AlertTriangle size={14} />
              <span>{syncError}</span>
            </span>
          )}
        </div>
      )}

      {/* Main Stage + Optional Side Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Video Grid Area */}
        <div className="flex-1 p-3 sm:p-5 overflow-y-auto flex items-center justify-center">
          <div className={`w-full grid gap-3 sm:gap-4 ${gridColsClass}`}>
            {/* Local User Tile */}
            <VideoTile
              stream={localStreamState}
              participant={localParticipant}
              isLocal={true}
              isSpotlight={isScreenSharing}
              turnConfigured={turnConfigured}
            />

            {/* Remote Participants */}
            {remoteParticipants.map((p) => (
              <VideoTile
                key={p.user_id}
                stream={remoteStreams[p.user_id] || null}
                participant={p}
                isLocal={false}
                isSpotlight={p.is_screen_sharing}
                connState={peerConnStates[p.user_id]}
                onAudioBlocked={setAudioBlocked}
                audioUnlockNonce={audioUnlockNonce}
                turnConfigured={turnConfigured}
              />
            ))}
          </div>
        </div>

        {/* Side Drawer: Chat or Participants */}
        {sidePanel && (
          <aside className="w-80 sm:w-96 border-l border-slate-800 bg-slate-900/95 flex flex-col shrink-0">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                {sidePanel === "chat" ? <MessageSquare size={16} className="text-emerald-400" /> : <Users size={16} className="text-emerald-400" />}
                <span>{sidePanel === "chat" ? "In-Call Messages" : `Participants (${participants.length})`}</span>
              </h2>
              <button
                type="button"
                onClick={() => setSidePanel(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {sidePanel === "participants" ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {participants.map((p) => (
                  <div
                    key={p.user_id}
                    className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="size-8 rounded-full bg-emerald-600/20 text-emerald-300 flex items-center justify-center font-bold border border-emerald-500/30 shrink-0">
                        {(p.full_name || p.username).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">
                          {p.full_name || p.username} {p.user_id === currentUserId ? "(You)" : ""}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {p.role} {p.user_id === room?.host_id ? "• HOST" : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.is_hand_raised && <Hand size={13} className="text-amber-400" />}
                      {p.is_muted ? <MicOff size={13} className="text-rose-400" /> : <Mic size={13} className="text-emerald-400" />}
                      {p.is_camera_off ? <VideoOff size={13} className="text-rose-400" /> : <Video size={13} className="text-emerald-400" />}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Messages sent here are visible to everyone in this room.
                    </div>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-2xl p-3 text-xs ${
                          m.sender_id === currentUserId
                            ? "bg-emerald-600/20 border border-emerald-500/30 ml-6"
                            : "bg-slate-950 border border-slate-800 mr-6"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-emerald-300">
                            {m.sender_id === currentUserId ? "You" : m.sender_name}
                          </span>
                          <span className="text-[10px] text-slate-500">{m.sender_role}</span>
                        </div>
                        <p className="text-slate-200 leading-relaxed break-words">{m.content}</p>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendChat} className="p-3 border-t border-slate-800 flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Send a message to everyone..."
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="size-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center text-white disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Send size={14} />
                  </button>
                </form>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Floating Control Dock */}
      <footer className="h-20 px-4 border-t border-slate-800/80 bg-slate-950/95 backdrop-blur-md flex items-center justify-center gap-2.5 sm:gap-4 shrink-0 z-20">
        <button
          type="button"
          onClick={toggleMic}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            isMuted
              ? "bg-rose-600 border-rose-500 text-white"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title={isMuted ? "Unmute Microphone" : "Mute Microphone"}
        >
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            isCameraOff
              ? "bg-rose-600 border-rose-500 text-white"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title={isCameraOff ? "Turn Camera On" : "Turn Camera Off"}
        >
          {isCameraOff ? <VideoOff size={18} /> : <Video size={18} />}
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            isScreenSharing
              ? "bg-indigo-600 border-indigo-400 text-white"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title={isScreenSharing ? "Stop Presenting" : "Share Screen"}
        >
          {isScreenSharing ? <MonitorOff size={18} /> : <MonitorUp size={18} />}
        </button>

        <button
          type="button"
          onClick={toggleHandRaise}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            isHandRaised
              ? "bg-amber-500 border-amber-400 text-slate-950"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title={isHandRaised ? "Lower Hand" : "Raise Hand"}
        >
          <Hand size={18} />
        </button>

        <button
          type="button"
          onClick={() => setSidePanel((prev) => (prev === "chat" ? null : "chat"))}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            sidePanel === "chat"
              ? "bg-emerald-600 border-emerald-400 text-white"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title="Chat Messages"
        >
          <MessageSquare size={18} />
        </button>

        <button
          type="button"
          onClick={() => setSidePanel((prev) => (prev === "participants" ? null : "participants"))}
          className={`size-11 sm:size-12 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            sidePanel === "participants"
              ? "bg-emerald-600 border-emerald-400 text-white"
              : "bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
          }`}
          title="Participants List"
        >
          <Users size={18} />
        </button>

        <button
          type="button"
          onClick={handleLeaveCall}
          className="h-11 sm:h-12 px-4 sm:px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-rose-900/40 transition-all cursor-pointer"
          title="Leave Call"
        >
          <PhoneOff size={17} />
          <span className="hidden sm:inline">Leave</span>
        </button>

        {isHost && (
          <button
            type="button"
            onClick={handleEndCallForAll}
            className="h-11 sm:h-12 px-4 rounded-full bg-rose-950 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            title="End Session for Everyone"
          >
            <Power size={15} />
            <span className="hidden md:inline">End for All</span>
          </button>
        )}
      </footer>
    </div>
  );
}
