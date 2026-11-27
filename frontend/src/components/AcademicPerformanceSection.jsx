import React, { useState, useEffect, useMemo } from "react";
import {
  Award,
  TrendingUp,
  CheckCircle2,
  XCircle,
  FileCheck2,
  Sparkles,
  Users,
  Search,
  Filter,
  Eye,
  BookOpen,
  School,
  ChevronRight,
  ArrowUpRight,
  BarChart3,
  PieChart as PieIcon,
  RefreshCw,
  X,
  Crown,
  Calendar,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import examinationsApi from "../services/examinationsApi";
import api from "../services/api";
import StudentAnswerInspectionModal from "./StudentAnswerInspectionModal";

export default function AcademicPerformanceSection({ isPrincipal = false }) {
  const [classesList, setClassesList] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters for Students Table
  const [studentSearch, setStudentSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("all");

  // Individual Student Academic Report Drawer/Modal
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [loadingStudentDetail, setLoadingStudentDetail] = useState(false);
  const [studentModalOpen, setStudentModalOpen] = useState(false);

  // Inspection Modal for student's marked answers
  const [inspectionModalOpen, setInspectionModalOpen] = useState(false);
  const [inspectSubmission, setInspectSubmission] = useState(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    loadAnalytics(selectedClassId);
  }, [selectedClassId]);

  const loadClasses = async () => {
    try {
      const res = await api.get("/management/class-sections/");
      const list = Array.isArray(res.data) ? res.data : (res.data?.results || []);
      setClassesList(list);
    } catch (err) {
      console.error("Failed to load classes list", err);
    }
  };

  const loadAnalytics = async (classId) => {
    setLoading(true);
    try {
      const params = {};
      if (classId) params.class_section_id = classId;
      const res = await examinationsApi.getManagementAnalytics(params);
      setAnalytics(res.data);
    } catch (err) {
      toast.error("Failed to load academic analytics.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenStudentReport = async (studentId) => {
    setStudentModalOpen(true);
    setLoadingStudentDetail(true);
    try {
      const res = await examinationsApi.getStudentAcademicDetail(studentId);
      setSelectedStudentDetail(res.data);
    } catch (err) {
      toast.error("Failed to load student academic report.");
    } finally {
      setLoadingStudentDetail(false);
    }
  };

  const handleInspectAnswers = async (testId, attemptId) => {
    if (!testId || !attemptId) {
      toast.info("No detailed submission attempt available.");
      return;
    }
    setLoadingInspect(true);
    try {
      const res = await examinationsApi.getSubmissionDetail(testId, attemptId);
      setInspectSubmission(res.data);
      setInspectionModalOpen(true);
    } catch (err) {
      toast.error("Failed to load student's marked answers.");
    } finally {
      setLoadingInspect(false);
    }
  };

  // Filter students
  const filteredStudents = useMemo(() => {
    if (!analytics?.students_performance) return [];
    return analytics.students_performance.filter((s) => {
      if (tierFilter !== "all" && s.tier !== tierFilter) return false;
      if (studentSearch.trim()) {
        const q = studentSearch.toLowerCase();
        const name = (s.student_name || "").toLowerCase();
        const adm = (s.admission_number || "").toLowerCase();
        const cls = (s.class_section_name || "").toLowerCase();
        return name.includes(q) || adm.includes(q) || cls.includes(q);
      }
      return true;
    });
  }, [analytics?.students_performance, tierFilter, studentSearch]);

  // Donut chart calculations
  const donutData = useMemo(() => {
    if (!analytics?.score_distribution) return [];
    const dist = analytics.score_distribution;
    const slices = [
      { key: "distinction", label: dist.distinction?.label || "Distinction (≥75%)", count: dist.distinction?.count || 0, pct: dist.distinction?.percentage || 0, color: "#10b981" },
      { key: "first_class", label: dist.first_class?.label || "First Class (60-74%)", count: dist.first_class?.count || 0, pct: dist.first_class?.percentage || 0, color: "#06b6d4" },
      { key: "second_class", label: dist.second_class?.label || "Second Class (40-59%)", count: dist.second_class?.count || 0, pct: dist.second_class?.percentage || 0, color: "#f59e0b" },
      { key: "needs_attention", label: dist.needs_attention?.label || "Needs Improvement (<40%)", count: dist.needs_attention?.count || 0, pct: dist.needs_attention?.percentage || 0, color: "#f43f5e" },
    ];
    return slices;
  }, [analytics?.score_distribution]);

  // Compute SVG Donut paths
  const donutSegments = useMemo(() => {
    let cumulativeAngle = 0;
    const radius = 64;
    const cx = 80;
    const cy = 80;
    const total = donutData.reduce((sum, d) => sum + d.count, 0);

    if (total === 0) return [];

    return donutData.map((d) => {
      const sliceAngle = (d.count / total) * 360;
      const startAngle = cumulativeAngle;
      const endAngle = cumulativeAngle + sliceAngle;
      cumulativeAngle = endAngle;

      const startRad = (startAngle - 90) * (Math.PI / 180);
      const endRad = (endAngle - 90) * (Math.PI / 180);

      const x1 = cx + radius * Math.cos(startRad);
      const y1 = cy + radius * Math.sin(startRad);
      const x2 = cx + radius * Math.cos(endRad);
      const y2 = cy + radius * Math.sin(endRad);

      const largeArc = sliceAngle > 180 ? 1 : 0;
      const pathData = sliceAngle >= 359.9
        ? `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius}`
        : `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;

      return {
        ...d,
        pathData,
        strokeDasharray: `${sliceAngle} 360`,
      };
    });
  }, [donutData]);

  const selectedClassName = useMemo(() => {
    if (!selectedClassId) return "All Classes (Institutional Overview)";
    const found = classesList.find((c) => String(c.id) === String(selectedClassId));
    return found ? `${found.standard} - ${found.section}` : "Selected Class";
  }, [selectedClassId, classesList]);

  return (
    <div className="space-y-6">
      {/* Header & Class Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-linear-to-tr from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/25">
            <BarChart3 size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Academic Performance & Evaluations
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {isPrincipal ? "Principal Oversight" : "Management View"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live analytics across overall classes, subjects, and individual student assessments
            </p>
          </div>
        </div>

        {/* Class Section Filter Dropdown */}
        <div className="flex items-center gap-2.5">
          <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
            Scope:
          </label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          >
            <option value="">All Classes (Institutional Overview)</option>
            {classesList.map((cls) => (
              <option key={cls.id} value={cls.id}>
                Class {cls.standard} - {cls.section}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => loadAnalytics(selectedClassId)}
            className="p-2 text-slate-500 hover:text-emerald-600 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Refresh analytics data"
          >
            <RefreshCw size={16} className={loading ? "animate-spin text-emerald-600" : ""} />
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* KPI 1: Class Average */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Average Score
            </span>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 p-2.5 text-emerald-600 dark:text-emerald-400">
              <Award size={20} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
            {loading ? "—" : `${analytics?.average_percentage ?? "0.0"}%`}
          </p>
          <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
            <TrendingUp size={12} /> Across evaluated test papers
          </p>
        </div>

        {/* KPI 2: Pass Percentage */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Overall Pass Rate
            </span>
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/60 p-2.5 text-teal-600 dark:text-teal-400">
              <CheckCircle2 size={20} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-teal-600 dark:text-teal-400">
            {loading ? "—" : `${analytics?.pass_percentage ?? "0.0"}%`}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 font-medium">
            Meeting or exceeding passing marks
          </p>
        </div>

        {/* KPI 3: Top Performer */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Top Achievement
            </span>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 p-2.5 text-amber-600 dark:text-amber-400">
              <Crown size={20} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-amber-600 dark:text-amber-400">
            {loading ? "—" : `${analytics?.top_score ?? "0.0"}%`}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 font-medium">
            Lowest in group: {analytics?.lowest_score ?? "0.0"}%
          </p>
        </div>

        {/* KPI 4: Tests & Submissions */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tests & Papers
            </span>
            <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/60 p-2.5 text-indigo-600 dark:text-indigo-400">
              <FileCheck2 size={20} />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">
            {loading ? "—" : analytics?.total_attempts ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 font-medium">
            Across {analytics?.total_tests ?? 0} total scheduled exams
          </p>
        </div>
      </section>

      {/* Visual Analytics Row: Pie / Donut Chart & Subject Performance Bar Graph */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Grade & Score Distribution (Donut / Pie Chart) */}
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PieIcon size={18} className="text-emerald-600" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Score Distribution (Pie / Donut)
                </h4>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {selectedClassName}
              </span>
            </div>

            {/* SVG Donut Graphic */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 my-4">
              <div className="relative size-40 shrink-0">
                <svg viewBox="0 0 160 160" className="size-full -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r="60"
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="18"
                  />
                  {donutSegments.map((seg, idx) => (
                    <circle
                      key={idx}
                      cx="80"
                      cy="80"
                      r="60"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={`-${donutSegments
                        .slice(0, idx)
                        .reduce((acc, s) => acc + parseFloat(s.strokeDasharray), 0)}`}
                      strokeLinecap="round"
                      className="transition-all duration-700 ease-out"
                    />
                  ))}
                </svg>
                {/* Center metric */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-xs text-slate-400 font-medium">Avg Score</span>
                  <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                    {analytics?.average_percentage ?? "0.0"}%
                  </span>
                </div>
              </div>

              {/* Legend with counts */}
              <div className="space-y-2.5 w-full max-w-[220px]">
                {donutData.map((d) => (
                  <div key={d.key} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                      <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                        {d.label}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 dark:text-white shrink-0 ml-2">
                      {d.count} ({d.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Pass Rate: <strong className="text-emerald-600 font-bold">{analytics?.pass_percentage ?? 0}%</strong></span>
            <span>Total Attempts: <strong className="text-slate-700 dark:text-slate-200 font-bold">{analytics?.total_attempts ?? 0}</strong></span>
          </div>
        </div>

        {/* Right Column: Subject-Wise Performance (Bar Graph) */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-teal-600" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Subject-Wise Performance (Bar Graph)
              </h4>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              Average Score % per Subject
            </span>
          </div>

          {!analytics?.subject_analytics || analytics.subject_analytics.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No subject-specific evaluations recorded yet.
            </div>
          ) : (
            <div className="space-y-3.5">
              {analytics.subject_analytics.map((subj) => {
                const score = subj.avg_score || 0;
                let barColor = "bg-emerald-500";
                if (score < 40) barColor = "bg-rose-500";
                else if (score < 60) barColor = "bg-amber-500";
                else if (score < 75) barColor = "bg-teal-500";

                return (
                  <div key={subj.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {subj.name}
                        </span>
                        {subj.code && (
                          <span className="font-mono text-[10px] text-slate-400">({subj.code})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-400">
                          {subj.submissions_count || 0} papers
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {score.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${barColor}`}
                        style={{ width: `${Math.min(100, Math.max(3, score))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Class Comparison Overview (When All Classes are selected) */}
      {!selectedClassId && analytics?.class_analytics && analytics.class_analytics.length > 0 && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <School size={18} className="text-indigo-600" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Class-by-Class Comparative Performance
              </h4>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">
              School-wide Roster
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {analytics.class_analytics.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedClassId(String(c.id))}
                className="cursor-pointer p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                    {c.name}
                  </span>
                  <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    {c.avg_score}% Avg
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{c.student_count} Students • {c.submissions_count} Papers</span>
                  <span className="text-emerald-600 font-semibold">{c.pass_rate}% Pass</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Individual Students Performance Directory Table */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Individual Students Academic Performance
            </h4>
            <p className="text-xs text-slate-400 mt-0.5">
              Click "View Report" to inspect detailed student tests, grades, and answers marked
            </p>
          </div>

          {/* Search & Tier Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search student or roll..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="all">All Performance Tiers</option>
              <option value="Distinction">Distinction (≥75%)</option>
              <option value="First Class">First Class (60-74%)</option>
              <option value="Second Class">Second Class (40-59%)</option>
              <option value="Needs Attention">Needs Attention (&lt;40%)</option>
            </select>
          </div>
        </div>

        {/* Students Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Roll / ID</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3 text-center">Tests Taken</th>
                <th className="px-4 py-3 text-right">Average %</th>
                <th className="px-4 py-3 text-right">Top Score</th>
                <th className="px-4 py-3">Performance Tier</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    No students match the current criteria.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st) => (
                  <tr key={st.student_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      {st.student_name}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">{st.admission_number}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-400">
                      {st.class_section_name}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                      {st.tests_taken}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900 dark:text-white">
                      {st.average_score}%
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">
                      {st.highest_score}%
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          st.tier === "Distinction"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : st.tier === "First Class"
                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                            : st.tier === "Second Class"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        }`}
                      >
                        {st.tier}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenStudentReport(st.student_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 px-2.5 py-1 text-xs font-bold transition-colors"
                      >
                        <Eye size={12} />
                        <span>View Report</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Academic Dossier Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/90 dark:bg-slate-950/80">
              <div className="flex items-center gap-3">
                <div className="size-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/30">
                  <Users size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {loadingStudentDetail ? "Loading..." : selectedStudentDetail?.student_name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Roll: {selectedStudentDetail?.admission_number} • Class: {selectedStudentDetail?.class_section}
                    {selectedStudentDetail?.class_teacher && ` • Teacher: ${selectedStudentDetail.class_teacher}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="size-8 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loadingStudentDetail || !selectedStudentDetail ? (
                <div className="py-12 text-center text-xs text-slate-400">Loading student academic history...</div>
              ) : (
                <>
                  {/* Student Top KPIs */}
                  <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Average Score</span>
                      <span className="text-xl font-extrabold text-emerald-600">{selectedStudentDetail.average_percentage}%</span>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Tests Taken</span>
                      <span className="text-xl font-extrabold text-slate-900 dark:text-white">{selectedStudentDetail.total_tests_taken}</span>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Highest Score</span>
                      <span className="text-xl font-extrabold text-amber-600">{selectedStudentDetail.highest_percentage}%</span>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Passed Exams</span>
                      <span className="text-xl font-extrabold text-teal-600">{selectedStudentDetail.pass_count} / {selectedStudentDetail.total_tests_taken}</span>
                    </div>
                  </div>

                  {/* Subject Averages */}
                  {selectedStudentDetail.subject_breakdown?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Subject Performance</h4>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {selectedStudentDetail.subject_breakdown.map((s, idx) => (
                          <div key={idx} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex justify-between items-center text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{s.subject}</span>
                            <span className="font-bold text-emerald-600">{s.avg_percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* All Tests Taken */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Examination Attempts & Answers</h4>
                    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold">
                          <tr>
                            <th className="px-4 py-2.5">Test Title</th>
                            <th className="px-4 py-2.5">Subject</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Marks</th>
                            <th className="px-4 py-2.5 text-right">Percentage</th>
                            <th className="px-4 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedStudentDetail.tests?.map((t) => (
                            <tr key={t.attempt_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                              <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{t.test_title}</td>
                              <td className="px-4 py-2.5 text-slate-500">{t.subject}</td>
                              <td className="px-4 py-2.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  t.passed ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-rose-100 text-rose-800"
                                }`}>
                                  {t.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold text-slate-800 dark:text-slate-200">
                                {t.marks_obtained} / {t.total_marks}
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold text-emerald-600">
                                {t.percentage}%
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleInspectAnswers(t.test_id, t.attempt_id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 rounded-lg hover:bg-indigo-100 transition-colors"
                                >
                                  <Eye size={12} />
                                  <span>View Marked Answers</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reusable Student Marked Answers Modal for Management & Principal */}
      <StudentAnswerInspectionModal
        isOpen={inspectionModalOpen && Boolean(inspectSubmission)}
        onClose={() => setInspectionModalOpen(false)}
        submissionDetail={inspectSubmission}
        readOnly={true}
      />
    </div>
  );
}
