import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Video,
  Plus,
  Copy,
  Check,
  Users,
  Sparkles,
  LogIn,
  ShieldCheck,
  GraduationCap,
  RefreshCw,
  Clock,
  BookOpen,
  School,
  X,
  Radio,
  ArrowRight,
  Lock,
  ArrowLeft,
  Power,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DashboardFooter from "../../components/DashboardFooter";
import DrishyaMeetingRoom from "../../components/DrishyaMeetingRoom";
import { Card, LoadingSpinner } from "../../components/UIComponents";
import { useLenisGsap } from "../../effect/useLenisGsap";
import meetingsApi from "../../services/meetingsApi";

export default function MeetingsHubPage() {
  const navigate = useNavigate();
  const pageRef = useRef(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "STUDENT"
  ).toUpperCase();

  const isTeacher = userRole === "TEACHER";
  const isPrincipal = userRole === "PRINCIPAL";
  const isManagement = userRole === "MANAGEMENT";
  const isStudent = userRole === "STUDENT";
  const canCreateClass = isTeacher;
  const canCreateMeeting = isPrincipal;

  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState([]);
  const [options, setOptions] = useState({ class_sections: [], subjects: [] });
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const [filterTab, setFilterTab] = useState("active"); // "active" | "all" | "ended"
  const [activeRoom, setActiveRoom] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);

  // Create Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    room_type: isTeacher ? "CLASS" : "MEETING",
    class_section: "",
    subject: "",
    status: "LIVE",
  });

  useLenisGsap(pageRef, [loading, rooms.length, filterTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [roomsRes, optRes] = await Promise.all([
        meetingsApi.getRooms(),
        isTeacher ? meetingsApi.getOptions().catch(() => ({ data: { class_sections: [], subjects: [] } })) : Promise.resolve({ data: { class_sections: [], subjects: [] } }),
      ]);
      setRooms(Array.isArray(roomsRes.data) ? roomsRes.data : []);
      setOptions(optRes.data || { class_sections: [], subjects: [] });
    } catch {
      toast.error("Failed to load live classes and meetings.");
    } finally {
      setLoading(false);
    }
  }, [isTeacher]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopyCode = async (code) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const el = document.createElement("textarea");
        el.value = code;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopiedCode(code);
      toast.success(`Copied room code: ${code}`);
      setTimeout(() => setCopiedCode(""), 2000);
    } catch {
      toast.info(`Room code: ${code}`);
    }
  };

  const unlockBrowserAudio = () => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      ctx.resume().catch(() => {}).finally(() => {
        ctx.close().catch(() => {});
      });
    }
  };

  const handleJoinWithCode = async (e) => {
    e?.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) {
      toast.error("Enter a valid generated class or meeting code.");
      return;
    }
    unlockBrowserAudio();
    setJoining(true);
    try {
      const res = await meetingsApi.joinByCode(cleaned);
      toast.success(`Joining "${res.data.room.title}"...`);
      setCurrentUserId(res.data.current_user_id || null);
      setActiveRoom(res.data.room);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not join room with that code.");
    } finally {
      setJoining(false);
    }
  };

  const handleEnterRoom = async (room) => {
    unlockBrowserAudio();
    try {
      const res = await meetingsApi.joinByCode(room.room_code);
      setCurrentUserId(res.data.current_user_id || null);
      setActiveRoom(res.data.room || room);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Unable to enter room.");
    }
  };

  const handleExitActiveRoom = useCallback(async () => {
    const leavingCode = activeRoom?.room_code;
    setActiveRoom(null);
    if (leavingCode) {
      meetingsApi.leaveRoom(leavingCode).catch(() => {});
    }
    await loadData();
  }, [activeRoom, loadData]);

  const handleEndActiveRoom = async () => {
    if (!activeRoom?.room_code) return;
    try {
      await meetingsApi.endRoom(activeRoom.room_code);
      toast.success("Meeting ended for all participants.");
      setActiveRoom(null);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Only the host can end this meeting.");
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Please provide a title.");
      return;
    }
    setCreating(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        room_type: isTeacher ? "CLASS" : "MEETING",
        status: form.status,
      };
      if (isTeacher) {
        if (form.class_section) payload.class_section = Number(form.class_section);
        if (form.subject) payload.subject = Number(form.subject);
      }

      const res = await meetingsApi.createRoom(payload);
      const created = res.data;
      toast.success(`Room created! Code: ${created.room_code}`);
      setCreateModalOpen(false);
      setForm({
        title: "",
        description: "",
        room_type: isTeacher ? "CLASS" : "MEETING",
        class_section: "",
        subject: "",
        status: "LIVE",
      });
      await loadData();
      if (created.status === "LIVE") {
        setActiveRoom(created);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to create room.");
    } finally {
      setCreating(false);
    }
  };

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (filterTab === "active") return r.status !== "ENDED";
      if (filterTab === "ended") return r.status === "ENDED";
      return true;
    });
  }, [rooms, filterTab]);

  const pageTitle = isStudent
    ? "Live Online Classes"
    : isTeacher
    ? "Live Classes & Staff Meetings"
    : isPrincipal
    ? "Executive Video Meetings & Oversight"
    : "Leadership & Faculty Meetings";

  const pageSubtitle = isStudent
    ? "Join teacher-conducted classes using the generated classroom code"
    : isTeacher
    ? "Conduct live student classes with generated codes or join Principal meetings"
    : isPrincipal
    ? "Conduct video meetings with Management and Teaching Faculty"
    : "Join live institutional video meetings conducted by the Principal";

  return (
    <div ref={pageRef} className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar role={userRole} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title={pageTitle}
          subtitle={pageSubtitle}
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              {(canCreateClass || canCreateMeeting) && (
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/25 hover:from-emerald-500 hover:to-teal-500 transition-all cursor-pointer"
                >
                  <Plus size={14} />
                  <span>{isTeacher ? "Conduct Live Class" : "Conduct Meeting"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Refresh Sessions"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeRoom ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={handleExitActiveRoom}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft size={14} />
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {activeRoom.title}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Host: {activeRoom.host_name || "Host"} • LiveKit Cloud Room
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(activeRoom.room_code)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:border-emerald-500 transition-colors cursor-pointer"
                  >
                    <span>{activeRoom.room_code}</span>
                    {copiedCode === activeRoom.room_code ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/meet/${encodeURIComponent(activeRoom.room_code)}`)}
                    className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500 transition-colors cursor-pointer"
                    title="Open Fullscreen Meeting Route"
                  >
                    <span>Fullscreen</span>
                  </button>
                  {activeRoom.host_id && currentUserId && activeRoom.host_id === currentUserId && (
                    <button
                      type="button"
                      onClick={handleEndActiveRoom}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      <Power size={13} />
                      <span>End for All</span>
                    </button>
                  )}
                </div>
              </div>

              <DrishyaMeetingRoom
                meetingId={activeRoom.id}
                roomTitle={activeRoom.title}
                onDisconnected={handleExitActiveRoom}
                onBack={handleExitActiveRoom}
              />
            </div>
          ) : (
          <>
          {/* Google Meet Style Hero & Join by Code Bar */}
          <div className="gsap-fade-out relative overflow-hidden rounded-3xl bg-linear-to-r from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl border border-slate-800">
            <div data-speed="-25" className="gsap-parallax absolute right-0 top-0 -mt-10 -mr-10 size-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div data-speed="20" className="gsap-parallax absolute left-1/3 bottom-0 -mb-10 size-60 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />

            <div className="relative z-10 grid gap-6 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-400/20">
                  <Video size={13} />
                  Drishya Meet • Real-Time Video Conferencing
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {isStudent
                    ? "Join Live Classroom Video Calls"
                    : isTeacher
                    ? "Conduct Classes & Join Leadership Meetings"
                    : "Principal, Management & Faculty Video Meetings"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                  {isStudent
                    ? "Enter the unique code generated by your teacher (e.g. CLS-ABC-123) or pick a live scheduled class below."
                    : isTeacher
                    ? "Start a live video class to generate a join code for students, or enter a Principal meeting code (MTG-XXX-YYY)."
                    : isPrincipal
                    ? "Launch high-definition meetings with Management and Teachers. Share the generated code for instant access."
                    : "Enter the meeting code conducted by the Principal to join the executive conference room."}
                </p>
              </div>

              {/* Join with Code Box */}
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleJoinWithCode}
                  className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md space-y-3"
                >
                  <label className="block text-xs font-bold text-emerald-200">
                    Join with Generated Code
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder={isStudent ? "e.g. CLS-7K2-9MP" : "e.g. MTG-4X8-2QR"}
                      className="flex-1 rounded-xl border border-white/20 bg-slate-950/60 px-3.5 py-2.5 text-xs sm:text-sm font-mono font-bold tracking-wider text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none uppercase"
                    />
                    <button
                      type="submit"
                      disabled={joining}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition-all cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <LogIn size={15} />
                      <span>{joining ? "Joining..." : "Join Call"}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300/80 flex items-center gap-1.5">
                    <Lock size={11} className="text-emerald-400" />
                    <span>
                      {isStudent
                        ? "Students can join Teacher classes only."
                        : "Role-verified video rooms with camera, mic, screen share & chat."}
                    </span>
                  </p>
                </form>
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 text-xs">
              {[
                { key: "active", label: "Live & Scheduled" },
                { key: "ended", label: "Ended Sessions" },
                { key: "all", label: "All Rooms" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterTab(tab.key)}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    filterTab === tab.key
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{filteredRooms.length} Session(s) Available</span>
            </div>
          </div>

          {/* Rooms Grid */}
          {loading ? (
            <div className="py-16 flex justify-center">
              <LoadingSpinner text="Loading live classes and video meetings..." />
            </div>
          ) : filteredRooms.length === 0 ? (
            <Card className="p-12 text-center border border-slate-200 dark:border-slate-800">
              <Video size={38} className="mx-auto text-slate-300 dark:text-slate-700 mb-3" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                No {filterTab === "active" ? "active or scheduled" : ""} video rooms found
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {canCreateClass
                  ? "Click 'Conduct Live Class' above to generate a new classroom code and start teaching."
                  : canCreateMeeting
                  ? "Click 'Conduct Meeting' above to convene a session with Management and Teachers."
                  : "Ask your Teacher or Principal for a generated room code to join a live session."}
              </p>
            </Card>
          ) : (
            <div className="gsap-stagger-group grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRooms.map((room) => {
                const isLive = room.status === "LIVE";
                const isEnded = room.status === "ENDED";
                const isClass = room.room_type === "CLASS";
                const canJoinThis =
                  !isEnded &&
                  !(isPrincipal && isClass); // Principal oversees meetings; Teachers/Students join classes

                return (
                  <div
                    key={room.id}
                    className={`gsap-stagger-item rounded-2xl border p-5 flex flex-col justify-between transition-all shadow-xs bg-white dark:bg-slate-900 ${
                      isLive
                        ? "border-emerald-300 dark:border-emerald-800/80"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                            isClass
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800"
                              : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                          }`}
                        >
                          {isClass ? <GraduationCap size={11} /> : <ShieldCheck size={11} />}
                          <span>{isClass ? "Online Class" : "Leadership Meeting"}</span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isLive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 animate-pulse"
                              : isEnded
                              ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                          }`}
                        >
                          {isLive && <Radio size={10} />}
                          <span>{room.status}</span>
                        </span>
                      </div>

                      <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                        {room.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[32px]">
                        {room.description ||
                          (isClass
                            ? "Interactive faculty-led live class with audio, video, screen share, and classroom chat."
                            : "Official meeting conducted by Principal for Management and Teaching Faculty.")}
                      </p>

                      {/* Code Pill */}
                      <div className="mt-3.5 flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 px-3 py-2">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            Generated Join Code
                          </span>
                          <span className="font-mono text-xs sm:text-sm font-extrabold tracking-wider text-emerald-700 dark:text-emerald-400">
                            {room.room_code}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(room.room_code)}
                          className="rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedCode === room.room_code ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                          <span>{copiedCode === room.room_code ? "Copied" : "Copy"}</span>
                        </button>
                      </div>

                      {/* Meta */}
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="truncate">
                          <span className="text-[10px] text-slate-400 block">Host</span>
                          <strong className="text-slate-700 dark:text-slate-200">{room.host_name}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Participants</span>
                          <strong className="text-slate-700 dark:text-slate-200 flex items-center gap-1">
                            <Users size={12} className="text-emerald-500" />
                            {room.active_participants_count || 0} Active
                          </strong>
                        </div>
                        {room.class_section_name && (
                          <div className="truncate">
                            <span className="text-[10px] text-slate-400 block">Class</span>
                            <strong className="text-slate-700 dark:text-slate-200 flex items-center gap-1">
                              <School size={11} /> {room.class_section_name}
                            </strong>
                          </div>
                        )}
                        {room.subject_name && (
                          <div className="truncate">
                            <span className="text-[10px] text-slate-400 block">Subject</span>
                            <strong className="text-slate-700 dark:text-slate-200 flex items-center gap-1">
                              <BookOpen size={11} /> {room.subject_name}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {isEnded ? (
                        <div className="w-full py-2 text-center rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500">
                          Session Ended
                        </div>
                      ) : canJoinThis ? (
                        <button
                          type="button"
                          onClick={() => handleEnterRoom(room)}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 py-2.5 text-xs font-bold text-white shadow-sm hover:from-emerald-500 hover:to-teal-500 transition-all cursor-pointer"
                        >
                          <Video size={14} />
                          <span>{isLive ? "Join Meeting" : "Launch / Join Meeting"}</span>
                          <ArrowRight size={13} />
                        </button>
                      ) : (
                        <div className="w-full py-2 text-center rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-500">
                          Hosted by Faculty (Live Oversight)
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </>
          )}
        </main>
        <DashboardFooter role={userRole} />
      </div>

      {/* Create Live Class / Principal Meeting Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <Video size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isTeacher ? "Conduct Live Online Class" : "Conduct Leadership Meeting"}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isTeacher
                      ? "Generates a unique join code for your students."
                      : "For Principal, Management & Teaching Faculty."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isTeacher ? "Class Topic / Title *" : "Meeting Agenda / Title *"}
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={isTeacher ? "e.g. Calculus Chapter 4 Live Class" : "e.g. Monthly Academic & Staff Sync"}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {isTeacher && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Class Section (Optional)
                    </label>
                    <select
                      value={form.class_section}
                      onChange={(e) => setForm({ ...form, class_section: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="">Any Section (By Code)</option>
                      {options.class_sections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Subject (Optional)
                    </label>
                    <select
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="">General</option>
                      {options.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Description / Notes
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional instructions or meeting notes..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Launch Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, status: "LIVE" })}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      form.status === "LIVE"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Start Immediately
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, status: "SCHEDULED" })}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      form.status === "SCHEDULED"
                        ? "bg-sky-600 text-white border-sky-600"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Generate Code Only
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-5 py-2 font-bold text-white shadow-md hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 cursor-pointer"
                >
                  {creating ? "Generating..." : form.status === "LIVE" ? "Generate Code & Enter" : "Generate Join Code"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
