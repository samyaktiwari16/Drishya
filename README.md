<div align="center">

# Drishya — School Management System

**A full-stack, role-based institutional platform built with Django REST Framework, PostgreSQL, Celery, Redis, React 19, Vite, Tailwind CSS v4, and Three.js.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Django](https://img.shields.io/badge/Django-6.1.3-092E20?style=for-the-badge&logo=django&logoColor=white)](https://www.djangoproject.com/)
[![DRF](https://img.shields.io/badge/DRF-3.18.3-A30000?style=for-the-badge&logo=django&logoColor=white)](https://www.django-rest-framework.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7%2F8.2-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Celery](https://img.shields.io/badge/Celery-5.7.0-37814A?style=for-the-badge&logo=celery&logoColor=white)](https://docs.celeryq.dev/)
[![React](https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Three.js](https://img.shields.io/badge/Three.js-0.187.0-000000?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![LiveKit](https://img.shields.io/badge/LiveKit-Cloud_WebRTC-00E5A3?style=for-the-badge&logo=livekit&logoColor=black)](https://livekit.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

[Overview](#overview) • [Portals](#role-based-portals--hierarchy) • [Features](#core-features) • [Tech Stack](#tech-stack--libraries) • [Screenshots](#screenshots) • [Directory Structure](#directory-structure) • [Docker](#run-with-docker--docker-compose) • [Local Setup](#how-to-download--run-locally) • [Contributing](#contributing) • [Author](#author--connect) • [License](#license)

</div>

---

## Overview

**Drishya** unifies daily academic and administrative operations for schools under a single, secure, role-governed platform:

- **Institutional Governance**: Hierarchical access control separating **Principal**, **Management (`HEAD` & `STAFF`)**, **Teacher**, **Student**, **Librarian**, and private **Django Admin Superuser** accounts.
- **Optimization & Automation**: 6-stage **AI-Guided Hyper-Heuristic Timetable Generator** (Gemini Requirement Interpreter + AI Heuristic Selector + Google OR-Tools **CP-SAT** / Hybrid CSP + AI Timetable Evaluator) and **template-first + LLM-polished** report-card remark generator.

- **Assessments & Learning**: 8-type online examination engine with auto-grading and timer auto-submit, due-date-locked assignments, dual-mode attendance, library workflows, and **LiveKit Cloud WebRTC** audio/video classes, screen sharing & leadership meetings.

- **Security & Performance**: JWT auto-refresh, 15-minute inactivity auto-logout with protected routing, role-based API throttling, Redis caching, asynchronous Celery email alerts, and PostgreSQL + Docker Compose orchestration.

---

## Role-Based Portals & Hierarchy

| Portal | Scope & Key Capabilities |
| --- | --- |
| **Principal** | Dedicated `Principal` app & command-center dashboard (`/principal/dashboard`). Full institutional oversight across Management (`HEAD` & `STAFF`), Teachers, Librarians, Students, classes, subjects, notices, examinations, attendance summaries, library stock, and **Principal/Management/Teacher video meetings** (`MTG-XXX-XXX`). Can activate/deactivate any user account (`MANAGEMENT_HEAD`, `MANAGEMENT_STAFF`, `TEACHER`, `LIBRARIAN`, `STUDENT`). Single-Principal DB constraint (`only_one_principal`); Principal password can only be changed by a superuser (`POST /users/principal/change-password/` or Django Admin) and is kept separate from the private Django Admin superuser. |
| **Management (`HEAD` & `STAFF`)** | **Management Head** can register **Management Staff, Teachers, Librarians, and Students**, manage class sections/subjects/notices/analytics, and run the **AI Hyper-Heuristic Timetable Generator**. **Management Staff** registers Teachers, Librarians, and Students. Both Head and Staff can publish notices and toggle active status for Teachers, Students, and Librarians (`HEAD` can also toggle `STAFF`). |
| **Teacher** | Manages assigned class rosters and timetables, conducts daily or per-period attendance sessions, creates due-date assignments, authors multi-format online tests, inspects student answers, approves report-card remarks, views `TeacherAcademicResultsPage`, and hosts **live online classes** (`CLS-XXX-XXX`). |
| **Student** | Views personal timetable, class teacher info, KPIs, unread-aware notices, assignment uploads (locked after `due_date`), timed online exams with auto-submit, published results/remarks, attendance self-check-in codes, library catalog, and live classes. |
| **Librarian** | Maintains physical book catalog (ISBN, shelf, copies, cover image), issues and returns books, manages student reservations, enforces overdue fine policies (`LibraryPolicy`), and inspects school timetables and notices. |

---

## Core Features

### 1. Security, Session Governance & Background Mailing

- **JWT Authentication**: Short-lived access tokens (`30m`) with `1d` refresh tokens (`djangorestframework-simplejwt`) and silent Axios refresh (`frontend/src/services/api.js`).

- **15-Minute Idle Timeout & Route Guards**: `SessionTimeoutWatcher` and `RequireAuth` (`SessionSecurityGuard.jsx`, `authSession.js`) enforce credentialed access across all portal routes, log out inactive users after 15 minutes (with a 1-minute warning), and redirect to `/`.

- **Shared Registration Base Serializer & `@drishya.edu` Email Enforcement**: `BaseUserRegistrationSerializer` (`Users/serializers.py`) enforces mandatory, non-blank `username`, `email` (must end with `@drishya.edu`), `first_name`, `last_name`, `password1`, and `password2` across Management (`HEAD` & `STAFF`), Teacher, Student, and Librarian registration serializers—with centralized case-insensitive duplicate checks, password matching (reported on `password2`), and Django `validate_password` checks. Matching live `@drishya.edu` validation and inline feedback run in `AccountDetail.jsx`, `RegsterTeacher.jsx`, `ResgisterStudent.jsx`, and `ProfilePage.jsx`.

- **Principal App, Superuser-Only Password Control & Account Separation**: Dedicated `Principal` Django app (`backend/Principal/`) with `PrincipalProfile`, `IsPrincipal` permissions, and `/principal/*` APIs backing `PrincipalDashboard.jsx`. Created via `python manage.py create_principal` (interactive, CLI flags, or `PRINCIPAL_*` env vars—ideal for Render Shell) or `init_demo_accounts` as a non-superuser account (`is_superuser=False, is_staff=False`) separate from the private Django Admin superuser (`role=MANAGEMENT`). Password reset, forgot-password OTP, and self-service password change are blocked (`403`) for the Principal account; **only a Django superuser** may change the Principal's password via `POST /users/principal/change-password/` or Django Admin (`CustomUserAdmin` inheriting from `UserAdmin` with proper hashing).

- **Profile Photo & Default Cartoon Avatar**: `ProfilePage.jsx` displays each user's uploaded `profile_picture` (absolute or relative URL) and automatically falls back to an optimized cartoon boy avatar (`frontend/src/assets/default-boy-avatar.jpg`) when no photo is uploaded or if an image fails to load.

- **Role-Based API Rate Limiting**: Custom `RoleBasedUserRateThrottle` (`Drishya/throttles.py`) reads `DEFAULT_THROTTLE_RATES` (`Drishya/settings.py`) per hour by role: **`20/hr` Anon**, **`100/hr` Default User**, **`200/hr` Student**, **`500/hr` Teacher & Librarian**, **`1000/hr` Management**, and **`2000/hr` Principal**.

- **Supabase / PostgreSQL, CORS & CSRF**: `settings.py` **auto-enables PostgreSQL** when `psycopg` is installed and any of `DB_ENGINE=postgresql` (or `postgres`), `DATABASE_URL` (`postgres://` / `postgresql://`), or `POSTGRES_HOST` + `POSTGRES_PASSWORD` is set (`DB_ENGINE=sqlite` forces SQLite). Automatically handles Supabase Transaction Pooler (`port=6543` → `CONN_MAX_AGE=0`, `DISABLE_SERVER_SIDE_CURSORS=True`, `prepare_threshold=None`), builds `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` from env plus `FRONTEND_URL` (and local Vite origins when `DEBUG=True`), and applies `sslmode` (`POSTGRES_SSLMODE`, default `require`) for remote PostgreSQL hosts.

- **Asynchronous Celery + Redis Emails**: Dispatches HTML + plain-text emails (`Users/tasks.py`) on password reset requests, new assignments created by teachers, student assignment submissions, published/started tests, and newly started live classes—with automatic local fallback (`CELERY_TASK_ALWAYS_EAGER` + `LocMemCache`) when Redis is absent.

- **Per-User Notice Read Tracking**: `NoticeRead` (`Management/models.py`) and `noticesApi.js` sync unread notice state per user across `/users/notices/`, `/users/notices/mark-read/`, and every dashboard notification bell so counts clear once notices are read.

### 2. AI-Guided Hyper-Heuristic Timetable Generator

Wrapped cleanly around OR-Tools **CP-SAT** (6-stage pipeline with deterministic fallbacks when offline):

1. **Natural-Language Input (`AgentTimetablePage.jsx`)**: Free-text rules (e.g., *"Keep Mathematics in the morning and avoid consecutive periods for teachers."*) or structured quotas + preference toggles.
2. **Gemini Requirement Interpreter (`Management/timetable_agent.py`)**: Uses `GEMINI_API_KEY` (`GEMINI_TIMETABLE_MODEL`, default `gemini-2.0-flash`) with strict JSON tool calling—plus deterministic RAG fallback—to extract classes, quotas, teacher availability, and soft preferences (`morningSubjects`, `afternoonSubjects`, `avoidConsecutiveTeachers`, `maxConsecutivePeriods`, `avoidConsecutiveSameSubject`, `minimizeTeacherGaps`), validated against live DB records.
3. **AI Heuristic Selector (`Management/timetable_hyperheuristic.py`)**: Scores teacher availability ratio, demand utilization, scarcity, and complexity (`0–100`), adaptively choosing between `cp_sat_preference_max`, `cp_sat_balanced`, `cp_sat_tight_feasibility`, and `hybrid_lns_csp` (with optional Gemini guidance).
4. **Scheduling Engine (`Management/timetable_solver.py`)**: Google **OR-Tools CP-SAT** enforces zero teacher/class clashes, qualifications, blocked slots, and daily caps while optimizing morning/afternoon placement, sliding-window non-consecutive teacher periods, and teacher idle gaps—with Hybrid MRV CSP fallback and infeasibility diagnostics.
5. **AI Timetable Evaluator (`Management/timetable_hyperheuristic.py`)**: Scores schedules (`0–100` + letter grade `A+`–`D`) across **Teacher Workload**, **Subject Distribution**, **Free Periods & Gaps**, and **Preference Satisfaction**, with per-rule pass percentages and recommendations.
6. **Final Timetable & Publish**: Interactive Class/Teacher grid, natural-language edit loop, narrator summary, and atomic DB publishing.

### 3. Examinations, Assignments & Report-Card Remarks

- **8 Question Types (`Examinations/models.py`)**: `MCQ_SINGLE`, `MCQ_MULTIPLE`, `TRUE_FALSE`, `SHORT_ANSWER`, `LONG_ANSWER`, `FILL_BLANKS`, `MATCH_FOLLOWING`, and `NUMERICAL` (with tolerance), supporting math expressions, syntax-highlighted code snippets, and aligned question images.

- **Automated Evaluation & Proctoring Controls**: Question/option shuffling, negative marking, timer expiry `auto_submit_on_expiry`, strict due-date locks, answer-sheet inspection (`StudentAnswerInspectionModal.jsx`), and attempt reopening (`SessionReopenModal.jsx`).

- **Auto-Generated Report-Card Remarks (`Examinations/remarks_engine.py`)**: Aggregates chronological test marks, online attempts, assignments, and attendance into deterministic template-first remarks with optional OpenAI polishing and mandatory teacher approval prior to publishing.

### 4. Attendance, Library & Live Video Conferencing

- **Dual-Mode Attendance (`Attendance/`)**: Toggle school-wide between **Class-Teacher Daily (`CLASS_TEACHER`)** and **Every-Period (`EVERY_PERIOD`)** modes, timed student self-check-in codes, late credit weights, record correction requests, audit logs, and CSV exports.

- **Library Lifecycle (`Library/`)**: Book inventory, reservations, borrowing limits, automatic overdue fines (`fine_per_day`, `max_fine`), and read-only stock dashboards for leadership.

- **LiveKit Cloud Video Classes & Meetings (`Meetings/`)**: Room-code sessions (`CLS-XXX-XXX` for classes, `MTG-XXX-XXX` for leadership meetings) powered by **LiveKit Cloud** (`POST /meetings/token/`, reusable `DrishyaMeetingRoom.jsx` with `<LiveKitRoom>` + `<VideoConference />`, 2-hour TTL JWTs, server-derived identity and `room_admin` host grants for `PRINCIPAL`/`MANAGEMENT`/`TEACHER`, DB-backed `ClassSection` membership checks, screen sharing, optional `is_lecture_mode` support, and Celery email invites when a class goes live). Also keeps `GET /meetings/ice-servers/` (STUN + optional TURN relay env vars) and dedicated `MeetingSyncThrottle` (`6000/hour`) for legacy sync endpoints.

### 5. Interactive UI & 3D Experience

- **Theme-Aware Ambient Glow & Glassmorphism UI**: Login and Registration pages support both **Light** (`slate-50` + soft radial emerald glow + frosted white glass) and **Dark** (`slate-950` + top radial emerald glow + `bg-slate-900/70` `backdrop-blur-md`) themes with **Vercel/Linear-style masked border-sweep shimmer** inputs (`::after` + `mask-composite: exclude`), layered emerald focus glow rings, and uniform vector icon strokes (`stroke-width`, `stroke-linecap`, `stroke-linejoin`).

- **Three.js & GSAP 3D Scenes**: Custom WebGL Login backdrop (`ThreeLoginCanvas.jsx`, with graceful `try/catch` fallback when WebGL is unavailable) and pointer-reactive 3D school campus Logout scene (`ThreeSchoolLogoutCanvas.jsx`).

- **Smooth Motion Choreography, Mobile UX & Error Boundary**: **Lenis** smooth scrolling paired with **GSAP** `ScrollTrigger` effects (`useLenisGsap.js`), zoomable **Notice Hub**, mobile-safe animated dropdowns (`GlobalAnimatedSelects.jsx` skips soft-keyboard auto-focus on touch devices and repositions on `visualViewport` resize; responsive `Dropdown.jsx` role stacking), phone-only slide-up subject assignment sheets in `SubjectsManagementPage.jsx` & `ManagementDashboard.jsx`, dark/light theming (`ThemeContext.jsx`), a sticky responsive **sidebar green-dot scroll progress indicator** (`Sidebar.jsx`), and a top-level React `ErrorBoundary.jsx` for resilient recovery.

---

## Tech Stack & Libraries

### Backend & Optimization

| Badge / Icon | Package / Tool | Role in Project |
| --- | --- | --- |
| ![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white) | **Python 3** | Core backend runtime |
| ![Django](https://img.shields.io/badge/Django-6.1.3-092E20?style=flat-square&logo=django&logoColor=white) | **Django `6.1.3`** | ORM, migrations, admin, auth & middleware |
| ![DRF](https://img.shields.io/badge/Django_REST_Framework-3.18.3-A30000?style=flat-square&logo=django&logoColor=white) | **DRF `3.18.3`** | REST APIs, permissions & `RoleBasedUserRateThrottle` |
| ![JWT](https://img.shields.io/badge/SimpleJWT_%26_PyJWT-5.5.1_%2F_2.15.1-000000?style=flat-square&logo=jsonwebtokens&logoColor=white) | **SimpleJWT `5.5.1` / PyJWT `2.15.1`** | JWT token issuance and refresh |
| ![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-psycopg_v3-4169E1?style=flat-square&logo=postgresql&logoColor=white) | **PostgreSQL `16` / `psycopg 3.3.10` (`psycopg-binary`)** | Primary relational database (Supabase / Docker / `.env`), SQLite fallback via `DB_ENGINE=sqlite` |
| ![Redis](https://img.shields.io/badge/Redis_%26_django--redis-8.2.1_%2F_7.0.0-DC382D?style=flat-square&logo=redis&logoColor=white) | **`redis` `8.2.1` / `django-redis` `7.0.0`** | Versioned API response cache & Celery broker/result store |
| ![Celery](https://img.shields.io/badge/Celery-5.7.0-37814A?style=flat-square&logo=celery&logoColor=white) | **Celery `5.7.0`** | Asynchronous background email dispatch (`Users/tasks.py`) |
| ![OR-Tools](https://img.shields.io/badge/Google_OR--Tools-9.15.6755-4285F4?style=flat-square&logo=google&logoColor=white) | **OR-Tools CP-SAT `9.15.6755`** | Deterministic constraint-satisfaction timetable solver |
| ![Gemini](https://img.shields.io/badge/Google_Gemini-LLM_Agent-8E75B2?style=flat-square&logo=googlegemini&logoColor=white) | **Google Gemini API (`GEMINI_API_KEY`)** | Timetable requirement interpreter, heuristic selector & evaluator commentary |
| ![OpenAI](https://img.shields.io/badge/OpenAI_API-Remark_Polish-412991?style=flat-square&logo=openai&logoColor=white) | **OpenAI-compatible LLM** | Optional report-card remark polishing |
| ![Pandas](https://img.shields.io/badge/Pandas_%26_NumPy-3.1.2_%2F_2.5.5-150458?style=flat-square&logo=pandas&logoColor=white) | **Pandas `3.1.2` / NumPy `2.5.5` / Pillow `13.0.0`** | Analytics processing, media/image handling & exports |
| ![Gunicorn](https://img.shields.io/badge/Gunicorn-WSGI_Server-499848?style=flat-square&logo=gunicorn&logoColor=white) | **Gunicorn & `django-cors-headers` `4.9.0`** | Production WSGI server & CORS handling |
| ![LiveKit](https://img.shields.io/badge/LiveKit-livekit--api_2.1.0-00E5A3?style=flat-square&logo=webrtc&logoColor=black) | **`livekit-api` `2.1.0`** | Server-side 2-hour TTL LiveKit JWT token minting & room grants |

### Frontend, 3D & Infrastructure

| Badge / Icon | Package / Tool | Role in Project |
| --- | --- | --- |
| ![React](https://img.shields.io/badge/React-19.2.8-61DAFB?style=flat-square&logo=react&logoColor=black) | **React `19.2.8` & `react-dom`** | Component architecture with lazy route splitting |
| ![Vite](https://img.shields.io/badge/Vite-8.3.0-646CFF?style=flat-square&logo=vite&logoColor=white) | **Vite `8.3.0`** | Dev server, HMR & manual vendor chunk bundling |
| ![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) | **Tailwind CSS `4.3.3` (`@tailwindcss/vite`)** | Utility styling, responsive grids & dark/light theme support |
| ![React Router](https://img.shields.io/badge/React_Router-7.18.4-CA4245?style=flat-square&logo=reactrouter&logoColor=white) | **React Router DOM `7.18.4`** | Multi-portal SPA navigation & `<RequireAuth>` guards |
| ![Axios](https://img.shields.io/badge/Axios-1.20.0-5A29E4?style=flat-square&logo=axios&logoColor=white) | **Axios `1.20.0`** | API client with silent JWT refresh & 401 session redirect |
| ![Three.js](https://img.shields.io/badge/Three.js-0.187.0-000000?style=flat-square&logo=threedotjs&logoColor=white) | **Three.js `0.187.0`** | Interactive WebGL Login core & 3D school campus Logout scene |
| ![GSAP](https://img.shields.io/badge/GSAP-3.15.1-88CE02?style=flat-square&logo=greensock&logoColor=white) | **GSAP `3.15.1` & Lenis `1.3.30`** | ScrollTrigger choreography, parallax & smooth scrolling |
| ![Framer Motion](https://img.shields.io/badge/Framer_Motion-14.5.0-0055FF?style=flat-square&logo=framer&logoColor=white) | **Framer Motion `14.5.0`** | Animated modals, notice cards & dropdown transitions |
| ![Lucide](https://img.shields.io/badge/Lucide_Icons_%26_Sonner-1.55.0_%2F_2.0.8-F56565?style=flat-square&logo=lucide&logoColor=white) | **Lucide React `1.55.0` / Sonner `2.0.8`** | Iconography, non-blocking toasts & delete confirmations |
| ![LiveKit](https://img.shields.io/badge/LiveKit_Cloud-WebRTC_React-00E5A3?style=flat-square&logo=webrtc&logoColor=black) | **`livekit-client` / `@livekit/components-react` / `@livekit/components-styles`** | LiveKit Cloud audio/video rooms, screen sharing & adaptive conferencing UI |
| ![Docker](https://img.shields.io/badge/Docker_%26_Nginx-Compose_%2F_1.27-2496ED?style=flat-square&logo=docker&logoColor=white) | **Docker Compose & Nginx `1.27-alpine`** | 5-container stack (`postgres`, `redis`, `backend`, `celery`, `frontend`) |

---

## Screenshots

### Management Portal
<p align="center">
  <img src="frontend/src/assets/Management_dashboard.png" alt="Management Dashboard Overview" width="85%" />
  <br /><br />
  <img src="frontend/src/assets/Management_dashboard2.png" alt="Management Portal Analytics and Controls" width="85%" />
</p>

### Teacher Portal
<p align="center">
  <img src="frontend/src/assets/Teacher_dashboard.png" alt="Teacher Dashboard Overview" width="85%" />
  <br /><br />
  <img src="frontend/src/assets/Teacher_dashboard2.png" alt="Teacher Portal Assessments and Controls" width="85%" />
</p>

### Student Portal
<p align="center">
  <img src="frontend/src/assets/Student_dashboard.png" alt="Student Dashboard Overview" width="85%" />
  <br /><br />
  <img src="frontend/src/assets/Student_dashboard2.png" alt="Student Portal Assignments Exams and Notices" width="85%" />
</p>

<details>
<summary><strong>Additional Feature Screenshots (Optional Manual Slots in <code>docs/screenshots/</code>)</strong></summary>

Drop PNG captures into `docs/screenshots/` and paste any of these Markdown lines below the portal galleries:

```markdown
[![Login Page (3D Three.js Scene)](https://img.youtube.com/vi/BBDXAa1mHMw/maxresdefault.jpg)](https://youtu.be/BBDXAa1mHMw)
[![Logout Page (Interactive 3D School Scene)](https://img.youtube.com/vi/BBDXAa1mHMw/maxresdefault.jpg)](https://youtu.be/BBDXAa1mHMw)
![Principal Command Center Dashboard](docs/screenshots/05-principal-dashboard.png)
![Librarian Dashboard & Inventory Overview](docs/screenshots/06-librarian-dashboard.png)
![AI Timetable Generator & Clash-Free Grid](docs/screenshots/07-ai-timetable-studio.png)
![Teacher Exam Builder & Answer Inspection Modal](docs/screenshots/08-examinations-teacher.png)
![Student Online Test Interface & Timer](docs/screenshots/09-examinations-student.png)
![Auto-Generated Report-Card Remarks Review](docs/screenshots/10-report-card-remarks.png)
![Dual-Mode Attendance Tracker & Check-In Codes](docs/screenshots/11-attendance-tracker.png)
![Live Video Class & Principal Meeting Room](docs/screenshots/12-video-meetings.png)
```

</details>

---

## Directory Structure

```text
Drishya/ (sms2/)
├── .dockerignore
├── .gitignore
├── LICENSE                              # MIT License (Copyright © 2026 Samyak Tiwari)
├── README.md
├── docker-compose.yml                   # Stack: PostgreSQL 16, Redis 7, Django/Gunicorn, Celery Worker, Nginx Frontend
├── vercel.json                          # Root Vercel SPA rewrite & /assets/* cache config (if Root Dir = /)
├── backend/
│   ├── .dockerignore
│   ├── .env.example                     # PostgreSQL, Redis, Celery, SMTP, Demo Principal & AI keys
│   ├── .python-version                  # Pins Python 3.13.12 for Render (Django 6.1 / NumPy 2.5 require >=3.12)
│   ├── Dockerfile                       # Python 3.13 + libpq-dev + Gunicorn image
│   ├── entrypoint.sh                    # Runs migrate, init_demo_accounts & collectstatic before boot
│   ├── manage.py
│   ├── list_urls.py                     # Utility script to print all registered API routes
│   ├── requirements.txt                 # Includes gunicorn, python-dotenv, psycopg[binary], ortools, celery, redis, etc.
│   ├── Drishya/                         # Core Django project configuration
│   │   ├── settings.py                  # PostgreSQL/SQLite DB, SSL, CORS/CSRF, JWT, Throttling, Redis, Celery, SMTP, CDN
│   │   ├── throttles.py                 # RoleBasedUserRateThrottle (reads DEFAULT_THROTTLE_RATES by role)
│   │   ├── urls.py                      # Root API URL mounts
│   │   ├── celery.py                    # Celery app & thread-pool/eager fallback
│   │   ├── cache_utils.py               # Versioned cache helpers
│   │   ├── middleware.py
│   │   ├── asgi.py
│   │   └── wsgi.py
│   ├── Users/                           # Custom User model, JWT, BaseUserRegistrationSerializer, Celery mail tasks
│   │   ├── serializers.py               # BaseUserRegistrationSerializer, JWT & password flow serializers
│   │   └── management/commands/
│   │       └── init_demo_accounts.py    # Seeds separate non-superuser Demo Principal & private Superuser
│   ├── Principal/                       # Dedicated Principal app (PrincipalProfile, IsPrincipal, full user toggle & overview)
│   │   └── management/commands/
│   │       └── create_principal.py      # Shell command to create the single normal Principal account (Render Shell ready)
│   ├── Management/                      # Admin APIs, ClassSections, Subjects, Notices, NoticeRead, AI Timetable
│   │   ├── timetable_agent.py           # Gemini requirement interpreter, DB validator, narrator & NL edit loop
│   │   ├── timetable_hyperheuristic.py  # AI heuristic selector (4 strategies) & 4-dimension timetable evaluator
│   │   └── timetable_solver.py          # Google OR-Tools CP-SAT + Hybrid MRV CSP clash-free solver
│   ├── Teacher/                         # Teacher profiles, Assignments, Offline TestMarks, Class/Student views
│   ├── Student/                         # Student profiles, Assignment submissions, Test/Marks views
│   ├── Examinations/                    # Online Tests, 8 question types, Auto-grading, Attempts & Remarks engine
│   │   ├── grading.py                   # Automated objective & keyed evaluation
│   │   └── remarks_engine.py            # Template-first + LLM-polished report-card remark generator
│   ├── Attendance/                      # Daily & Every-Period modes, Check-in codes, Corrections, Exports
│   ├── Library/                         # Books catalog, Issue/Return, Fines, Reservations, LibraryPolicy
│   └── Meetings/                        # Live VideoRoom (CLS/MTG codes), LiveKit token API (/meetings/token/) & ICE config
└── frontend/
    ├── .dockerignore
    ├── .env.example                     # VITE_API_BASE_URL & optional VITE_LIVEKIT_URL template for Vercel / local dev
    ├── Dockerfile                       # Multi-stage Node 22 build + Nginx 1.27 SPA container
    ├── nginx.conf                       # React Router SPA fallback & static asset caching
    ├── vercel.json                      # Vercel SPA rewrite & /assets/* cache config (if Root Dir = frontend)
    ├── index.html
    ├── package.json
    ├── vite.config.js                   # Tailwind CSS v4 plugin, base: "/", & manual vendor chunk splitting
    ├── eslint.config.js
    └── src/
        ├── App.jsx                      # Lazy-loaded routes, <RequireAuth> & <SessionTimeoutWatcher />
        ├── main.jsx
        ├── index.css
        ├── assets/                      # Dashboard screenshots & default-boy-avatar.jpg fallback
        ├── context/
        │   └── ThemeContext.jsx         # Light/Dark theme state
        ├── effect/
        │   ├── Typing.jsx
        │   └── useLenisGsap.js          # Lenis smooth scroll + GSAP ScrollTrigger animations
        ├── services/
        │   ├── api.js                   # Axios client + JWT auto-refresh + 401 timeout logout redirect
        │   ├── authSession.js           # 15-minute idle tracking, JWT expiry & storage helpers
        │   ├── attendanceApi.js
        │   ├── confirmToast.js
        │   ├── examinationsApi.js
        │   ├── libraryApi.js
        │   ├── meetingsApi.js
        │   └── noticesApi.js            # Per-user read notice state & in-flight deduplication
        ├── commonform/                  # Multi-step registration form components
        ├── components/                  # DrishyaMeetingRoom (LiveKit), Sidebar (scroll progress dot), DashboardHeader, Dropdown, GlobalAnimatedSelects, ErrorBoundary, SessionSecurityGuard, 3D Canvases, Modals
        └── pages/
            ├── commonpage/              # Login, Logout, Profile, Notice, TimeTable, MeetingsHub, VideoMeet
            ├── principal/               # PrincipalDashboard, PrincipalAttendancePage
            ├── management/              # Dashboard, AgentTimetablePage, Directories, ClassSections, Subjects, Exams, Library
            ├── teacher/                 # Dashboard, LiveSession, Exams, AssignmentsMarks, AcademicResults, Attendance, Timetable
            ├── student/                 # Dashboard, TestTaking, Exams, AssignmentsMarks, Attendance, Library, Timetable
            └── librarian/               # Dashboard, BookCatalog, IssueReturn, IssuedBooks, Reservations, Policy, Timetable
```

---

## Prerequisites

- **Git**
- **Docker & Docker Compose** *(recommended for one-command PostgreSQL + Redis + Celery + Nginx stack)*
- Or for manual local execution: **Python 3.12+** *(pinned to `3.13.12` in `backend/.python-version`)*, **PostgreSQL 16** *(optional locally — `DB_ENGINE=sqlite` works offline)*, **Node.js & npm**, and *(optional)* **Redis**

---

## Run with Docker & Docker Compose

1. **Clone the repository and launch the full 5-container stack:**

```bash
git clone https://github.com/samyaktiwari16/Drishya.git
cd Drishya
docker compose up --build -d
```

2. **Access the running services:**
   - **Frontend (Nginx + React)**: `http://localhost:5173`
   - **Backend API & Admin (Gunicorn + Django)**: `http://localhost:8000`
   - **PostgreSQL 16**: `localhost:5432` (database `drishya`)
   - **Redis**: internal cache & Celery broker (`redis://redis:6379`)

3. **Common container administration commands:**

```bash
# Create your private Django Admin / DB superuser inside Docker
docker compose exec backend python manage.py createsuperuser

# Run the backend automated test suite inside Docker
docker compose exec backend python manage.py test Users Principal Management Teacher Student Examinations Attendance Library Meetings

# Stream container logs
docker compose logs -f backend celery frontend

# Stop all containers (add -v to also wipe volumes)
docker compose down
```

---

## How to Download & Run Locally

### 1. Clone the Repository

```bash
git clone https://github.com/samyaktiwari16/Drishya.git
cd Drishya
```

### 2. Backend Setup (Django)

1. Create and activate a virtual environment, then install dependencies:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

2. Copy `backend/.env.example` to `backend/.env`, configure PostgreSQL (or leave `DB_ENGINE` / `POSTGRES_DB` unset for local SQLite fallback), and load it into your shell:

```bash
cp .env.example .env
set -a; source .env; set +a
```

3. Run migrations, create the separate normal Principal account, and create your private Django Admin superuser:

```bash
python manage.py migrate
python manage.py create_principal  # Interactive, CLI flags, or PRINCIPAL_* env vars (Render Shell ready)
# OR: python manage.py init_demo_accounts
python manage.py createsuperuser   # Private admin/DB superuser (role defaults to MANAGEMENT)
```

> [!NOTE]
> `create_principal` (and `init_demo_accounts`) creates a non-superuser **Principal** (`is_superuser=False, is_staff=False`). Only one `PRINCIPAL` account is permitted (`only_one_principal` DB constraint), and its password can **only be changed by a Django superuser** (via Django Admin or `POST /users/principal/change-password/`). Keep `createsuperuser` private for `/admin/` and database maintenance.

4. Start the Django server (default frontend API URL in `frontend/src/services/api.js` is `http://127.0.0.1:8000`):

```bash
python manage.py runserver 127.0.0.1:8000
```

> [!TIP]
> Without external Redis or SMTP configured, Django automatically uses `LocMemCache`, eager Celery task execution (`CELERY_TASK_ALWAYS_EAGER`), and Django's console email backend (`EMAIL_BACKEND`).

### 3. Frontend Setup (React + Vite)

In a new terminal from the repository root:

```bash
cd frontend
cp .env.example .env   # Optionally set VITE_API_BASE_URL (defaults to http://127.0.0.1:8000)
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

> [!NOTE]
> When deploying to **Vercel**, set **`VITE_API_BASE_URL`** in **Project Settings → Environment Variables** to your live **Render** backend URL (no trailing slash, e.g. `https://your-backend.onrender.com`). Both `vercel.json` (root) and `frontend/vercel.json` are included so SPA routing works regardless of your Vercel Root Directory setting.

### 4. Optional Services: Redis, Celery, SMTP & AI

Full environment variable reference in [`backend/.env.example`](backend/.env.example):

```bash
# Database (PostgreSQL / Supabase)
# For Supabase on IPv4 networks, use the Session Pooler host (NOT db.<ref>.supabase.co)
DB_ENGINE=postgresql
POSTGRES_DB=postgres
POSTGRES_USER=postgres
POSTGRES_PASSWORD=drishya_pass
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_SSLMODE=require          # Applied automatically for remote hosts only
# Or pass a single URI (overrides discrete POSTGRES_* vars; port 6543 auto-enables Transaction Pooler options)
# DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require

# CORS / Frontend Origin
FRONTEND_URL=http://localhost:5173
CORS_ALLOWED_ORIGINS=https://your-frontend.vercel.app

# Principal Account Creation (create_principal / init_demo_accounts)
PRINCIPAL_USERNAME=principal
PRINCIPAL_EMAIL=principal@drishya.edu
PRINCIPAL_PASSWORD=
PRINCIPAL_FIRST_NAME=Campus
PRINCIPAL_LAST_NAME=Principal
DEMO_PRINCIPAL_USERNAME=principal
DEMO_PRINCIPAL_EMAIL=principal@drishya.edu
DEMO_PRINCIPAL_PASSWORD=Principal@123
ADMIN_SUPERUSER_USERNAME=drishya_admin
ADMIN_SUPERUSER_EMAIL=admin@drishya.local
ADMIN_SUPERUSER_PASSWORD=

# Caching & Celery Task Queue (Redis)
REDIS_URL=redis://127.0.0.1:6379/1
CELERY_BROKER_URL=redis://127.0.0.1:6379/0
CELERY_RESULT_BACKEND=redis://127.0.0.1:6379/0
CELERY_TASK_ALWAYS_EAGER=False

# Email / SMTP
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@example.com
EMAIL_HOST_PASSWORD=your-app-password
DEFAULT_FROM_EMAIL="Drishya Support <noreply@drishya.local>"

# Optional AI LLM Layer (Gemini Timetable Hyper-Heuristic & Report-Card Remark Polish)
GEMINI_API_KEY=your-gemini-api-key
GEMINI_TIMETABLE_MODEL=gemini-2.0-flash
OPENAI_API_KEY=your-openai-api-key
OPENAI_TIMETABLE_MODEL=gpt-4o-mini
OPENAI_REMARKS_MODEL=gpt-4o-mini

# Optional LiveKit Cloud WebRTC (Render backend env vars — NEVER expose key/secret to frontend)
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-livekit-api-key
LIVEKIT_API_SECRET=your-livekit-api-secret

# Optional WebRTC TURN Relay (for legacy STUN/TURN peer calls across strict NATs / mobile data)
TURN_URLS=
TURN_USERNAME=
TURN_CREDENTIAL=

# Optional Static/Media CDN Prefix
CDN_URL=
```

When running Redis with `CELERY_TASK_ALWAYS_EAGER=False`, start the Celery worker inside `backend/`:

```bash
cd backend
source venv/bin/activate
celery -A Drishya worker -l info
```

---

## Running Tests & Production Builds

```bash
# Backend automated test suite (all 9 Django apps)
cd backend
source venv/bin/activate
python manage.py test Users Principal Management Teacher Student Examinations Attendance Library Meetings

# Frontend lint & production build
cd ../frontend
npm run lint
npm run build
npm run preview
```

---

## API Route Prefixes

All backend routes are mounted in `backend/Drishya/urls.py`:

| Prefix | App | Purpose |
| --- | --- | --- |
| `/admin/` | Django Admin | Private administrative interface |
| `/users/` | `Users` | Auth, JWT refresh, password flows & superuser-only Principal password change (`/users/principal/change-password/`), common notices/read-tracking & timetable |
| `/principal/` | `Principal` | Principal profile, dashboard stats, school-wide overview, user directories & activate/deactivate controls |
| `/management/` | `Management` | Management CRUD, class sections, subjects, notices & AI Timetable Studio |
| `/teacher/` | `Teacher` | Assignments, offline test marks, directories, teacher notices & class views |
| `/student/` | `Student` | Student profile, coursework uploads, marks & timetable |
| `/examinations/` & `/tests/` | `Examinations` | Online tests, 8 question types, submissions, auto/manual grading & report-card remarks |
| `/attendance/` | `Attendance` | Daily & period-wise sessions, check-in codes, corrections & analytics |
| `/library/` | `Library` | Book catalog, issue/return, reservations, fines & policies |
| `/meetings/` | `Meetings` | Video rooms (`CLASS` / `MEETING`), room codes, LiveKit token endpoint (`POST /meetings/token/`), & ICE server config (`GET /meetings/ice-servers/`) |

> [!TIP]
> Run `python backend/list_urls.py` to print every registered endpoint path in the terminal.

---

## Contributing

Contributions are **warmly welcomed** to help make **Drishya** even better! Whether you want to fix a bug, add automated tests, improve UI/UX & accessibility, optimize solvers/queries, or enhance documentation, feel free to jump in.

### How to Contribute
1. **Fork** the repository (`https://github.com/samyaktiwari16/Drishya`).
2. **Create a feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. **Commit your changes** with a clear message:
   ```bash
   git commit -m "feat: describe your change"
   ```
4. **Verify locally** before pushing:
   - Backend: `python manage.py test Users Principal Management Teacher Student Examinations Attendance Library Meetings`
   - Frontend: `npm run build`
5. **Push to your fork** and open a **Pull Request** describing what you changed and why:
   ```bash
   git push origin feature/your-feature-name
   ```

> [!NOTE]
> Found a bug or have a feature idea? Open an issue on [GitHub Issues](https://github.com/samyaktiwari16/Drishya/issues) and let's discuss it.

---

## Author & Connect

### **Samyak Tiwari**
Creator & Maintainer of **Drishya — School Management System**

Full-stack developer building end-to-end web applications across **Django REST Framework**, **PostgreSQL**, **Celery & Redis**, **Google OR-Tools**, **React 19**, **Tailwind CSS**, **Three.js / GSAP**, and **Docker**. Passionate about designing practical, scalable, and engaging software for real-world institutional workflows.

<p>
  <a href="https://github.com/samyaktiwari16">
    <img src="https://img.shields.io/badge/GitHub-samyaktiwari16-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" />
  </a>
  <a href="https://www.linkedin.com/in/samyak-tiwari/">
    <img src="https://img.shields.io/badge/LinkedIn-Connect_Now-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Connect on LinkedIn" />
  </a>
</p>

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for the full text.

```text
MIT License
Copyright (c) 2026 Samyak Tiwari
```

<div align="center">

**If you find Drishya helpful, consider giving it a ⭐ on GitHub and contributing!**

</div>
