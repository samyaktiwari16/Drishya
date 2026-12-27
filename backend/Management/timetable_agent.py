import json
import os
import re
import urllib.error
import urllib.request
from collections import defaultdict

from Drishya.cache_utils import cache_get_or_set
from Management.models import ClassSection, Subject, TeacherClassSubject
from Teacher.models import TeacherProfile
from .timetable_solver import DAY_CODES, DAY_NAMES, _normalize_unavailable

DAY_ALIAS_MAP = {
    "mon": "Monday",
    "monday": "Monday",
    "tue": "Tuesday",
    "tues": "Tuesday",
    "tuesday": "Tuesday",
    "wed": "Wednesday",
    "wednesday": "Wednesday",
    "thu": "Thursday",
    "thur": "Thursday",
    "thurs": "Thursday",
    "thursday": "Thursday",
    "fri": "Friday",
    "friday": "Friday",
    "sat": "Saturday",
    "saturday": "Saturday",
}


def build_school_roster():
    """
    Loads authoritative Classes, Subjects, Teachers, and TeacherClassSubject
    allocations from the database so the parser never invents entities.
    """
    classes = list(ClassSection.objects.filter(is_active=True).order_by("standard", "section"))
    subjects = list(Subject.objects.all().order_by("name"))
    teachers = list(
        TeacherProfile.objects.filter(is_active=True)
        .select_related("user")
        .prefetch_related("assigned_subjects")
        .order_by("user__first_name", "user__username")
    )
    allocations = list(
        TeacherClassSubject.objects.select_related("teacher__user", "class_section", "subject").all()
    )

    class_list = [
        {"id": str(c), "db_id": c.id, "standard": c.standard, "section": c.section}
        for c in classes
    ]
    subject_list = [
        {"id": s.id, "name": s.name, "code": s.code}
        for s in subjects
    ]

    alloc_classes_by_teacher = defaultdict(set)
    alloc_subjects_by_teacher = defaultdict(set)
    alloc_by_class_subject = defaultdict(list)

    for al in allocations:
        c_label = str(al.class_section)
        s_name = al.subject.name
        alloc_classes_by_teacher[al.teacher_id].add(c_label)
        alloc_subjects_by_teacher[al.teacher_id].add(s_name)
        alloc_by_class_subject[(c_label, s_name)].append(al.teacher_id)

    teacher_list = []
    for t in teachers:
        full_name = (t.user.get_full_name() or t.user.username).strip()
        assigned_subs = {s.name for s in t.assigned_subjects.all()}
        subs = sorted(assigned_subs | alloc_subjects_by_teacher.get(t.id, set()))
        cls_names = sorted(alloc_classes_by_teacher.get(t.id, set()))
        teacher_list.append({
            "id": t.id,
            "username": t.user.username,
            "name": full_name,
            "employee_id": t.employee_id,
            "subjects": subs,
            "classes": cls_names,
        })

    return {
        "classes": class_list,
        "subjects": subject_list,
        "teachers": teacher_list,
        "allocations_count": len(allocations),
    }


def _norm(val: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (val or "").lower())


def _match_class_label(raw_label: str, roster_classes: list[dict]):
    q = (raw_label or "").strip()
    if not q:
        return None
    nq = _norm(q)
    for c in roster_classes:
        if _norm(c["id"]) == nq:
            return c["id"]
        short_num = re.sub(r"(st|nd|rd|th)?\s*grade", "", c["standard"], flags=re.I).strip()
        short_label = f"{short_num}-{c['section']}"
        if _norm(short_label) == nq or _norm(f"{short_num}{c['section']}") == nq:
            return c["id"]
    for c in roster_classes:
        if nq in _norm(c["id"]):
            return c["id"]
    return None


def _match_subject_name(raw_subj: str, roster_subjects: list[dict]):
    nq = _norm(raw_subj)
    if not nq:
        return None
    aliases = {
        "math": "mathematics",
        "maths": "mathematics",
        "phys": "physics",
        "chem": "chemistry",
        "bio": "biology",
        "eng": "english",
        "cs": "computer science",
        "pe": "physical education",
    }
    expanded = _norm(aliases.get(nq, raw_subj))
    for s in roster_subjects:
        if _norm(s["name"]) in (nq, expanded) or _norm(s["code"]) == nq:
            return s["name"]
    for s in roster_subjects:
        sn = _norm(s["name"])
        if nq in sn or expanded in sn or sn.startswith(nq):
            return s["name"]
    return None


def _match_teacher(raw_name: str, roster_teachers: list[dict]):
    cleaned = re.sub(r"^(mr|mrs|ms|dr|prof)\.?\s+", "", (raw_name or "").strip(), flags=re.I)
    nq = _norm(cleaned)
    if not nq:
        return None
    for t in roster_teachers:
        if _norm(t["name"]) == nq or _norm(t["username"]) == nq:
            return t
    for t in roster_teachers:
        tokens = [re.sub(r"[^a-z0-9]", "", tok.lower()) for tok in t["name"].split()]
        if nq in tokens or nq in _norm(t["name"]):
            return t
    return None


def _call_llm_parser_if_configured(prompt_text: str, roster: dict):
    """
    Uses Gemini structured tool calling when GEMINI_API_KEY is configured.
    Returns None cleanly if unconfigured or unreachable.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    system_prompt = (
        "You are a Gemini Requirement Interpreter for an academic timetable generator. "
        "Convert the user's natural language scheduling instructions into the strict JSON "
        "contract using ONLY the provided database roster of classes, subjects, and teachers. "
        "Extract soft preferences such as morningSubjects, afternoonSubjects, "
        "avoidConsecutiveTeachers, maxConsecutivePeriods, avoidConsecutiveSameSubject, "
        "and minimizeTeacherGaps. Never invent teachers or classes not present in the roster."
    )
    user_payload = json.dumps({"prompt": prompt_text, "school_roster": roster})
    tool_schema = {
        "type": "function",
        "function": {
            "name": "build_timetable_spec",
            "description": "Structured school timetable specification with soft preferences",
            "parameters": {
                "type": "object",
                "properties": {
                    "days": {"type": "integer", "minimum": 1, "maximum": 6},
                    "periodsPerDay": {"type": "integer", "minimum": 1, "maximum": 10},
                    "exclusiveLabs": {"type": "boolean"},
                    "classes": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "id": {"type": "string"},
                                "subjects": {"type": "object"},
                            },
                            "required": ["id", "subjects"],
                        },
                    },
                    "teachers": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "subjects": {"type": "array", "items": {"type": "string"}},
                                "classes": {"type": "array", "items": {"type": "string"}},
                                "maxPerDay": {"type": "integer"},
                                "unavailable": {"type": "array"},
                            },
                            "required": ["name", "subjects"],
                        },
                    },
                    "preferences": {
                        "type": "object",
                        "properties": {
                            "morningSubjects": {"type": "array", "items": {"type": "string"}},
                            "afternoonSubjects": {"type": "array", "items": {"type": "string"}},
                            "avoidConsecutiveTeachers": {"type": "boolean"},
                            "maxConsecutivePeriods": {"type": "integer", "minimum": 1, "maximum": 6},
                            "avoidConsecutiveSameSubject": {"type": "boolean"},
                            "minimizeTeacherGaps": {"type": "boolean"},
                        },
                    },
                    "unknownMentions": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["days", "periodsPerDay", "classes", "teachers"],
            },
        },
    }

    body = {
        "model": os.environ.get("GEMINI_TIMETABLE_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_payload},
        ],
        "tools": [tool_schema],
        "tool_choice": {"type": "function", "function": {"name": "build_timetable_spec"}},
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
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        args = data["choices"][0]["message"]["tool_calls"][0]["function"]["arguments"]
        return json.loads(args)
    except (urllib.error.URLError, KeyError, IndexError, ValueError, TimeoutError):
        return None


def _extract_preferences_from_text(prompt_text: str, roster: dict) -> dict:
    """Deterministic interpreter for scheduling preferences & soft constraints."""
    text = (prompt_text or "").strip()
    low = text.lower()
    clauses = [seg.strip() for seg in re.split(r"[;\n.,]+|\band\b", text, flags=re.I) if seg.strip()]

    morning_subjects = []
    afternoon_subjects = []

    for clause in clauses:
        clow = clause.lower()
        wants_morning = any(k in clow for k in ("morning", "first half", "early", "start of day", "before lunch"))
        wants_afternoon = any(k in clow for k in ("afternoon", "second half", "late", "end of day", "after lunch"))
        if not wants_morning and not wants_afternoon:
            continue
        for subj in roster.get("subjects", []):
            sname = subj["name"]
            terms = [sname, subj["code"]]
            sl = sname.lower()
            if "math" in sl:
                terms.extend(["math", "maths"])
            if "phys" in sl:
                terms.append("physics")
            if "chem" in sl:
                terms.append("chem")
            if "eng" in sl:
                terms.append("english")
            if "physical" in sl or sl == "pe":
                terms.extend(["pe", "sports"])
            if any(re.search(rf"\b{re.escape(term)}\b", clause, flags=re.I) for term in terms if term):
                if wants_morning and sname not in morning_subjects:
                    morning_subjects.append(sname)
                elif wants_afternoon and sname not in afternoon_subjects:
                    afternoon_subjects.append(sname)

    avoid_consec_teachers = bool(
        re.search(
            r"(?:avoid|no|prevent|without)\s+(?:back[- ]to[- ]back|consecutive)\s+(?:periods?|classes?|slots?)\s+(?:for\s+)?teachers?",
            low,
        )
        or re.search(r"teachers?\s+(?:should\s+)?(?:avoid|not\s+have)\s+(?:back[- ]to[- ]back|consecutive)", low)
    )

    max_consec = None
    mc_m = re.search(r"(?:max(?:imum)?|at\s+most|no\s+more\s+than)\s*(\d+)\s*consecutive", low)
    if mc_m:
        max_consec = min(max(int(mc_m.group(1)), 1), 6)

    avoid_consec_same_subject = bool(
        re.search(r"(?:avoid|no|prevent)\s+(?:back[- ]to[- ]back|consecutive)\s+(?:same\s+)?subjects?", low)
        or "no double periods" in low
    )

    minimize_gaps = bool(
        re.search(r"(?:avoid|minimize|reduce|no)\s+(?:free\s+|idle\s+)?gaps?", low)
    )

    return {
        "morningSubjects": morning_subjects,
        "afternoonSubjects": afternoon_subjects,
        "avoidConsecutiveTeachers": avoid_consec_teachers,
        "maxConsecutivePeriods": max_consec,
        "avoidConsecutiveSameSubject": avoid_consec_same_subject,
        "minimizeTeacherGaps": minimize_gaps,
    }


def _rule_based_parse(prompt_text: str, roster: dict) -> dict:
    """
    Deterministic NLP parser backed by the real school database roster (RAG).
    """
    text = (prompt_text or "").strip()
    low = text.lower()

    # Days & Periods extraction
    days = 5
    days_m = re.search(r"(\d+)\s*days?", low)
    if days_m:
        days = min(max(int(days_m.group(1)), 1), 6)
    elif "mon-sat" in low or "monday to saturday" in low or "saturday" in low and "no saturday" not in low:
        days = 6

    periods_per_day = 7
    per_m = re.search(r"(\d+)\s*periods?(?:\s*/\s*day|\s+per\s+day)?", low)
    if per_m:
        periods_per_day = min(max(int(per_m.group(1)), 1), 10)

    exclusive_labs = "shared lab" in low or "exclusive lab" in low or "no double-book" in low

    # Parse per-class subject quotas if mentioned explicitly, or match mentioned classes
    mentioned_classes = []
    class_subjects = {}

    for cls in roster["classes"]:
        cid = cls["id"]
        short_num = re.sub(r"(st|nd|rd|th)?\s*grade", "", cls["standard"], flags=re.I).strip()
        patterns = [re.escape(cid), re.escape(f"{short_num}-{cls['section']}"), re.escape(f"{short_num} {cls['section']}")]
        if any(re.search(rf"(?<!\w){p}(?!\w)", text, flags=re.I) for p in patterns):
            mentioned_classes.append(cid)

    if not mentioned_classes:
        mentioned_classes = [c["id"] for c in roster["classes"]]

    # Extract `<Subject> <count>` or `<count> <Subject>` pairs
    global_subject_quotas = {}
    for subj in roster["subjects"]:
        sname = subj["name"]
        short_words = [sname, subj["code"]]
        low_s = sname.lower()
        if "math" in low_s:
            short_words.append("Math")
        if "phys" in low_s:
            short_words.append("Physics")
        if "chem" in low_s:
            short_words.append("Chem")
        if "eng" in low_s:
            short_words.append("English")
        if "physical" in low_s or low_s == "pe":
            short_words.append("PE")

        for w in short_words:
            if not w:
                continue
            m_after = re.search(rf"\b{re.escape(w)}\b\s*[:=-]?\s*(\d+)", text, flags=re.I)
            m_before = re.search(rf"(\d+)\s*(?:periods?\s+(?:of\s+)?)?\b{re.escape(w)}\b", text, flags=re.I)
            if m_after:
                global_subject_quotas[sname] = int(m_after.group(1))
                break
            if m_before:
                global_subject_quotas[sname] = int(m_before.group(1))
                break

    # Populate classes list cleanly from mentioned quotas or DB allocations
    alloc_by_class = defaultdict(set)
    for t in roster["teachers"]:
        for c in t["classes"]:
            for s in t["subjects"]:
                alloc_by_class[c].add(s)

    classes_spec = []
    for cid in mentioned_classes:
        if cid in class_subjects:
            sub_map = class_subjects[cid]
        elif global_subject_quotas:
            sub_map = dict(global_subject_quotas)
        else:
            # Distribute periods evenly across subjects taught in this class (or all DB subjects)
            avail_subs = sorted(alloc_by_class.get(cid) or {s["name"] for s in roster["subjects"]})
            total_slots = days * periods_per_day
            if avail_subs:
                base_cnt = max(1, total_slots // len(avail_subs))
                rem = max(0, total_slots - base_cnt * len(avail_subs))
                sub_map = {
                    s: base_cnt + (1 if idx < rem else 0)
                    for idx, s in enumerate(avail_subs)
                }
            else:
                sub_map = {}
        classes_spec.append({"id": cid, "subjects": sub_map})

    # Parse teacher constraints from sentences mentioning teacher name/surname
    sentences = [seg.strip() for seg in re.split(r"[;\n.]+", text) if seg.strip()]
    teacher_specs = []
    for t in roster["teachers"]:
        t_unavail = []
        max_per_day = periods_per_day

        # Find sentences referencing this teacher (avoid "Mr. / Mrs." ambiguity cleanly)
        name_tokens = [tok for tok in t["name"].split() if len(tok) > 2] + [t["username"]]
        matching_sents = [
            s for s in sentences
            if any(re.search(rf"\b{re.escape(tok)}\b", s, flags=re.I) for tok in name_tokens)
        ]

        for sent in matching_sents:
            max_m = re.search(r"max(?:imum)?\s*(\d+)\s*(?:periods?)?(?:\s*/\s*day|\s+per\s+day)?", sent, flags=re.I)
            if max_m:
                max_per_day = min(max(int(max_m.group(1)), 1), periods_per_day)

            is_block_sent = any(
                kw in sent.lower()
                for kw in ("can't", "cannot", "unavailable", "not available", "off on", "blocked", "no ")
            )
            if is_block_sent:
                for day_key, day_full in DAY_ALIAS_MAP.items():
                    if re.search(rf"\b{day_key}s?\b", sent, flags=re.I):
                        # Check if specific period numbers are listed near that day
                        p_nums = re.findall(r"(?:period|p)\s*(\d+)|\b(\d+)(?:st|nd|rd|th)\s*period", sent, flags=re.I)
                        flat_nums = [int(a or b) for a, b in p_nums if (a or b)]
                        if flat_nums:
                            for pnum in flat_nums:
                                t_unavail.append([day_full, pnum])
                        else:
                            t_unavail.append([day_full, "all"])

        teacher_specs.append({
            "id": t["id"],
            "name": t["name"],
            "subjects": list(t["subjects"]),
            "classes": list(t["classes"]) if t["classes"] else list(mentioned_classes),
            "maxPerDay": max_per_day,
            "unavailable": t_unavail,
        })

    # Detect explicit unknown teacher mentions ("Mr./Ms./Mrs. XYZ") not in DB roster
    unknown_mentions = []
    for m in re.finditer(r"\b(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)", text):
        cand_name = m.group(0)
        if not _match_teacher(cand_name, roster["teachers"]):
            unknown_mentions.append(cand_name)

    preferences = _extract_preferences_from_text(text, roster)

    return {
        "days": days,
        "periodsPerDay": periods_per_day,
        "exclusiveLabs": exclusive_labs,
        "classes": classes_spec,
        "teachers": teacher_specs,
        "preferences": preferences,
        "unknownMentions": unknown_mentions,
    }


def parse_timetable_prompt(prompt_text: str):
    """Step [2] LLM Requirement Interpreter (Gemini + deterministic RAG fallback) with cache."""
    roster = build_school_roster()
    roster_sig = f"{len(roster['classes'])}-{len(roster['subjects'])}-{len(roster['teachers'])}-{roster['allocations_count']}"

    def _run():
        llm_spec = _call_llm_parser_if_configured(prompt_text, roster)
        if llm_spec:
            # Ensure preferences always exist even if LLM omitted empty optional fields
            fallback_prefs = _extract_preferences_from_text(prompt_text, roster)
            llm_prefs = llm_spec.get("preferences") or {}
            merged_prefs = {
                "morningSubjects": llm_prefs.get("morningSubjects") or fallback_prefs["morningSubjects"],
                "afternoonSubjects": llm_prefs.get("afternoonSubjects") or fallback_prefs["afternoonSubjects"],
                "avoidConsecutiveTeachers": bool(
                    llm_prefs.get("avoidConsecutiveTeachers", fallback_prefs["avoidConsecutiveTeachers"])
                ),
                "maxConsecutivePeriods": (
                    llm_prefs.get("maxConsecutivePeriods")
                    if llm_prefs.get("maxConsecutivePeriods") is not None
                    else fallback_prefs["maxConsecutivePeriods"]
                ),
                "avoidConsecutiveSameSubject": bool(
                    llm_prefs.get("avoidConsecutiveSameSubject", fallback_prefs["avoidConsecutiveSameSubject"])
                ),
                "minimizeTeacherGaps": bool(
                    llm_prefs.get("minimizeTeacherGaps", fallback_prefs["minimizeTeacherGaps"])
                ),
            }
            llm_spec["preferences"] = merged_prefs
            return {"spec": llm_spec, "parser_mode": "gemini_interpreter"}
        return {"spec": _rule_based_parse(prompt_text, roster), "parser_mode": "deterministic_rag"}

    result, cached_hit = cache_get_or_set("tt_agent_parse_v2", [prompt_text.strip(), roster_sig], _run, timeout=300)
    return {**result, "cached": cached_hit, "roster": roster}


def validate_timetable_spec(spec: dict, roster: dict = None):
    """
    Step [2] Deterministic Validator against real DB entities & demand/supply math.
    Prevents hallucinated teachers/classes and reports exact missing info or blockers.
    """
    if roster is None:
        roster = build_school_roster()

    errors = []
    warnings = []
    questions = []

    unknowns = spec.get("unknownMentions") or []
    for unk in unknowns:
        errors.append(f"Unknown teacher '{unk}' not found in school faculty database.")

    days = min(max(int(spec.get("days", 5)), 1), 6)
    periods = min(max(int(spec.get("periodsPerDay", 7)), 1), 10)
    day_codes = DAY_CODES[:days]
    weekly_capacity = days * periods

    # Normalize & validate classes and subjects against DB
    normalized_classes = []
    for cls in spec.get("classes", []):
        matched_cls = _match_class_label(cls.get("id"), roster["classes"])
        if not matched_cls:
            errors.append(f"Class section '{cls.get('id')}' does not exist in database.")
            continue

        norm_subs = {}
        for s_raw, cnt_raw in (cls.get("subjects") or {}).items():
            cnt = int(cnt_raw or 0)
            if cnt <= 0:
                continue
            matched_subj = _match_subject_name(s_raw, roster["subjects"])
            if not matched_subj:
                errors.append(f"Subject '{s_raw}' (requested for {matched_cls}) does not exist in database.")
                continue
            norm_subs[matched_subj] = norm_subs.get(matched_subj, 0) + cnt

        total_req = sum(norm_subs.values())
        if total_req == 0:
            errors.append(f"Class {matched_cls} has 0 weekly subject periods specified.")
        elif total_req > weekly_capacity:
            errors.append(
                f"Class {matched_cls} has {total_req} periods/week, exceeding capacity ({days} days x {periods} periods = {weekly_capacity})."
            )
        elif total_req < weekly_capacity:
            gap = weekly_capacity - total_req
            msg = f"{matched_cls} has {total_req}/{weekly_capacity} periods assigned ({gap} free/unassigned slots remain — add labs or free periods?)."
            warnings.append(msg)
            questions.append(msg)

        normalized_classes.append({"id": matched_cls, "subjects": norm_subs})

    if not normalized_classes and not errors:
        errors.append("At least one valid class section must be provided.")

    # Normalize & validate teachers against DB
    normalized_teachers = []
    for t in spec.get("teachers", []):
        matched_t = _match_teacher(t.get("name"), roster["teachers"])
        if not matched_t:
            errors.append(f"Teacher '{t.get('name')}' not found in active faculty roster.")
            continue

        db_subs = set(matched_t["subjects"])
        req_subs = []
        for s_raw in (t.get("subjects") or matched_t["subjects"]):
            ms = _match_subject_name(s_raw, roster["subjects"])
            if ms and (not db_subs or ms in db_subs):
                req_subs.append(ms)
        if not req_subs:
            req_subs = list(matched_t["subjects"])

        req_classes = []
        for c_raw in (t.get("classes") or []):
            mc = _match_class_label(c_raw, roster["classes"])
            if mc:
                req_classes.append(mc)
        if not req_classes:
            req_classes = list(matched_t["classes"])

        normalized_teachers.append({
            "id": matched_t["id"],
            "name": matched_t["name"],
            "subjects": req_subs,
            "classes": req_classes,
            "maxPerDay": min(max(int(t.get("maxPerDay") or periods), 1), periods),
            "unavailable": list(t.get("unavailable") or []),
        })

    # Pre-check supply vs demand per (class, subject) & per teacher
    if not errors:
        for cls in normalized_classes:
            cid = cls["id"]
            for subj, quota in cls["subjects"].items():
                eligible = [
                    t for t in normalized_teachers
                    if subj in t["subjects"] and (not t["classes"] or cid in t["classes"])
                ]
                if not eligible:
                    errors.append(
                        f"No qualified/allocated teacher available for {subj} in {cid}. Assign subject/class in Class & Faculty Governance first."
                    )
                else:
                    max_supply = sum(
                        sum(
                            min(
                                t["maxPerDay"],
                                sum(
                                    1
                                    for p in range(1, periods + 1)
                                    if (d_idx, p) not in _normalize_unavailable(t["unavailable"], day_codes)
                                ),
                            )
                            for d_idx in range(days)
                        )
                        for t in eligible
                    )
                    if max_supply < quota:
                        warnings.append(
                            f"Tight supply for {cid} {subj}: needs {quota} periods, eligible teachers have {max_supply} available slots."
                        )

    raw_prefs = spec.get("preferences") or {}
    norm_morning = []
    for s_raw in raw_prefs.get("morningSubjects") or []:
        ms = _match_subject_name(str(s_raw), roster["subjects"])
        if ms and ms not in norm_morning:
            norm_morning.append(ms)
    norm_afternoon = []
    for s_raw in raw_prefs.get("afternoonSubjects") or []:
        ms = _match_subject_name(str(s_raw), roster["subjects"])
        if ms and ms not in norm_afternoon and ms not in norm_morning:
            norm_afternoon.append(ms)

    max_consec_raw = raw_prefs.get("maxConsecutivePeriods")
    try:
        max_consec = min(max(int(max_consec_raw), 1), periods) if max_consec_raw else None
    except (TypeError, ValueError):
        max_consec = None

    normalized_preferences = {
        "morningSubjects": norm_morning,
        "afternoonSubjects": norm_afternoon,
        "avoidConsecutiveTeachers": bool(raw_prefs.get("avoidConsecutiveTeachers", False)),
        "maxConsecutivePeriods": max_consec,
        "avoidConsecutiveSameSubject": bool(raw_prefs.get("avoidConsecutiveSameSubject", False)),
        "minimizeTeacherGaps": bool(raw_prefs.get("minimizeTeacherGaps", False)),
    }

    normalized_spec = {
        "days": days,
        "periodsPerDay": periods,
        "exclusiveLabs": bool(spec.get("exclusiveLabs", False)),
        "classes": normalized_classes,
        "teachers": normalized_teachers,
        "preferences": normalized_preferences,
    }

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "questions": questions,
        "normalized_spec": normalized_spec,
    }


def narrate_timetable_solution(
    spec: dict,
    solver_result: dict,
    edit_instruction: str = "",
    heuristic_strategy: dict = None,
    evaluation: dict = None,
) -> dict:
    """
    Step [6] Narrator Agent: Generates a human-readable summary, hyper-heuristic
    rationale, evaluation grade, teacher load metrics, and relaxed constraints.
    """
    days = spec.get("days", 5)
    periods = spec.get("periodsPerDay", 7)
    weekly_cap = days * periods

    if not solver_result.get("feasible"):
        conflicts = solver_result.get("conflicts") or []
        return {
            "summary": (
                f"Could not generate a clash-free timetable under all hard constraints "
                f"({len(conflicts)} conflict(s) detected). Adjust the bottlenecks below and re-solve."
            ),
            "highlights": conflicts,
            "teacher_utilization": [],
        }

    assignments = solver_result.get("assignments", [])
    classes_count = len(spec.get("classes", []))
    by_teacher = defaultdict(int)
    by_class_days = defaultdict(set)
    late_items = []

    for a in assignments:
        by_teacher[a["teacher"]] += 1
        by_class_days[(a["class_id"], a["subject"])].add(a["day"])
        if a["period"] >= max(1, periods - 1) and any(
            k in a["subject"].lower() for k in ("pe", "physical", "lab", "art", "sport")
        ):
            late_items.append(f"{a['class_id']} {a['subject']} placed in {a['day']} Period {a['period']}")

    teacher_utilization = []
    for t in spec.get("teachers", []):
        assigned = by_teacher.get(t["name"], 0)
        if assigned > 0 or len(spec.get("teachers", [])) <= 10:
            cap = min(weekly_cap, days * int(t.get("maxPerDay") or periods))
            teacher_utilization.append({
                "teacher": t["name"],
                "assigned_periods": assigned,
                "max_capacity": cap,
            })

    summary_parts = [
        f"Timetable generated with 0 teacher or class clashes across {classes_count} class section(s) ({len(assignments)} weekly lessons scheduled via {solver_result.get('solver')} in {solver_result.get('solve_time_ms')} ms)."
    ]
    if heuristic_strategy:
        summary_parts.append(
            f"Strategy: {heuristic_strategy.get('label')} (complexity {heuristic_strategy.get('complexity_score')}/100)."
        )
    if evaluation and evaluation.get("overall_score"):
        summary_parts.append(
            f"Quality score: {evaluation['overall_score']}/100 ({evaluation['grade']})."
        )
    if edit_instruction:
        summary_parts.append(f"Applied targeted edit: \"{edit_instruction}\".")
    if solver_result.get("relaxed_constraints"):
        summary_parts.append("Relaxed soft rules: " + " ".join(solver_result["relaxed_constraints"]))

    highlights = []
    for tu in teacher_utilization[:6]:
        highlights.append(f"{tu['teacher']}: {tu['assigned_periods']}/{tu['max_capacity']} periods assigned")
    highlights.extend(late_items[:3])

    return {
        "summary": " ".join(summary_parts),
        "highlights": highlights,
        "teacher_utilization": teacher_utilization,
    }


def apply_natural_language_edit(spec: dict, current_assignments: list, instruction: str, roster: dict):
    """
    Translates a targeted natural-language edit ("move Rao's Friday 6th period Physics
    elsewhere", "lock Math on Monday period 1 for 10-A") into updated constraints
    while preserving unaffected existing slots as soft/pinned hints.
    """
    text = (instruction or "").strip()
    low = text.lower()
    updated_spec = json.loads(json.dumps(spec))

    # Extract mentioned day, period, teacher, class, subject
    target_day_full = None
    target_day_code = None
    for d_key, d_full in DAY_ALIAS_MAP.items():
        if re.search(rf"\b{d_key}s?\b", low):
            target_day_full = d_full
            target_day_code = d_key[:3].upper()
            break

    p_match = re.search(r"(?:period\s*(\d+)|(\d+)(?:st|nd|rd|th)\s*period|\bp(\d+)\b)", low)
    target_period = None
    if p_match:
        target_period = int(next(g for g in p_match.groups() if g))

    matched_teacher = None
    for t in updated_spec.get("teachers", []):
        tokens = [tok for tok in t["name"].split() if len(tok) > 2]
        if any(re.search(rf"\b{re.escape(tok)}\b", text, flags=re.I) for tok in tokens):
            matched_teacher = t
            break

    matched_class = None
    for c in updated_spec.get("classes", []):
        cid = c["id"]
        short_num = re.sub(r"(st|nd|rd|th)?\s*grade", "", cid.split("-")[0], flags=re.I).strip()
        sect = cid.split("-")[-1].strip() if "-" in cid else ""
        if cid.lower() in low or (short_num and sect and f"{short_num}-{sect}".lower() in low):
            matched_class = cid
            break

    pinned = []
    notes = []

    # Also allow natural-language preference tweaks (e.g. "keep Math in the morning", "avoid consecutive periods for teachers")
    nl_prefs = _extract_preferences_from_text(text, roster)
    cur_prefs = updated_spec.setdefault("preferences", {
        "morningSubjects": [],
        "afternoonSubjects": [],
        "avoidConsecutiveTeachers": False,
        "maxConsecutivePeriods": None,
        "avoidConsecutiveSameSubject": False,
        "minimizeTeacherGaps": False,
    })
    for s in nl_prefs["morningSubjects"]:
        if s not in cur_prefs.setdefault("morningSubjects", []):
            cur_prefs["morningSubjects"].append(s)
            if s in cur_prefs.get("afternoonSubjects", []):
                cur_prefs["afternoonSubjects"].remove(s)
            notes.append(f"Added morning preference for {s}.")
    for s in nl_prefs["afternoonSubjects"]:
        if s not in cur_prefs.setdefault("afternoonSubjects", []):
            cur_prefs["afternoonSubjects"].append(s)
            if s in cur_prefs.get("morningSubjects", []):
                cur_prefs["morningSubjects"].remove(s)
            notes.append(f"Added afternoon preference for {s}.")
    if nl_prefs["avoidConsecutiveTeachers"] and not cur_prefs.get("avoidConsecutiveTeachers"):
        cur_prefs["avoidConsecutiveTeachers"] = True
        notes.append("Enabled rule: avoid consecutive periods for teachers.")
    if nl_prefs["maxConsecutivePeriods"]:
        cur_prefs["maxConsecutivePeriods"] = nl_prefs["maxConsecutivePeriods"]
        notes.append(f"Set max consecutive teacher periods to {nl_prefs['maxConsecutivePeriods']}.")
    if nl_prefs["avoidConsecutiveSameSubject"] and not cur_prefs.get("avoidConsecutiveSameSubject"):
        cur_prefs["avoidConsecutiveSameSubject"] = True
        notes.append("Enabled rule: avoid consecutive same subject.")
    if nl_prefs["minimizeTeacherGaps"] and not cur_prefs.get("minimizeTeacherGaps"):
        cur_prefs["minimizeTeacherGaps"] = True
        notes.append("Enabled rule: minimize teacher idle gaps.")

    is_move_away = any(k in low for k in ("move", "remove", "block", "elsewhere", "avoid", "free"))
    if is_move_away and target_day_full and target_period:
        # Block that slot for the matched teacher (or matched class's assigned teacher at that slot)
        if matched_teacher:
            matched_teacher.setdefault("unavailable", [])
            if [target_day_full, target_period] not in matched_teacher["unavailable"]:
                matched_teacher["unavailable"].append([target_day_full, target_period])
            notes.append(f"Blocked {matched_teacher['name']} on {target_day_full} Period {target_period}.")
        elif matched_class:
            # Find teacher currently teaching that class at that slot and block
            for a in current_assignments or []:
                if a["class_id"] == matched_class and a["day"] == target_day_code and a["period"] == target_period:
                    for t in updated_spec.get("teachers", []):
                        if t["name"] == a["teacher"]:
                            t.setdefault("unavailable", []).append([target_day_full, target_period])
                            notes.append(f"Moved {matched_class} {a['subject']} out of {target_day_full} Period {target_period}.")
                            break

        # Keep unaffected slots on OTHER days pinned to minimize disruption
        for a in current_assignments or []:
            if a["day"] == target_day_code and a["period"] == target_period:
                continue
            if matched_class and a["class_id"] != matched_class:
                pinned.append(a)
    elif any(k in low for k in ("lock", "pin", "put", "schedule")) and target_day_code and target_period:
        matched_subj = None
        for s in roster.get("subjects", []):
            if s["name"].lower() in low or (len(s["code"]) >= 2 and s["code"].lower() in low):
                matched_subj = s["name"]
                break
        if matched_class and matched_subj:
            d_idx = DAY_CODES.index(target_day_code)
            pinned.append({
                "class_id": matched_class,
                "day_idx": d_idx,
                "period": target_period,
                "subject": matched_subj,
                "teacher": matched_teacher["name"] if matched_teacher else None,
            })
            notes.append(f"Pinned {matched_class} {matched_subj} at {target_day_full} Period {target_period}.")

    return updated_spec, pinned, notes
