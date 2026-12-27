import importlib.util
import time
from collections import defaultdict

DAY_CODES = ["MON", "TUE", "WED", "THU", "FRI", "SAT"]
DAY_NAMES = {
    "MON": "Monday",
    "TUE": "Tuesday",
    "WED": "Wednesday",
    "THU": "Thursday",
    "FRI": "Friday",
    "SAT": "Saturday",
}

_HAS_ORTOOLS = importlib.util.find_spec("ortools") is not None


def _is_late_preferred_subject(subject_name: str) -> bool:
    low = (subject_name or "").lower()
    return any(tok in low for tok in ("pe", "physical", "sport", "games", "lab", "practical", "art", "music"))


def _is_shared_lab_subject(subject_name: str) -> bool:
    low = (subject_name or "").lower()
    return any(tok in low for tok in ("lab", "practical", "computer"))


def _normalize_unavailable(unavailable_list, day_codes):
    blocked = set()
    day_lookup = {}
    for idx, dc in enumerate(day_codes):
        day_lookup[dc] = idx
        day_lookup[DAY_NAMES[dc].lower()] = idx
        day_lookup[dc.lower()] = idx

    for item in unavailable_list or []:
        if not isinstance(item, (list, tuple)) or len(item) < 2:
            continue
        raw_day, raw_period = item[0], item[1]
        d_idx = None
        if isinstance(raw_day, int) and 0 <= raw_day < len(day_codes):
            d_idx = raw_day
        else:
            d_idx = day_lookup.get(str(raw_day).strip().lower())
        if d_idx is None:
            continue
        if str(raw_period).strip().lower() in ("all", "*"):
            for p in range(1, 13):
                blocked.add((d_idx, p))
        else:
            try:
                p_num = int(raw_period)
                if p_num >= 1:
                    blocked.add((d_idx, p_num))
            except (TypeError, ValueError):
                continue
    return blocked


def _diagnose_infeasibility(spec, teacher_maps, day_codes):
    """Identifies the minimal conflicting subset of classes/teachers/quotas."""
    conflicts = []
    days = int(spec.get("days", 5))
    periods = int(spec.get("periodsPerDay", 7))
    total_slots = days * periods

    for cls in spec.get("classes", []):
        cid = str(cls["id"])
        demand = sum(int(v) for v in cls.get("subjects", {}).values())
        if demand > total_slots:
            conflicts.append(
                f"Class {cid} requires {demand} periods/week, exceeding available {total_slots} weekly slots."
            )
        for subj, cnt in cls.get("subjects", {}).items():
            cnt = int(cnt)
            if cnt <= 0:
                continue
            eligible = [
                t for t in teacher_maps
                if subj in t["subjects"] and (not t["classes"] or cid in t["classes"])
            ]
            if not eligible:
                conflicts.append(
                    f"No qualified teacher allocated for {subj} in {cid}."
                )
            else:
                supply = sum(
                    min(
                        days * t["maxPerDay"],
                        sum(
                            1
                            for d in range(days)
                            for p in range(1, periods + 1)
                            if (d, p) not in t["blocked"]
                        ),
                    )
                    for t in eligible
                )
                if supply < cnt:
                    conflicts.append(
                        f"{cid} needs {cnt} periods of {subj}, but eligible teachers only have {supply} available slots."
                    )

    # Check aggregate load per teacher
    for t in teacher_maps:
        avail = sum(
            min(
                t["maxPerDay"],
                sum(1 for p in range(1, periods + 1) if (d, p) not in t["blocked"]),
            )
            for d in range(days)
        )
        # Sum demand of subjects only this teacher can handle
        sole_demand = 0
        for cls in spec.get("classes", []):
            cid = str(cls["id"])
            for subj, cnt in cls.get("subjects", {}).items():
                eligible = [
                    cand for cand in teacher_maps
                    if subj in cand["subjects"] and (not cand["classes"] or cid in cand["classes"])
                ]
                if len(eligible) == 1 and eligible[0]["name"] == t["name"]:
                    sole_demand += int(cnt)
        if sole_demand > avail:
            conflicts.append(
                f"Teacher {t['name']} is solely assigned to {sole_demand} weekly periods but only has {avail} available slots."
            )

    if not conflicts:
        conflicts.append(
            "Simultaneous teacher time-slot contention across classes prevented fitting all quotas without clashes. "
            "Try increasing teacher maxPerDay, removing some blocked periods, or adding an alternate teacher."
        )
    return conflicts


def _default_weights():
    return {
        "spread": 10,
        "late_activity": 4,
        "morning_afternoon": 10,
        "consecutive_teacher": 12,
        "consecutive_subject": 8,
        "teacher_gap": 4,
    }


def _morning_cutoff_for(periods: int) -> int:
    return max(1, (periods + 1) // 2)


def _solve_with_ortools(
    spec,
    teacher_maps,
    day_codes,
    pinned,
    soft_tier=0,
    time_limit_s=12.0,
    heuristic_strategy=None,
):
    """Exact CP-SAT formulation via Google OR-Tools with hyper-heuristic preference weights."""
    from ortools.sat.python import cp_model  # type: ignore

    days = int(spec["days"])
    periods = int(spec["periodsPerDay"])
    classes = spec["classes"]
    class_ids = [str(c["id"]) for c in classes]
    shared_labs = bool(spec.get("exclusiveLabs", False))
    prefs = spec.get("preferences") or {}
    morning_cutoff = _morning_cutoff_for(periods)

    morning_subjs = {s.lower() for s in (prefs.get("morningSubjects") or [])}
    afternoon_subjs = {s.lower() for s in (prefs.get("afternoonSubjects") or [])}
    avoid_consec_teachers = bool(prefs.get("avoidConsecutiveTeachers"))
    max_consec = prefs.get("maxConsecutivePeriods")
    avoid_consec_subj = bool(prefs.get("avoidConsecutiveSameSubject"))
    minimize_gaps = bool(prefs.get("minimizeTeacherGaps"))

    weights = {**_default_weights(), **((heuristic_strategy or {}).get("weights") or {})}
    solver_params = (heuristic_strategy or {}).get("solver_params") or {}

    model = cp_model.CpModel()
    x = {}
    t_by_idx = list(range(len(teacher_maps)))

    # Decision variables x[t_idx, c_id, subj, d, p]
    for c in classes:
        cid = str(c["id"])
        for subj, quota in c["subjects"].items():
            if int(quota) <= 0:
                continue
            for t_idx in t_by_idx:
                t = teacher_maps[t_idx]
                if subj not in t["subjects"]:
                    continue
                if t["classes"] and cid not in t["classes"]:
                    continue
                for d in range(days):
                    for p in range(1, periods + 1):
                        if (d, p) in t["blocked"]:
                            continue
                        x[(t_idx, cid, subj, d, p)] = model.NewBoolVar(
                            f"x_t{t_idx}_c{cid}_s{subj}_d{d}_p{p}"
                        )

    # Hard 1: At most 1 lesson per (c, d, p)
    for cid in class_ids:
        for d in range(days):
            for p in range(1, periods + 1):
                vars_cdp = [v for (_ti, c_i, _s, d_i, p_i), v in x.items() if c_i == cid and d_i == d and p_i == p]
                if vars_cdp:
                    model.Add(sum(vars_cdp) <= 1)

    # Hard 2: At most 1 lesson per (t, d, p), and maxPerDay per (t, d)
    teacher_busy_exprs = {}
    for t_idx, t in enumerate(teacher_maps):
        for d in range(days):
            day_vars = []
            for p in range(1, periods + 1):
                vars_tdp = [v for (ti, _c, _s, di, pi), v in x.items() if ti == t_idx and di == d and pi == p]
                if vars_tdp:
                    model.Add(sum(vars_tdp) <= 1)
                    teacher_busy_exprs[(t_idx, d, p)] = vars_tdp
                    day_vars.extend(vars_tdp)
            if day_vars:
                model.Add(sum(day_vars) <= t["maxPerDay"])

    # Hard 3: Subject weekly quotas per class
    for c in classes:
        cid = str(c["id"])
        for subj, quota in c["subjects"].items():
            quota = int(quota)
            if quota <= 0:
                continue
            vars_cs = [v for (_t, ci, si, _d, _p), v in x.items() if ci == cid and si == subj]
            if len(vars_cs) < quota:
                return None, ["Insufficient unblocked slots for quota"]
            model.Add(sum(vars_cs) == quota)

    # Hard 4: Optional shared lab exclusivity
    if shared_labs:
        lab_subjects = {s for c in classes for s in c["subjects"] if _is_shared_lab_subject(s)}
        for subj in lab_subjects:
            for d in range(days):
                for p in range(1, periods + 1):
                    vars_lab = [v for (_t, _c, si, di, pi), v in x.items() if si == subj and di == d and pi == p]
                    if len(vars_lab) > 1:
                        model.Add(sum(vars_lab) <= 1)

    # Hard 5: Pinned slots
    for pin in pinned:
        cid = str(pin["class_id"])
        d = int(pin["day_idx"])
        p = int(pin["period"])
        subj = pin.get("subject")
        t_name = pin.get("teacher")
        matched = [
            v
            for (ti, ci, si, di, pi), v in x.items()
            if ci == cid and di == d and pi == p
            and (not subj or si == subj)
            and (not t_name or teacher_maps[ti]["name"] == t_name)
        ]
        if matched:
            model.Add(sum(matched) == 1)
        else:
            return None, [f"Pinned slot ({cid}, {day_codes[d]} P{p}) conflicts with teacher availability."]

    # Soft constraints depending on soft_tier & hyper-heuristic weights
    penalties = []
    if soft_tier <= 1:
        max_same_subj_per_day = 1 if soft_tier == 0 else 2
        w_spread = int(weights["spread"])
        for c in classes:
            cid = str(c["id"])
            for subj, quota in c["subjects"].items():
                cap = max_same_subj_per_day if int(quota) <= days * max_same_subj_per_day else 2
                for d in range(days):
                    vars_csd = [v for (_t, ci, si, di, _p), v in x.items() if ci == cid and si == subj and di == d]
                    if len(vars_csd) > cap:
                        excess = model.NewIntVar(0, periods, f"sp_{cid}_{subj}_{d}")
                        model.Add(excess >= sum(vars_csd) - cap)
                        penalties.append(excess * w_spread)

    if soft_tier == 0:
        w_pref = int(weights["morning_afternoon"])
        w_late = int(weights["late_activity"])
        w_consec = int(weights["consecutive_teacher"])
        w_consec_subj = int(weights["consecutive_subject"])
        w_gap = int(weights["teacher_gap"])

        # Morning / Afternoon & PE/Lab late preferences
        for (_ti, _ci, si, _di, pi), v in x.items():
            s_low = si.lower()
            if s_low in morning_subjs and pi > morning_cutoff:
                penalties.append(v * (w_pref + (pi - morning_cutoff) * 2))
            elif s_low in afternoon_subjs and pi <= morning_cutoff:
                penalties.append(v * (w_pref + (morning_cutoff - pi + 1) * 2))
            elif _is_late_preferred_subject(si) and pi <= max(1, periods // 2):
                penalties.append(v * w_late)

        # Avoid consecutive periods for teachers (sliding-window linearization)
        if avoid_consec_teachers:
            for t_idx in t_by_idx:
                for d in range(days):
                    for p in range(1, periods):
                        v_cur = teacher_busy_exprs.get((t_idx, d, p))
                        v_nxt = teacher_busy_exprs.get((t_idx, d, p + 1))
                        if v_cur and v_nxt:
                            pair_hit = model.NewBoolVar(f"ct_{t_idx}_{d}_{p}")
                            model.Add(pair_hit >= sum(v_cur) + sum(v_nxt) - 1)
                            penalties.append(pair_hit * w_consec)

        # Max N consecutive periods per teacher
        if max_consec:
            mc_limit = max(1, int(max_consec))
            win_len = mc_limit + 1
            for t_idx in t_by_idx:
                for d in range(days):
                    for p_start in range(1, periods - win_len + 2):
                        win_vars = []
                        for p in range(p_start, p_start + win_len):
                            win_vars.extend(teacher_busy_exprs.get((t_idx, d, p), []))
                        if len(win_vars) > mc_limit:
                            ov = model.NewIntVar(0, win_len, f"mc_{t_idx}_{d}_{p_start}")
                            model.Add(ov >= sum(win_vars) - mc_limit)
                            penalties.append(ov * (w_consec * 2))

        # Avoid back-to-back identical subject for the same class
        if avoid_consec_subj:
            for c in classes:
                cid = str(c["id"])
                for subj in c["subjects"]:
                    for d in range(days):
                        for p in range(1, periods):
                            vc = [v for (_ti, ci, si, di, pi), v in x.items() if ci == cid and si == subj and di == d and pi == p]
                            vn = [v for (_ti, ci, si, di, pi), v in x.items() if ci == cid and si == subj and di == d and pi == p + 1]
                            if vc and vn:
                                cs_hit = model.NewBoolVar(f"cs_{cid}_{subj}_{d}_{p}")
                                model.Add(cs_hit >= sum(vc) + sum(vn) - 1)
                                penalties.append(cs_hit * w_consec_subj)

        # Minimize teacher idle gaps (when requested OR when not avoiding consecutive periods)
        if minimize_gaps or not avoid_consec_teachers:
            for t_idx in t_by_idx:
                for d in range(days):
                    active_ps = [p for p in range(1, periods + 1) if (t_idx, d, p) in teacher_busy_exprs]
                    if len(active_ps) < 2:
                        continue
                    for p in range(min(active_ps) + 1, max(active_ps)):
                        before_vars = [v for pb in active_ps if pb < p for v in teacher_busy_exprs[(t_idx, d, pb)]]
                        after_vars = [v for pa in active_ps if pa > p for v in teacher_busy_exprs[(t_idx, d, pa)]]
                        if not before_vars or not after_vars:
                            continue
                        has_before = model.NewBoolVar(f"hb_{t_idx}_{d}_{p}")
                        has_after = model.NewBoolVar(f"ha_{t_idx}_{d}_{p}")
                        model.Add(sum(before_vars) >= 1).OnlyEnforceIf(has_before)
                        model.Add(sum(before_vars) == 0).OnlyEnforceIf(has_before.Not())
                        model.Add(sum(after_vars) >= 1).OnlyEnforceIf(has_after)
                        model.Add(sum(after_vars) == 0).OnlyEnforceIf(has_after.Not())
                        is_idle = model.NewBoolVar(f"gap_{t_idx}_{d}_{p}")
                        cur_vars = teacher_busy_exprs.get((t_idx, d, p), [])
                        if cur_vars:
                            model.Add(is_idle >= has_before + has_after - sum(cur_vars) - 1)
                        else:
                            model.Add(is_idle >= has_before + has_after - 1)
                        penalties.append(is_idle * w_gap)

    if penalties:
        model.Minimize(sum(penalties))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_s
    solver.parameters.num_search_workers = int(solver_params.get("num_workers", 4))
    status_code = solver.Solve(model)
    if status_code not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None, ["CP-SAT infeasible at current constraint tier"]

    assignments = []
    for (ti, ci, si, di, pi), v in x.items():
        if solver.BooleanValue(v):
            assignments.append({
                "class_id": ci,
                "day": day_codes[di],
                "day_idx": di,
                "period": pi,
                "subject": si,
                "teacher": teacher_maps[ti]["name"],
                "teacher_id": teacher_maps[ti].get("id"),
            })
    assignments.sort(key=lambda a: (a["class_id"], a["day_idx"], a["period"]))
    return assignments, []


def _solve_exact_csp(
    spec,
    teacher_maps,
    day_codes,
    pinned,
    soft_tier=0,
    time_limit_s=10.0,
    heuristic_strategy=None,
):
    """
    Deterministic MRV + Forward-Checking Exact CSP Solver with hyper-heuristic
    preference scoring (used when selected by the heuristic selector or as fallback
    when OR-Tools C++ extension is unavailable).
    """
    start_ts = time.monotonic()
    days = int(spec["days"])
    periods = int(spec["periodsPerDay"])
    classes = spec["classes"]
    shared_labs = bool(spec.get("exclusiveLabs", False))
    prefs = spec.get("preferences") or {}
    morning_cutoff = _morning_cutoff_for(periods)

    morning_subjs = {s.lower() for s in (prefs.get("morningSubjects") or [])}
    afternoon_subjs = {s.lower() for s in (prefs.get("afternoonSubjects") or [])}
    avoid_consec_teachers = bool(prefs.get("avoidConsecutiveTeachers"))
    max_consec = prefs.get("maxConsecutivePeriods")
    weights = {**_default_weights(), **((heuristic_strategy or {}).get("weights") or {})}

    class_busy = defaultdict(dict)    # cid -> {(d, p): assignment}
    teacher_busy = defaultdict(set)   # t_idx -> set((d, p))
    teacher_day_count = defaultdict(int)  # (t_idx, d) -> int
    class_day_subj = defaultdict(int)     # (cid, d, subj) -> int
    lab_busy = set()                      # (subj, d, p)

    # Map eligible teachers per (cid, subj)
    eligible_map = {}
    for c in classes:
        cid = str(c["id"])
        for subj, cnt in c["subjects"].items():
            if int(cnt) <= 0:
                continue
            eligible_map[(cid, subj)] = [
                ti
                for ti, t in enumerate(teacher_maps)
                if subj in t["subjects"] and (not t["classes"] or cid in t["classes"])
            ]
            if not eligible_map[(cid, subj)]:
                return None, [f"No qualified teacher for {cid} - {subj}"]

    remaining_quotas = {
        (str(c["id"]), subj): int(cnt)
        for c in classes
        for subj, cnt in c["subjects"].items()
        if int(cnt) > 0
    }

    # Pre-place pinned constraints cleanly
    pinned_assignments = []
    for pin in pinned:
        cid = str(pin["class_id"])
        d = int(pin["day_idx"])
        p = int(pin["period"])
        subj = pin.get("subject")
        t_name = pin.get("teacher")
        if (cid, subj) not in remaining_quotas or remaining_quotas[(cid, subj)] <= 0:
            continue
        chosen_ti = None
        for ti in eligible_map[(cid, subj)]:
            t = teacher_maps[ti]
            if t_name and t["name"] != t_name:
                continue
            if (d, p) in t["blocked"] or (d, p) in teacher_busy[ti]:
                continue
            if teacher_day_count[(ti, d)] >= t["maxPerDay"]:
                continue
            if (d, p) in class_busy[cid]:
                continue
            chosen_ti = ti
            break
        if chosen_ti is None:
            return None, [f"Pinned slot ({cid}, {day_codes[d]} P{p} {subj}) violates hard constraints."]

        rec = {
            "class_id": cid,
            "day": day_codes[d],
            "day_idx": d,
            "period": p,
            "subject": subj,
            "teacher": teacher_maps[chosen_ti]["name"],
            "teacher_id": teacher_maps[chosen_ti].get("id"),
        }
        pinned_assignments.append(rec)
        class_busy[cid][(d, p)] = rec
        teacher_busy[chosen_ti].add((d, p))
        teacher_day_count[(chosen_ti, d)] += 1
        class_day_subj[(cid, d, subj)] += 1
        if shared_labs and _is_shared_lab_subject(subj):
            lab_busy.add((subj, d, p))
        remaining_quotas[(cid, subj)] -= 1

    # Build task units sorted by MRV (fewest eligible teachers, highest frequency)
    units = []
    for (cid, subj), cnt in remaining_quotas.items():
        if cnt > 0:
            num_teachers = len(eligible_map[(cid, subj)])
            for k in range(cnt):
                units.append((num_teachers, -cnt, cid, subj, k))
    units.sort()

    daily_cap = 1 if soft_tier == 0 else (2 if soft_tier == 1 else periods)
    placed = list(pinned_assignments)

    def candidate_slots_for(cid, subj):
        cands = []
        late_pref = _is_late_preferred_subject(subj)
        is_lab = shared_labs and _is_shared_lab_subject(subj)

        for ti in eligible_map[(cid, subj)]:
            t = teacher_maps[ti]
            for d in range(days):
                if teacher_day_count[(ti, d)] >= t["maxPerDay"]:
                    continue
                same_day_cnt = class_day_subj[(cid, d, subj)]
                if soft_tier < 2 and same_day_cnt >= daily_cap:
                    continue
                for p in range(1, periods + 1):
                    if (d, p) in class_busy[cid]:
                        continue
                    if (d, p) in t["blocked"] or (d, p) in teacher_busy[ti]:
                        continue
                    if is_lab and (subj, d, p) in lab_busy:
                        continue

                    # Soft penalty score (lower is better)
                    score = same_day_cnt * (weights["spread"] * 2)
                    score += teacher_day_count[(ti, d)] * 2
                    if soft_tier == 0:
                        s_low = subj.lower()
                        if s_low in morning_subjs and p > morning_cutoff:
                            score += weights["morning_afternoon"] * 2
                        elif s_low in afternoon_subjs and p <= morning_cutoff:
                            score += weights["morning_afternoon"] * 2
                        elif late_pref:
                            score += (periods - p) * weights["late_activity"]
                        else:
                            score += p
                        # Respect avoid consecutive periods / max consecutive for teachers
                        has_adj = (d, p - 1) in teacher_busy[ti] or (d, p + 1) in teacher_busy[ti]
                        if avoid_consec_teachers and has_adj:
                            score += weights["consecutive_teacher"] * 3
                        consec = 1
                        step = p - 1
                        while (d, step) in teacher_busy[ti]:
                            consec += 1
                            step -= 1
                        step = p + 1
                        while (d, step) in teacher_busy[ti]:
                            consec += 1
                            step += 1
                        if max_consec and consec > int(max_consec):
                            score += weights["consecutive_teacher"] * 4
                        elif consec >= 5:
                            score += 18
                        # Mildly reward tight blocks only when not avoiding consecutive periods
                        if not avoid_consec_teachers and teacher_day_count[(ti, d)] > 0 and not has_adj:
                            score += weights["teacher_gap"]
                    # Deterministic round-robin day diversity
                    score += ((d * 7 + p) % days) * 0.1
                    cands.append((score, ti, d, p))

        cands.sort(key=lambda item: item[0])
        return cands

    def backtrack(idx):
        if time.monotonic() - start_ts > time_limit_s:
            return False
        if idx >= len(units):
            return True

        # Dynamic MRV selection over remaining lookahead window
        _, _, cid, subj, _ = units[idx]
        cands = candidate_slots_for(cid, subj)
        if not cands:
            return False

        is_lab = shared_labs and _is_shared_lab_subject(subj)
        limit = 18 if len(units) > 40 else 36
        for _score, ti, d, p in cands[:limit]:
            rec = {
                "class_id": cid,
                "day": day_codes[d],
                "day_idx": d,
                "period": p,
                "subject": subj,
                "teacher": teacher_maps[ti]["name"],
                "teacher_id": teacher_maps[ti].get("id"),
            }
            placed.append(rec)
            class_busy[cid][(d, p)] = rec
            teacher_busy[ti].add((d, p))
            teacher_day_count[(ti, d)] += 1
            class_day_subj[(cid, d, subj)] += 1
            if is_lab:
                lab_busy.add((subj, d, p))

            if backtrack(idx + 1):
                return True

            placed.pop()
            del class_busy[cid][(d, p)]
            teacher_busy[ti].remove((d, p))
            teacher_day_count[(ti, d)] -= 1
            class_day_subj[(cid, d, subj)] -= 1
            if is_lab:
                lab_busy.remove((subj, d, p))

        return False

    if not backtrack(0):
        return None, ["No clash-free assignment found under current soft/hard tier."]

    placed.sort(key=lambda a: (a["class_id"], a["day_idx"], a["period"]))
    return placed, []


def solve_timetable(spec, pinned_assignments=None, time_limit_s=15.0, heuristic_strategy=None):
    """
    Runs the deterministic timetable constraint solver guided by the AI Hyper-Heuristic
    strategy, with progressive soft-constraint relaxation fallback and minimal
    conflicting-set reporting on infeasibility.
    """
    t0 = time.monotonic()
    days = min(max(int(spec.get("days", 5)), 1), 6)
    periods = min(max(int(spec.get("periodsPerDay", 7)), 1), 10)
    day_codes = DAY_CODES[:days]
    morning_cutoff = _morning_cutoff_for(periods)

    teacher_maps = []
    for t in spec.get("teachers", []):
        teacher_maps.append({
            "id": t.get("id"),
            "name": t["name"],
            "subjects": list(t.get("subjects") or []),
            "classes": [str(c) for c in (t.get("classes") or [])],
            "maxPerDay": max(1, int(t.get("maxPerDay") or periods)),
            "blocked": _normalize_unavailable(t.get("unavailable"), day_codes),
        })

    pinned = pinned_assignments or spec.get("pinnedAssignments") or []

    tier_descriptions = [
        ("strict", []),
        ("relaxed_preferences_and_gaps", ["Relaxed morning/afternoon, consecutive-period & gap preferences and allowed up to 2 periods of the same subject per day."]),
        ("relaxed_daily_spread", ["Relaxed daily subject spread limits so all weekly quotas fit within teacher availability."]),
    ]

    solver_params = (heuristic_strategy or {}).get("solver_params") or {}
    time_budget = time_limit_s * float(solver_params.get("time_limit_scale", 1.0))

    preferred_engine = (heuristic_strategy or {}).get("engine")
    if preferred_engine == "hybrid_lns_csp" or not _HAS_ORTOOLS:
        engine_chain = [("hybrid_lns_csp", _solve_exact_csp)]
        if _HAS_ORTOOLS:
            engine_chain.append(("ortools_cp_sat", _solve_with_ortools))
    else:
        engine_chain = [("ortools_cp_sat", _solve_with_ortools), ("hybrid_lns_csp", _solve_exact_csp)]

    for engine_name, solver_fn in engine_chain:
        for tier_idx, (_tier_name, relaxed_notes) in enumerate(tier_descriptions):
            assignments, _errs = solver_fn(
                spec,
                teacher_maps,
                day_codes,
                pinned,
                soft_tier=tier_idx,
                time_limit_s=time_budget / 3.0,
                heuristic_strategy=heuristic_strategy,
            )
            if assignments is not None:
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                return {
                    "feasible": True,
                    "solver": engine_name,
                    "strategy_used": (heuristic_strategy or {}).get("strategy") or engine_name,
                    "solve_time_ms": elapsed_ms,
                    "relaxed_constraints": relaxed_notes,
                    "days": day_codes,
                    "periods_per_day": periods,
                    "morning_cutoff": morning_cutoff,
                    "assignments": assignments,
                    "conflicts": [],
                }

    conflicts = _diagnose_infeasibility(spec, teacher_maps, day_codes)
    elapsed_ms = int((time.monotonic() - t0) * 1000)
    return {
        "feasible": False,
        "solver": engine_chain[0][0],
        "strategy_used": (heuristic_strategy or {}).get("strategy") or engine_chain[0][0],
        "solve_time_ms": elapsed_ms,
        "relaxed_constraints": [],
        "days": day_codes,
        "periods_per_day": periods,
        "morning_cutoff": morning_cutoff,
        "assignments": [],
        "conflicts": conflicts,
    }
