import { useCallback, useEffect, useState } from "react";
import { LiveKitRoom, VideoConference } from "@livekit/components-react";
import "@livekit/components-styles";
import { AlertTriangle, ArrowLeft, RefreshCw, ShieldCheck, VideoOff } from "lucide-react";
import { toast } from "sonner";
import meetingsApi from "../services/meetingsApi";

/**
 * Reusable LiveKit Cloud video conferencing room for Drishya.
 * Fetches a short-lived JWT from POST /meetings/token/ using the shared api.js client
 * and never exposes LIVEKIT_API_KEY or LIVEKIT_API_SECRET on the client.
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
  const [connection, setConnection] = useState(null); // { token, url, room, is_host }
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
    const msg = `Camera/microphone issue (${label}). You can still watch, listen, and chat.`;
    setMediaError(msg);
    toast.warning(msg);
  }, []);

  const handleRoomError = useCallback((err) => {
    const msg = err?.message || "A LiveKit connection error occurred.";
    toast.error(msg);
    if (/permission|denied|notallowed/i.test(msg)) {
      setMediaError("Camera or microphone permission was denied. Allow access in browser settings to speak or share video.");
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

      {connection.is_host && (
        <div className="flex items-center justify-between px-1 text-[11px] text-emerald-400">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={13} />
            <span>Host Privileges Active ({connection.room})</span>
          </span>
        </div>
      )}

      <div
        data-lk-theme="default"
        className="h-[80vh] w-full rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl"
      >
        <LiveKitRoom
          token={connection.token}
          serverUrl={connection.url}
          connect={true}
          video={video}
          audio={audio}
          onDisconnected={handleRoomDisconnected}
          onMediaDeviceFailure={handleMediaDeviceFailure}
          onError={handleRoomError}
          className="h-full w-full"
        >
          <VideoConference />
        </LiveKitRoom>
      </div>
    </div>
  );
}
