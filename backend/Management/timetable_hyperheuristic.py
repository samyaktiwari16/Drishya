import json
import math
import os
import urllib.error
import urllib.request
from collections import defaultdict

from .timetable_solver import DAY_CODES, _normalize_unavailable

STRATEGY_CATALOG = {
    "cp_sat_preference_max": {
        "label": "CP-SAT Preference-Max",
        "description": "Low contention detected; aggressively optimizes morning/afternoon slots, non-consecutive teacher periods, and gap reduction.",
        "weights": {
            "spread": 14,
            "late_activity": 6,
            "morning_afternoon": 16,
            "consecutive_teacher": 18,
            "consecutive_subject": 10,
            "teacher_gap": 6,
        },
        "solver_params": {
            "num_workers": 4,
            "time_limit_scale": 1.0,
            "use_local_search": True,
        },
    },
    "cp_sat_balanced": {
        "label": "CP-SAT Balanced",
        "description": "Balanced multi-objective CP-SAT formulation trading off workload fairness, daily spread, free gaps, and user preferences.",
        "weights": {
            "spread": 10,
            "late_activity": 4,
            "morning_afternoon": 10,
            "consecutive_teacher": 12,
            "consecutive_subject": 8,
            "teacher_gap": 4,
        },
        "solver_params": {
            "num_workers": 4,
            "time_limit_scale": 1.0,
            "use_local_search": True,
        },
    },
    "cp_sat_tight_feasibility": {
        "label": "CP-SAT Feasibility-First",
        "description": "High teacher contention or tight slot capacity; prioritizes finding a valid clash-free schedule first with lighter soft weights.",
        "weights": {
            "spread": 6,
            "late_activity": 2,
            "morning_afternoon": 5,
            "consecutive_teacher": 6,
            "consecutive_subject": 4,
            "teacher_gap": 2,
        },
        "solver_params": {
            "num_workers": 4,
            "time_limit_scale": 1.4,
            "use_local_search": False,
        },
    },
    "hybrid_lns_csp": {
        "label": "Hybrid MRV + Local Search CSP",
        "description": "Uses minimum-remaining-values backtracking with forward checking followed by swap-based local search refinement.",
        "weights": {
            "spread": 12,
            "late_activity": 5,
            "morning_afternoon": 12,
            "consecutive_teacher": 14,
            "consecutive_subject": 8,
            "teacher_gap": 5,
        },
        "solver_params": {
            "num_workers": 1,
            "time_limit_scale": 1.2,
            "use_local_search": True,
        },
    },
}


def _get_gemini_api_key():
    return (os.environ.get("GEMINI_API_KEY") or "").strip()


def _call_gemini_json(system_prompt: str, user_payload: dict, timeout: int = 12):
    """
    Lightweight Gemini OpenAI-compatible JSON helper using stdlib urllib.
    Returns parsed dict on success, or None if unconfigured / unreachable.
    """
    api_key = _get_gemini_api_key()
    if not api_key:
        return None

    model = os.environ.get("GEMINI_TIMETABLE_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"
    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(user_payload)},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0,
    }
    try:
        req = urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)
    except (urllib.error.URLError, KeyError, IndexError, ValueError, TimeoutError):
        return None


def compute_problem_metrics(spec: dict) -> dict:
    """Computes teacher availability, subject demand, contention & complexity metrics."""
    days = min(max(int(spec.get("days", 5)), 1), 6)
    periods = min(max(int(spec.get("periodsPerDay", 7)), 1), 10)
    day_codes = DAY_CODES[:days]
    classes = spec.get("classes") or []
    teachers = spec.get("teachers") or []
    prefs = spec.get("preferences") or {}

    total_class_capacity = max(1, len(classes) * days * periods)
    total_demand = sum(
        int(cnt or 0)
        for c in classes
        for cnt in (c.get("subjects") or {}).values()
        if int(cnt or 0) > 0
    )

    demand_utilization = total_demand / total_class_capacity if total_class_capacity else 0.0

    teacher_capacities = []
    blocked_slots_total = 0
    for t in teachers:
        blocked = _normalize_unavailable(t.get("unavailable"), day_codes)
        blocked_slots_total += sum(1 for d, p in blocked if 0 <= d < days and 1 <= p <= periods)
        max_per_day = max(1, int(t.get("maxPerDay") or periods))
        avail = sum(
            min(max_per_day, sum(1 for p in range(1, periods + 1) if (d, p) not in blocked))
            for d in range(days)
        )
        teacher_capacities.append(avail)

    total_teacher_capacity = sum(teacher_capacities)
    availability_ratio = (
        total_teacher_capacity / total_demand if total_demand > 0 else float(total_teacher_capacity or 1)
    )

    eligible_counts = []
    sole_teacher_pairs = 0
    for c in classes:
        cid = str(c["id"])
        for subj, cnt in (c.get("subjects") or {}).items():
            if int(cnt or 0) <= 0:
                continue
            elig = sum(
                1
                for t in teachers
                if subj in (t.get("subjects") or []) and (not t.get("classes") or cid in t.get("classes"))
            )
            eligible_counts.append(elig)
            if elig <= 1:
                sole_teacher_pairs += 1

    avg_eligible = (sum(eligible_counts) / len(eligible_counts)) if eligible_counts else 0.0
    total_possible_teacher_slots = max(1, len(teachers) * days * periods)
    blocked_ratio = blocked_slots_total / total_possible_teacher_slots

    pref_count = (
        len(prefs.get("morningSubjects") or [])
        + len(prefs.get("afternoonSubjects") or [])
        + (1 if prefs.get("avoidConsecutiveTeachers") else 0)
        + (1 if prefs.get("maxConsecutivePeriods") else 0)
        + (1 if prefs.get("avoidConsecutiveSameSubject") else 0)
        + (1 if prefs.get("minimizeTeacherGaps") else 0)
    )

    # Composite complexity score (0..100)
    size_component = min(30.0, (total_demand / 120.0) * 30.0)
    util_component = min(25.0, demand_utilization * 25.0)
    scarcity_component = 20.0 if availability_ratio < 1.15 else (
        14.0 if availability_ratio < 1.4 else (7.0 if availability_ratio < 1.8 else 2.0)
    )
    block_component = min(15.0, blocked_ratio * 45.0)
    pref_component = min(10.0, pref_count * 2.0)
    complexity_score = int(round(min(100.0, size_component + util_component + scarcity_component + block_component + pref_component)))

    if complexity_score >= 75:
        complexity_tier = "critical"
    elif complexity_score >= 50:
        complexity_tier = "high"
    elif complexity_score >= 28:
        complexity_tier = "moderate"
    else:
        complexity_tier = "low"

    return {
        "classes_count": len(classes),
        "teachers_count": len(teachers),
        "days": days,
        "periods_per_day": periods,
        "total_demand": total_demand,
        "total_class_capacity": len(classes) * days * periods,
        "total_teacher_capacity": total_teacher_capacity,
        "demand_utilization": round(demand_utilization, 3),
        "teacher_availability_ratio": round(availability_ratio, 2),
        "avg_eligible_teachers_per_subject": round(avg_eligible, 2),
        "sole_teacher_pairs": sole_teacher_pairs,
        "blocked_slots": blocked_slots_total,
        "preference_count": pref_count,
        "complexity_score": complexity_score,
        "complexity_tier": complexity_tier,
    }


def select_heuristic_strategy(spec: dict, has_ortools: bool = True, allow_llm: bool = True) -> dict:
    """
    Step [3] AI Heuristic Selector:
    Chooses the optimal CP-SAT / Hybrid CSP strategy based on teacher availability,
    subject demand, preference density, and timetable complexity.
    """
    metrics = compute_problem_metrics(spec)

    if not has_ortools:
        chosen_id = "hybrid_lns_csp"
        rationale = "OR-Tools CP-SAT is unavailable; selected MRV backtracking + local-search CSP."
    elif (
        metrics["teacher_availability_ratio"] < 1.25
        or metrics["demand_utilization"] > 0.90
        or (metrics["avg_eligible_teachers_per_subject"] > 0 and metrics["avg_eligible_teachers_per_subject"] <= 1.05 and metrics["demand_utilization"] > 0.80)
    ):
        chosen_id = "cp_sat_tight_feasibility"
        rationale = (
            f"Tight capacity detected (availability ratio {metrics['teacher_availability_ratio']}x, "
            f"demand utilization {int(metrics['demand_utilization'] * 100)}%). "
            "Prioritizing feasibility first with extended CP-SAT budget."
        )
    elif metrics["total_demand"] > 180 and metrics["complexity_score"] >= 75:
        chosen_id = "hybrid_lns_csp"
        rationale = (
            f"Large timetable ({metrics['total_demand']} lessons, complexity {metrics['complexity_score']}/100). "
            "Selected Hybrid MRV + Local Search CSP for fast feasible construction and polish."
        )
    elif metrics["teacher_availability_ratio"] >= 1.55 and metrics["demand_utilization"] <= 0.78:
        chosen_id = "cp_sat_preference_max"
        rationale = (
            f"Healthy teacher slack ({metrics['teacher_availability_ratio']}x availability, "
            f"{int(metrics['demand_utilization'] * 100)}% utilization). "
            "Aggressively optimizing morning/afternoon placement and teacher consecutive-period preferences."
        )
    else:
        chosen_id = "cp_sat_balanced"
        rationale = (
            f"Moderate complexity ({metrics['complexity_score']}/100) with balanced demand/supply. "
            "Using balanced multi-objective CP-SAT weights."
        )

    selection_mode = "adaptive_rule"
    if allow_llm and _get_gemini_api_key():
        llm_choice = _call_gemini_json(
            system_prompt=(
                "You are an AI Hyper-Heuristic Selector for a school timetable solver. "
                "Pick the single best strategy_id strictly from the allowed list and give a concise "
                "1-2 sentence rationale based on the metrics. Respond strictly with JSON: "
                '{"strategy_id": "...", "rationale": "..."}'
            ),
            user_payload={
                "allowed_strategies": list(STRATEGY_CATALOG.keys()) if has_ortools else ["hybrid_lns_csp"],
                "default_recommendation": chosen_id,
                "metrics": metrics,
                "preferences": spec.get("preferences") or {},
            },
            timeout=10,
        )
        if llm_choice and llm_choice.get("strategy_id") in STRATEGY_CATALOG:
            cand = llm_choice["strategy_id"]
            if has_ortools or cand == "hybrid_lns_csp":
                chosen_id = cand
                if llm_choice.get("rationale"):
                    rationale = str(llm_choice["rationale"]).strip()[:320]
                selection_mode = "gemini_guided"

    template = STRATEGY_CATALOG[chosen_id]
    engine = "hybrid_lns_csp" if chosen_id == "hybrid_lns_csp" else "ortools_cp_sat"

    return {
        "strategy": chosen_id,
        "label": template["label"],
        "engine": engine,
        "selection_mode": selection_mode,
        "complexity_score": metrics["complexity_score"],
        "complexity_tier": metrics["complexity_tier"],
        "rationale": rationale,
        "metrics": metrics,
        "weights": dict(template["weights"]),
        "solver_params": dict(template["solver_params"]),
    }


def _score_to_grade(score: float) -> str:
    if score >= 95:
        return "A+"
    if score >= 88:
        return "A"
    if score >= 80:
        return "B+"
    if score >= 72:
        return "B"
    if score >= 62:
        return "C"
    return "D"


def evaluate_timetable_solution(
    spec: dict,
    solver_result: dict,
    heuristic_strategy: dict = None,
    allow_llm: bool = False,
) -> dict:
    """
    Step [5] AI Timetable Evaluator:
    Scores teacher workload balance, subject distribution, free periods/gaps,
    and explicit preference satisfaction (morning/afternoon, consecutive periods, etc.).
    """
    if not solver_result or not solver_result.get("feasible"):
        return {
            "overall_score": 0,
            "grade": "N/A",
            "evaluator_mode": "deterministic",
            "scores": {
                "teacher_workload": 0,
                "subject_distribution": 0,
                "free_periods": 0,
                "preference_satisfaction": 0,
            },
            "rule_checks": [],
            "metrics": {},
            "recommendations": ["Resolve hard constraint conflicts first before evaluating schedule quality."],
        }

    assignments = solver_result.get("assignments") or []
    days = int(spec.get("days", 5))
    periods = int(spec.get("periodsPerDay", 7))
    morning_cutoff = int(solver_result.get("morning_cutoff") or max(1, (periods + 1) // 2))
    prefs = spec.get("preferences") or {}

    morning_subjs = {s.lower() for s in (prefs.get("morningSubjects") or [])}
    afternoon_subjs = {s.lower() for s in (prefs.get("afternoonSubjects") or [])}
    avoid_consec_teachers = bool(prefs.get("avoidConsecutiveTeachers"))
    max_consec = prefs.get("maxConsecutivePeriods")
    avoid_consec_subj = bool(prefs.get("avoidConsecutiveSameSubject"))

    # Group structures
    by_teacher_day = defaultdict(list)       # (teacher, day_idx) -> sorted periods
    by_teacher_total = defaultdict(int)      # teacher -> total periods
    by_class_day = defaultdict(dict)         # (class_id, day_idx) -> {period: subject}
    by_class_subj_day = defaultdict(lambda: defaultdict(int))  # (class_id, subj) -> {day_idx: count}
    seen_class_slot = set()
    seen_teacher_slot = set()
    class_clashes = 0
    teacher_clashes = 0

    for a in assignments:
        cid = a["class_id"]
        d_idx = int(a["day_idx"])
        p = int(a["period"])
        subj = a["subject"]
        teacher = a["teacher"]

        ck = (cid, d_idx, p)
        tk = (teacher, d_idx, p)
        if ck in seen_class_slot:
            class_clashes += 1
        seen_class_slot.add(ck)
        if tk in seen_teacher_slot:
            teacher_clashes += 1
        seen_teacher_slot.add(tk)

        by_teacher_day[(teacher, d_idx)].append(p)
        by_teacher_total[teacher] += 1
        by_class_day[(cid, d_idx)][p] = subj
        by_class_subj_day[(cid, subj)][d_idx] += 1

    # 1. Teacher Workload Score (0-100): cap compliance + balance across active teachers
    cap_violations = 0
    cap_by_teacher = {t["name"]: max(1, int(t.get("maxPerDay") or periods)) for t in (spec.get("teachers") or [])}
    for (teacher, _d), plist in by_teacher_day.items():
        if len(plist) > cap_by_teacher.get(teacher, periods):
            cap_violations += len(plist) - cap_by_teacher.get(teacher, periods)

    active_loads = [cnt for cnt in by_teacher_total.values() if cnt > 0]
    if len(active_loads) >= 2:
        mean_load = sum(active_loads) / len(active_loads)
        std_load = math.sqrt(sum((x - mean_load) ** 2 for x in active_loads) / len(active_loads))
        cv = std_load / mean_load if mean_load > 0 else 0.0
    else:
        mean_load = active_loads[0] if active_loads else 0.0
        std_load = 0.0
        cv = 0.0

    workload_score = max(0, min(100, round(100 - cv * 40 - cap_violations * 15)))

    # 2. Subject Distribution Score (0-100): daily spread without clustering
    spread_total = 0
    spread_penalties = 0
    clumped_subjects = 0
    for (cid, subj), day_counts in by_class_subj_day.items():
        total_for_subj = sum(day_counts.values())
        ideal_max = 1 if total_for_subj <= days else math.ceil(total_for_subj / days)
        spread_total += total_for_subj
        excess = sum(max(0, cnt - ideal_max) for cnt in day_counts.values())
        if excess > 0:
            spread_penalties += excess
            clumped_subjects += 1

    spread_ratio = 1.0 - (spread_penalties / spread_total) if spread_total else 1.0
    distribution_score = max(0, min(100, round(spread_ratio * 100)))

    # 3. Free Periods & Teacher Idle Gap Score (0-100)
    total_teacher_gaps = 0
    total_teacher_teaching_slots = 0
    max_consec_seen = 0
    consec_pairs = 0
    total_adj_opportunities = 0

    for (_teacher, _d), plist in by_teacher_day.items():
        sp = sorted(set(plist))
        total_teacher_teaching_slots += len(sp)
        if len(sp) >= 2:
            span = sp[-1] - sp[0] + 1
            total_teacher_gaps += max(0, span - len(sp))
            total_adj_opportunities += len(sp) - 1
            cur_run = 1
            for idx in range(1, len(sp)):
                if sp[idx] == sp[idx - 1] + 1:
                    consec_pairs += 1
                    cur_run += 1
                else:
                    cur_run = 1
                if cur_run > max_consec_seen:
                    max_consec_seen = cur_run
        elif sp:
            max_consec_seen = max(max_consec_seen, 1)

    gap_ratio = total_teacher_gaps / max(1, total_teacher_teaching_slots)
    free_periods_score = max(0, min(100, round(100 - min(60, gap_ratio * 90))))

    total_class_free = max(0, len(spec.get("classes") or []) * days * periods - len(assignments))

    # 4. Preference Satisfaction Score (0-100) + Rule-by-rule audit
    rule_checks = [
        {
            "rule": "Zero teacher clashes",
            "satisfied": 1 if teacher_clashes == 0 else 0,
            "total": 1,
            "percentage": 100 if teacher_clashes == 0 else 0,
            "passed": teacher_clashes == 0,
        },
        {
            "rule": "Zero class clashes",
            "satisfied": 1 if class_clashes == 0 else 0,
            "total": 1,
            "percentage": 100 if class_clashes == 0 else 0,
            "passed": class_clashes == 0,
        },
    ]
    pref_pcts = []

    if morning_subjs:
        m_items = [a for a in assignments if a["subject"].lower() in morning_subjs]
        if m_items:
            m_ok = sum(1 for a in m_items if int(a["period"]) <= morning_cutoff)
            pct = round((m_ok / len(m_items)) * 100)
            pref_pcts.append(pct)
            label = ", ".join(sorted(prefs.get("morningSubjects") or []))
            rule_checks.append({
                "rule": f"Morning preference: {label} (P1-P{morning_cutoff})",
                "satisfied": m_ok,
                "total": len(m_items),
                "percentage": pct,
                "passed": m_ok == len(m_items),
            })

    if afternoon_subjs:
        af_items = [a for a in assignments if a["subject"].lower() in afternoon_subjs]
        if af_items:
            af_ok = sum(1 for a in af_items if int(a["period"]) > morning_cutoff)
            pct = round((af_ok / len(af_items)) * 100)
            pref_pcts.append(pct)
            label = ", ".join(sorted(prefs.get("afternoonSubjects") or []))
            rule_checks.append({
                "rule": f"Afternoon preference: {label} (P{morning_cutoff + 1}-P{periods})",
                "satisfied": af_ok,
                "total": len(af_items),
                "percentage": pct,
                "passed": af_ok == len(af_items),
            })

    if avoid_consec_teachers:
        teacher_days_total = len(by_teacher_day)
        teacher_days_no_consec = 0
        for (_t, _d), plist in by_teacher_day.items():
            sp = sorted(set(plist))
            has_consec = any(sp[i] == sp[i - 1] + 1 for i in range(1, len(sp)))
            if not has_consec:
                teacher_days_no_consec += 1
        pct = round((teacher_days_no_consec / max(1, teacher_days_total)) * 100)
        pref_pcts.append(pct)
        rule_checks.append({
            "rule": "Avoid consecutive periods for teachers",
            "satisfied": teacher_days_no_consec,
            "total": teacher_days_total,
            "percentage": pct,
            "passed": teacher_days_no_consec == teacher_days_total,
        })

    if max_consec:
        mc_limit = max(1, int(max_consec))
        td_total = len(by_teacher_day)
        td_ok = 0
        for (_t, _d), plist in by_teacher_day.items():
            sp = sorted(set(plist))
            best = 1 if sp else 0
            cur = 1
            for i in range(1, len(sp)):
                cur = cur + 1 if sp[i] == sp[i - 1] + 1 else 1
                best = max(best, cur)
            if best <= mc_limit:
                td_ok += 1
        pct = round((td_ok / max(1, td_total)) * 100)
        pref_pcts.append(pct)
        rule_checks.append({
            "rule": f"Max {mc_limit} consecutive period(s) per teacher",
            "satisfied": td_ok,
            "total": td_total,
            "percentage": pct,
            "passed": td_ok == td_total,
        })

    if avoid_consec_subj:
        total_subj_adj = 0
        ok_subj_adj = 0
        for (_cid, _d), pmap in by_class_day.items():
            sp = sorted(pmap.keys())
            for i in range(1, len(sp)):
                if sp[i] == sp[i - 1] + 1:
                    total_subj_adj += 1
                    if pmap[sp[i]] != pmap[sp[i - 1]]:
                        ok_subj_adj += 1
        pct = round((ok_subj_adj / max(1, total_subj_adj)) * 100) if total_subj_adj else 100
        pref_pcts.append(pct)
        rule_checks.append({
            "rule": "Avoid consecutive same subject per class",
            "satisfied": ok_subj_adj,
            "total": total_subj_adj,
            "percentage": pct,
            "passed": ok_subj_adj == total_subj_adj,
        })

    if pref_pcts:
        preference_score = round(sum(pref_pcts) / len(pref_pcts))
    else:
        preference_score = round((distribution_score + free_periods_score) / 2)

    overall_score = round(
        workload_score * 0.22
        + distribution_score * 0.25
        + free_periods_score * 0.18
        + preference_score * 0.35
    )

    recommendations = []
    if clumped_subjects > 0:
        recommendations.append(
            f"{clumped_subjects} class-subject pair(s) repeat on the same day more than the ideal daily average; add teacher availability or relax fixed slots to spread them evenly."
        )
    if total_teacher_gaps > 2:
        recommendations.append(
            f"Detected {total_teacher_gaps} teacher idle gap period(s) between classes. Enabling gap minimization or reducing blocked slots can compact schedules."
        )
    if avoid_consec_teachers and consec_pairs > 0:
        recommendations.append(
            f"{consec_pairs} consecutive teacher slot pair(s) remained unavoidable under current teacher/period limits. Adding an extra period or teacher will remove them."
        )
    if not recommendations:
        recommendations.append("Schedule achieved strong balance across workload, distribution, gaps, and user preferences.")

    evaluator_mode = "deterministic"
    if allow_llm and _get_gemini_api_key():
        llm_review = _call_gemini_json(
            system_prompt=(
                "You are an AI Timetable Evaluator. Given exact computed metrics, "
                "provide 1-2 short actionable recommendations grounded ONLY in the numbers. "
                'Respond strictly with JSON: {"recommendations": ["...", "..."]}'
            ),
            user_payload={
                "overall_score": overall_score,
                "scores": {
                    "teacher_workload": workload_score,
                    "subject_distribution": distribution_score,
                    "free_periods": free_periods_score,
                    "preference_satisfaction": preference_score,
                },
                "rule_checks": rule_checks,
                "strategy": heuristic_strategy.get("strategy") if heuristic_strategy else None,
                "relaxed_constraints": solver_result.get("relaxed_constraints") or [],
            },
            timeout=10,
        )
        if llm_review and isinstance(llm_review.get("recommendations"), list):
            clean = [str(r).strip() for r in llm_review["recommendations"] if str(r).strip()][:3]
            if clean:
                recommendations = clean
                evaluator_mode = "gemini_enriched"

    return {
        "overall_score": overall_score,
        "grade": _score_to_grade(overall_score),
        "evaluator_mode": evaluator_mode,
        "scores": {
            "teacher_workload": workload_score,
            "subject_distribution": distribution_score,
            "free_periods": free_periods_score,
            "preference_satisfaction": preference_score,
        },
        "rule_checks": rule_checks,
        "metrics": {
            "mean_teacher_load": round(mean_load, 2),
            "teacher_load_std_dev": round(std_load, 2),
            "teacher_idle_gaps": total_teacher_gaps,
            "class_free_periods": total_class_free,
            "max_consecutive_teacher_periods": max_consec_seen,
            "consecutive_teacher_pairs": consec_pairs,
            "morning_cutoff_period": morning_cutoff,
        },
        "recommendations": recommendations,
    }
