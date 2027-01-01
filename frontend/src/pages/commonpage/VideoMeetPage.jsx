import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Copy,
  GraduationCap,
  Mic,
  MicOff,
  Power,
  Radio,
  ShieldCheck,
  Sparkles,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import DrishyaMeetingRoom from "../../components/DrishyaMeetingRoom";
import meetingsApi from "../../services/meetingsApi";

export default function VideoMeetPage() {
  const { roomCode } = useParams();
  const navigate = useNavigate();

  const normalizedCode = (roomCode || "").trim().toUpperCase();

  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [room, setRoom] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [participantsCount, setParticipantsCount] = useState(0);

  const [joined, setJoined] = useState(false);
  const [startWithAudio, setStartWithAudio] = useState(true);
  const [startWithVideo, setStartWithVideo] = useState(true);
  const [copied, setCopied] = useState(false);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "STUDENT"
  ).toUpperCase();
  const username =
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "User";

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      setLoading(true);
      setAccessError("");
      try {
        const res = await meetingsApi.getRoomDetail(normalizedCode);
        if (!mounted) return;
        setRoom(res.data.room);
        setParticipantsCount((res.data.participants || []).length);
        setCurrentUserId(res.data.current_user_id);

        if (res.data.room?.status === "ENDED") {
          setAccessError("This class or meeting has already ended.");
        }
      } catch (err) {
        if (!mounted) return;
        setAccessError(
          err.response?.data?.detail || "You cannot access this video room or the code is invalid."
        );
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [normalizedCode]);

  const handleJoinNow = async () => {
    try {
      // Unlock browser audio autoplay inside the direct click gesture before async API calls
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        ctx.resume().catch(() => {}).finally(() => {
          ctx.close().catch(() => {});
        });
      }
      const res = await meetingsApi.joinByCode(normalizedCode);
      setRoom(res.data.room);
      setParticipantsCount((res.data.participants || []).length);
      setCurrentUserId(res.data.current_user_id);
      setJoined(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to enter video call.");
    }
  };

  const handleDisconnected = useCallback(() => {
    setJoined(false);
    meetingsApi.leaveRoom(normalizedCode).catch(() => {});
    navigate("/meetings");
  }, [normalizedCode, navigate]);

  const handleEndForAll = async () => {
    try {
      await meetingsApi.endRoom(normalizedCode);
      toast.success("Session ended for all participants.");
      setJoined(false);
      navigate("/meetings");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Only the host can end the session.");
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(normalizedCode).catch(() => {});
    setCopied(true);
    toast.success(`Copied join code: ${normalizedCode}`);
    setTimeout(() => setCopied(false), 2000);
  };

  const isHost = Boolean(room && currentUserId && room.host_id === currentUserId);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
        <div className="size-10 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
        <p className="text-xs sm:text-sm text-slate-400">Preparing Drishya LiveKit Room…</p>
      </div>
    );
  }

  if (accessError || !room) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4 shadow-2xl">
          <div className="mx-auto size-14 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center border border-rose-500/30">
            <VideoOff size={26} />
          </div>
          <h2 className="text-xl font-bold">Unable to Enter Video Room</h2>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {accessError || "Room not found."}
          </p>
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

          <span className="font-mono text-xs font-bold bg-slate-900 border border-slate-700 px-3 py-1 rounded-lg text-emerald-400">
            {normalizedCode}
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-lg w-full rounded-3xl border border-slate-800 bg-slate-900/90 p-7 sm:p-8 shadow-2xl space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-300">
                {room.room_type === "CLASS" ? <GraduationCap size={13} /> : <ShieldCheck size={13} />}
                <span>
                  {room.room_type === "CLASS" ? "Live Classroom" : "Leadership & Faculty Meeting"}
                </span>
              </span>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {room.title}
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                Hosted by <strong className="text-slate-200">{room.host_name}</strong> ({room.host_role}) • Powered by LiveKit Cloud
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-2 text-xs">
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
                <span className="font-bold text-white">{participantsCount} Participant(s)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Joining As</span>
                <span className="font-bold text-emerald-300">
                  {username} ({userRole})
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setStartWithAudio((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                  startWithAudio
                    ? "bg-slate-800 border-slate-700 text-white hover:border-emerald-500"
                    : "bg-rose-600 border-rose-500 text-white"
                }`}
              >
                {startWithAudio ? <Mic size={16} /> : <MicOff size={16} />}
                <span>{startWithAudio ? "Mic On" : "Mic Muted"}</span>
              </button>

              <button
                type="button"
                onClick={() => setStartWithVideo((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                  startWithVideo
                    ? "bg-slate-800 border-slate-700 text-white hover:border-emerald-500"
                    : "bg-rose-600 border-rose-500 text-white"
                }`}
              >
                {startWithVideo ? <Video size={16} /> : <VideoOff size={16} />}
                <span>{startWithVideo ? "Camera On" : "Camera Off"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleJoinNow}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-emerald-600 to-teal-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 hover:from-emerald-500 hover:to-teal-500 transition-all cursor-pointer"
            >
              <Sparkles size={16} />
              <span>{isHost ? "Start & Enter Room" : "Join Meeting"}</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <header className="h-14 px-4 sm:px-6 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-8 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Radio size={15} className="animate-pulse" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate">{room.title}</h1>
            <p className="text-[11px] text-slate-400 truncate">
              Host: {room.host_name} • LiveKit Cloud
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

          {isHost && (
            <button
              type="button"
              onClick={handleEndForAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
              title="End Session for Everyone"
            >
              <Power size={14} />
              <span className="hidden sm:inline">End for All</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 p-3 sm:p-5 max-w-7xl w-full mx-auto">
        <DrishyaMeetingRoom
          meetingId={room.id}
          roomTitle={room.title}
          audio={startWithAudio}
          video={startWithVideo}
          onDisconnected={handleDisconnected}
          onBack={handleDisconnected}
        />
      </main>
    </div>
  );
}
