import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  Bot,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Send,
  Save,
  RefreshCw,
  CalendarDays,
  Users,
  School,
  BookOpen,
  Wand2,
  SlidersHorizontal,
  ArrowRight,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { confirmWithToast } from "../../services/confirmToast";
import api from "../../services/api";
import Sidebar from "../../components/Sidebar";
import DashboardHeader from "../../components/DashboardHeader";
import DashboardFooter from "../../components/DashboardFooter";
import { Card, LoadingSpinner, EmptyState } from "../../components/UIComponents";

const DAY_LABELS = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
};

export default function AgentTimetablePage() {
  const userRole = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "MANAGEMENT"
  ).toUpperCase();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [roster, setRoster] = useState({ classes: [], subjects: [], teachers: [] });

  // Input Mode: "prompt" | "structured"
  const [inputMode, setInputMode] = useState("prompt");
  const [promptText, setPromptText] = useState("");
  const [spec, setSpec] = useState({
    days: 5,
    periodsPerDay: 6,
    exclusiveLabs: false,
    classes: [],
    teachers: [],
  });

  // Pipeline Output State
  const [parsing, setParsing] = useState(false);
  const [solving, setSolving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [parserMeta, setParserMeta] = useState(null);
  const [validation, setValidation] = useState(null);
  const [solverResult, setSolverResult] = useState(null);
  const [narrative, setNarrative] = useState(null);

  // Preview Controls
  const [activePreviewClass, setActivePreviewClass] = useState("");
  const [previewView, setPreviewView] = useState("class"); // "class" | "teacher"
  const [activePreviewTeacher, setActivePreviewTeacher] = useState("");
  const [nlEditText, setNlEditText] = useState("");

  const fetchRoster = useCallback(async () => {
    try {
      const res = await api.get("/management/timetable/ai/context/");
      const r = res.data?.roster || { classes: [], subjects: [], teachers: [] };
      setRoster(r);

      // Build smart starter prompt & default structured spec from live DB
      const sampleClasses = (r.classes || []).slice(0, 2).map((c) => c.id);
      const sampleTeacher = (r.teachers || [])[0];
      if (sampleClasses.length > 0) {
        const subPart = (r.subjects || [])
          .slice(0, 4)
          .map((s) => `${s.name} 5`)
          .join(", ");
        const tRule = sampleTeacher
          ? `${sampleTeacher.name} max 5 periods/day, unavailable Friday period 6.`
          : "";
        setPromptText(
          (prev) =>
            prev ||
            `5 days, 6 periods per day for ${sampleClasses.join(" and ")}. Weekly periods: ${subPart || "all assigned subjects"}. ${tRule}`
        );
      }

      if (r.classes?.length) {
        setSpec((prev) => {
          if (prev.classes.length > 0) return prev;
          return {
            ...prev,
            classes: r.classes.slice(0, 3).map((c) => {
              const subs = {};
              const defaultSubs = (r.subjects || []).slice(0, 4);
              defaultSubs.forEach((s) => {
                subs[s.name] = 5;
              });
              return { id: c.id, subjects: subs };
            }),
            teachers: (r.teachers || []).map((t) => ({
              id: t.id,
              name: t.name,
              subjects: t.subjects || [],
              classes: t.classes || [],
              maxPerDay: 6,
              unavailable: [],
            })),
          };
        });
      }
    } catch {
      toast.error("Failed to load school roster for timetable agent.");
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  const handleRefreshRoster = () => {
    setLoadingRoster(true);
    fetchRoster();
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (active) {
        await fetchRoster();
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [fetchRoster]);

  const applyResponseState = (data) => {
    if (data.parser_mode) {
      setParserMeta({ mode: data.parser_mode, cached: Boolean(data.cached) });
    }
    if (data.validation) {
      setValidation(data.validation);
    }
    if (data.spec) {
      setSpec(data.spec);
    }
    if (data.solver_result !== undefined) {
      setSolverResult(data.solver_result);
      const assignments = data.solver_result?.assignments || [];
      if (assignments.length > 0) {
        const firstClass = assignments[0].class_id;
        const firstTeacher = assignments[0].teacher;
        setActivePreviewClass((prev) =>
          assignments.some((a) => a.class_id === prev) ? prev : firstClass
        );
        setActivePreviewTeacher((prev) =>
          assignments.some((a) => a.teacher === prev) ? prev : firstTeacher
        );
      }
    }
    if (data.narrative) {
      setNarrative(data.narrative);
    }
  };

  const handleParseAndValidate = async () => {
    setParsing(true);
    try {
      const payload = inputMode === "prompt" ? { prompt: promptText } : { spec };
      const res = await api.post("/management/timetable/ai/parse/", payload);
      applyResponseState({
        ...res.data,
        spec: res.data.validation?.normalized_spec || res.data.raw_spec,
      });
      if (res.data.validation?.valid) {
        toast.success("Parsed & validated against school database! Ready to solve.");
      } else {
        toast.warning("Parser finished with validation issues to review.");
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to parse timetable instructions.");
    } finally {
      setParsing(false);
    }
  };

  const handleGenerate = async (e) => {
    e?.preventDefault();
    setSolving(true);
    try {
      const payload = inputMode === "prompt" ? { prompt: promptText } : { spec };
      const res = await api.post("/management/timetable/ai/generate/", payload);
      applyResponseState(res.data);
      toast.success("Clash-free timetable solved!");
    } catch (err) {
      const data = err.response?.data;
      if (data) applyResponseState(data);
      toast.error(
        data?.detail ||
          data?.validation?.errors?.[0] ||
          data?.solver_result?.conflicts?.[0] ||
          "Could not solve timetable with current constraints."
      );
    } finally {
      setSolving(false);
    }
  };

  const handleApplyNlEdit = async (e) => {
    e.preventDefault();
    if (!nlEditText.trim()) return;
    setEditing(true);
    try {
      const res = await api.post("/management/timetable/ai/edit/", {
        spec,
        assignments: solverResult?.assignments || [],
        instruction: nlEditText.trim(),
      });
      applyResponseState(res.data);
      setNlEditText("");
      toast.success("Applied natural-language constraint and re-solved!");
    } catch (err) {
      const data = err.response?.data;
      if (data) applyResponseState(data);
      toast.error(
        data?.detail ||
          data?.solver_result?.conflicts?.[0] ||
          "Could not apply that edit without clashes."
      );
    } finally {
      setEditing(false);
    }
  };

  const handlePublishToDb = () => {
    const assignments = solverResult?.assignments || [];
    if (!assignments.length) return;

    const targetClasses = Array.from(new Set(assignments.map((a) => a.class_id)));
    confirmWithToast(
      `Save ${assignments.length} periods for ${targetClasses.join(", ")} to live school timetable?`,
      async () => {
        setPublishing(true);
        try {
          const res = await api.post("/management/timetable/ai/publish/", { assignments });
          toast.success(res.data?.message || "Published timetable to school database!");
        } catch (err) {
          toast.error(err.response?.data?.detail || "Failed to publish timetable.");
        } finally {
          setPublishing(false);
        }
      },
      {
        confirmText: "Publish Live Timetable",
        description: "Replaces existing timetable entries for the generated class section(s) atomically.",
      }
    );
  };

  // Structured Form Helpers
  const updateClassSubjectQuota = (classIdx, subjName, nextVal) => {
    setSpec((prev) => {
      const classes = prev.classes.map((c, idx) => {
        if (idx !== classIdx) return c;
        return {
          ...c,
          subjects: { ...c.subjects, [subjName]: Math.max(0, Number(nextVal || 0)) },
        };
      });
      return { ...prev, classes };
    });
  };

  const updateTeacherField = (tIdx, field, value) => {
    setSpec((prev) => {
      const teachers = prev.teachers.map((t, idx) =>
        idx === tIdx ? { ...t, [field]: value } : t
      );
      return { ...prev, teachers };
    });
  };

  const solvedClasses = useMemo(() => {
    const assignments = solverResult?.assignments || [];
    return Array.from(new Set(assignments.map((a) => a.class_id)));
  }, [solverResult]);

  const solvedTeachers = useMemo(() => {
    const assignments = solverResult?.assignments || [];
    return Array.from(new Set(assignments.map((a) => a.teacher)));
  }, [solverResult]);

  const gridMatrix = useMemo(() => {
    const assignments = solverResult?.assignments || [];
    const map = {};
    assignments.forEach((a) => {
      if (previewView === "class" && a.class_id === activePreviewClass) {
        map[`${a.day}-${a.period}`] = a;
      } else if (previewView === "teacher" && a.teacher === activePreviewTeacher) {
        map[`${a.day}-${a.period}`] = a;
      }
    });
    return map;
  }, [solverResult, previewView, activePreviewClass, activePreviewTeacher]);

  const activeDays = solverResult?.days || ["MON", "TUE", "WED", "THU", "FRI"];
  const activePeriods = Array.from(
    { length: solverResult?.periods_per_day || spec.periodsPerDay || 6 },
    (_, i) => i + 1
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100">
      <Sidebar role={userRole} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <DashboardHeader
          title="AI Hybrid Timetable Generator"
          subtitle="Parser Agent + DB Validator + Deterministic Constraint Solver (Zero Clashes) + Narrator"
          onOpenSidebar={() => setSidebarOpen(true)}
          actions={
            <div className="flex items-center gap-2">
              <Link
                to="/management/timetable"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <CalendarDays size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>Live Timetable Grid</span>
              </Link>
              <button
                type="button"
                onClick={handleRefreshRoster}
                disabled={loadingRoster}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                title="Refresh Roster"
              >
                <RefreshCw size={15} className={loadingRoster ? "animate-spin text-emerald-600" : ""} />
              </button>
            </div>
          }
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Architecture Pipeline Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { step: "1. Parser Agent", desc: "NLP -> JSON spec via DB RAG", icon: Bot, active: Boolean(parserMeta) },
              { step: "2. Validator", desc: "Rejects unknown staff & overloads", icon: ShieldCheck, active: Boolean(validation?.valid) },
              { step: "3. CP-SAT / CSP Solver", desc: "Deterministic clash-free matrix", icon: Cpu, active: Boolean(solverResult?.feasible) },
              { step: "4. Narrator & Publish", desc: "Explains & saves to DB", icon: Sparkles, active: Boolean(narrative) },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className={`rounded-2xl border p-3.5 flex items-center gap-3 transition-colors ${
                    item.active
                      ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div
                    className={`size-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.active
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    <Icon size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.step}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {loadingRoster ? (
            <LoadingSpinner text="Loading school classes, subjects, and faculty allocations..." />
          ) : (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Input Spec (Natural Language OR Structured Quotas) */}
              <div className="lg:col-span-5 space-y-5">
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Wand2 size={16} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Scheduling Input Contract</span>
                    </h2>

                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setInputMode("prompt")}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          inputMode === "prompt"
                            ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        Natural Language
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode("structured")}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          inputMode === "structured"
                            ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        Structured Form
                      </button>
                    </div>
                  </div>

                  {inputMode === "prompt" ? (
                    <div className="mt-4 space-y-3">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Describe classes, weekly subject periods & teacher constraints:
                      </label>
                      <textarea
                        rows={5}
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        placeholder="e.g. 5 days, 7 periods per day for 10th Grade - A. Math 6, Physics 5, English 5. Mr. Rao unavailable Friday period 6 and 7, max 5 periods/day."
                        className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />

                      {/* DB Roster Chips for quick insertion (RAG grounding preview) */}
                      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2 text-[11px]">
                        <p className="font-bold text-slate-500 uppercase tracking-wider">
                          Verified DB Roster ({roster.classes.length} classes • {roster.teachers.length} teachers)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {roster.classes.slice(0, 5).map((c) => (
                            <button
                              key={c.db_id}
                              type="button"
                              onClick={() => setPromptText((p) => `${p.trim()} ${c.id}`.trim())}
                              className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
                            >
                              + {c.id}
                            </button>
                          ))}
                          {roster.teachers.slice(0, 4).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setPromptText((p) => `${p.trim()} ${t.name}`.trim())}
                              className="rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                            >
                              + {t.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-4 text-xs">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Days / Week</label>
                          <select
                            value={spec.days}
                            onChange={(e) => setSpec({ ...spec, days: Number(e.target.value) })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 font-semibold"
                          >
                            <option value={5}>5 Days (Mon-Fri)</option>
                            <option value={6}>6 Days (Mon-Sat)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Periods / Day</label>
                          <select
                            value={spec.periodsPerDay}
                            onChange={(e) => setSpec({ ...spec, periodsPerDay: Number(e.target.value) })}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2 font-semibold"
                          >
                            {[5, 6, 7, 8].map((n) => (
                              <option key={n} value={n}>{n} Periods</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(spec.exclusiveLabs)}
                          onChange={(e) => setSpec({ ...spec, exclusiveLabs: e.target.checked })}
                          className="accent-emerald-600 size-3.5"
                        />
                        <span>Prevent shared Lab / Practical double-booking across classes</span>
                      </label>

                      <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                        {spec.classes.map((cls, cIdx) => {
                          const sum = Object.values(cls.subjects || {}).reduce((a, b) => a + Number(b || 0), 0);
                          const cap = spec.days * spec.periodsPerDay;
                          return (
                            <div key={cls.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <School size={13} className="text-emerald-600" /> {cls.id}
                                </span>
                                <span className={`font-bold ${sum > cap ? "text-rose-500" : "text-emerald-600"}`}>
                                  {sum}/{cap} periods
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {roster.subjects.slice(0, 6).map((s) => (
                                  <div key={s.id} className="flex items-center justify-between gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 px-2 py-1">
                                    <span className="truncate text-[11px]">{s.name}</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={20}
                                      value={cls.subjects?.[s.name] ?? 0}
                                      onChange={(e) => updateClassSubjectQuota(cIdx, s.name, e.target.value)}
                                      className="w-12 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-center font-bold"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}

                        {spec.teachers.slice(0, 5).map((t, tIdx) => (
                          <div key={t.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold truncate">{t.name}</p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {(t.subjects || []).join(", ") || "No subjects assigned"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-slate-500">Max/day:</span>
                              <input
                                type="number"
                                min={1}
                                max={spec.periodsPerDay}
                                value={t.maxPerDay}
                                onChange={(e) => updateTeacherField(tIdx, "maxPerDay", Number(e.target.value))}
                                className="w-11 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 text-center font-bold"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Pipeline Action Buttons */}
                  <div className="mt-5 flex flex-wrap gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={handleParseAndValidate}
                      disabled={parsing || solving}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                    >
                      <SlidersHorizontal size={14} />
                      <span>{parsing ? "Validating..." : "Parse & Validate"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={solving || parsing}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles size={14} />
                      <span>{solving ? "Solving..." : "Generate Timetable"}</span>
                    </button>
                  </div>
                </Card>

                {/* Step 2: Validator Output Box */}
                {validation && (
                  <Card>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2 mb-3">
                      {validation.valid ? (
                        <CheckCircle2 size={15} className="text-emerald-500" />
                      ) : (
                        <AlertCircle size={15} className="text-rose-500" />
                      )}
                      <span>Validator Check {parserMeta ? `(${parserMeta.mode}${parserMeta.cached ? " • cached" : ""})` : ""}</span>
                    </h3>

                    {validation.errors?.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-rose-600 dark:text-rose-400 mb-3">
                        {validation.errors.map((err, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <AlertCircle size={13} className="shrink-0 mt-0.5" />
                            <span>{err}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {validation.warnings?.length > 0 && (
                      <ul className="space-y-1.5 text-xs text-amber-700 dark:text-amber-300">
                        {validation.warnings.map((w, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                            <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {validation.valid && !validation.warnings?.length && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                        All class quotas, faculty qualifications, and DB records passed validation.
                      </p>
                    )}
                  </Card>
                )}
              </div>

              {/* Right Column: Solved Grid, Narrator Report & NL Edit Loop */}
              <div className="lg:col-span-7 space-y-5">
                {/* Step 4: Narrator Summary */}
                {narrative && (
                  <Card className="border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="size-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Bot size={18} />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            Narrator Summary & Solver Metrics
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {narrative.summary}
                          </p>
                        </div>
                      </div>

                      {solverResult?.feasible && (
                        <button
                          type="button"
                          onClick={handlePublishToDb}
                          disabled={publishing}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white shadow-md cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Save size={14} />
                          <span>{publishing ? "Publishing..." : "Save to Live Timetable"}</span>
                        </button>
                      )}
                    </div>

                    {narrative.teacher_utilization?.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-emerald-200/60 dark:border-emerald-900/50 grid sm:grid-cols-3 gap-2.5">
                        {narrative.teacher_utilization.map((tu) => (
                          <div key={tu.teacher} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 text-xs">
                            <div className="flex items-center justify-between font-semibold">
                              <span className="truncate">{tu.teacher}</span>
                              <span className="text-emerald-600 dark:text-emerald-400 shrink-0">
                                {tu.assigned_periods}/{tu.max_capacity}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{ width: `${Math.min(100, Math.round((tu.assigned_periods / Math.max(1, tu.max_capacity)) * 100))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {solverResult && !solverResult.feasible && solverResult.conflicts?.length > 0 && (
                      <div className="mt-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200 space-y-1">
                        <p className="font-bold">Minimal Conflicting Set Detected:</p>
                        {solverResult.conflicts.map((c, idx) => (
                          <p key={idx}>• {c}</p>
                        ))}
                      </div>
                    )}
                  </Card>
                )}

                {/* Natural-Language Tweak Bar */}
                {solverResult?.feasible && (
                  <Card>
                    <form onSubmit={handleApplyNlEdit} className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={nlEditText}
                        onChange={(e) => setNlEditText(e.target.value)}
                        placeholder='Try targeted edit: "Move Mr. Rao Friday period 6 elsewhere"'
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={editing || !nlEditText.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <Send size={13} />
                        <span>{editing ? "Re-solving..." : "Apply Edit"}</span>
                      </button>
                    </form>
                  </Card>
                )}

                {/* Solved Schedule Matrix */}
                {solverResult?.feasible ? (
                  <Card noPadding className="overflow-hidden">
                    <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                          <button
                            type="button"
                            onClick={() => setPreviewView("class")}
                            className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                              previewView === "class"
                                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                                : "text-slate-500"
                            }`}
                          >
                            By Class
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewView("teacher")}
                            className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                              previewView === "teacher"
                                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs"
                                : "text-slate-500"
                            }`}
                          >
                            By Teacher
                          </button>
                        </div>

                        {previewView === "class" ? (
                          <select
                            value={activePreviewClass}
                            onChange={(e) => setActivePreviewClass(e.target.value)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
                          >
                            {solvedClasses.map((cid) => (
                              <option key={cid} value={cid}>{cid}</option>
                            ))}
                          </select>
                        ) : (
                          <select
                            value={activePreviewTeacher}
                            onChange={(e) => setActivePreviewTeacher(e.target.value)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
                          >
                            {solvedTeachers.map((tn) => (
                              <option key={tn} value={tn}>{tn}</option>
                            ))}
                          </select>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <Clock size={12} />
                        {solverResult.solve_time_ms} ms • 0 clashes
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="px-4 py-3 font-bold">Period</th>
                            {activeDays.map((d) => (
                              <th key={d} className="px-3 py-3 font-bold min-w-[130px]">
                                {DAY_LABELS[d] || d}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {activePeriods.map((p) => (
                            <tr key={p} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                              <td className="px-4 py-3 font-bold text-slate-500 whitespace-nowrap">
                                P{p}
                              </td>
                              {activeDays.map((d) => {
                                const cell = gridMatrix[`${d}-${p}`];
                                return (
                                  <td key={d} className="px-2.5 py-2.5">
                                    {cell ? (
                                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-2">
                                        <p className="font-bold text-emerald-900 dark:text-emerald-200 truncate flex items-center gap-1">
                                          <BookOpen size={11} className="shrink-0" />
                                          <span className="truncate">{cell.subject}</span>
                                        </p>
                                        <p className="text-[10px] text-emerald-700 dark:text-emerald-400 truncate mt-0.5 flex items-center gap-1">
                                          <Users size={10} className="shrink-0" />
                                          <span className="truncate">
                                            {previewView === "class" ? cell.teacher : cell.class_id}
                                          </span>
                                        </p>
                                      </div>
                                    ) : (
                                      <span className="text-[11px] text-slate-400 dark:text-slate-600">— Free —</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                ) : (
                  <EmptyState
                    icon={CalendarDays}
                    title="Ready to Generate Clash-Free Timetable"
                    description="Enter natural-language rules or switch to the Structured Form on the left, then click Generate Timetable."
                    action={
                      <button
                        type="button"
                        onClick={handleGenerate}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        <Sparkles size={14} />
                        <span>Run Hybrid Timetable Agent</span>
                        <ArrowRight size={13} />
                      </button>
                    }
                  />
                )}
              </div>
            </div>
          )}
        </main>
        <DashboardFooter role={userRole} />
      </div>
    </div>
  );
}
