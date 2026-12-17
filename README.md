# Drishya — School Management System (SMS)

**Drishya** is a full-stack, role-based School Management System built with **Django REST Framework** (Python) and **React 19 + Vite + Tailwind CSS v4** (JavaScript). It unifies school administration, role-hierarchical user governance, hybrid **AI + Google OR-Tools CP-SAT** timetable generation, online & offline examinations with auto-grading and report-card remarks, assignments with strict due-date enforcement, dual-mode attendance tracking, library inventory management, live **WebRTC** video classes/meetings, asynchronous **Celery + Redis** email notifications, and interactive **Three.js + GSAP + Lenis** 3D web experiences.

---

## Table of Contents

- [Role-Based Portals & Hierarchy](#role-based-portals--hierarchy)
- [Core Features](#core-features)
- [Tech Stack](#tech-stack)
- [Visual Assets & Screenshots](#visual-assets--screenshots)
- [Directory Structure](#directory-structure)
- [Prerequisites](#prerequisites)
- [How to Download & Run Locally](#how-to-download--run-locally)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Backend Setup (Django)](#2-backend-setup-django)
  - [3. Frontend Setup (React + Vite)](#3-frontend-setup-react--vite)
  - [4. Optional Services: Redis, Celery, SMTP, OAuth & OpenAI](#4-optional-services-redis-celery-smtp-oauth--openai)
- [Running Tests & Production Builds](#running-tests--production-builds)
- [API Route Prefixes](#api-route-prefixes)

---

## Role-Based Portals & Hierarchy

Drishya enforces granular role-based access control across **5 primary portals** (with an internal Management hierarchy):

| Role | Scope & Permissions |
| --- | --- |
| **Principal** | Top-level oversight across school directories, students/classes, academic performance KPIs & charts, attendance oversight, library stock overview, notices, and Principal/Staff/Teacher video meetings (`MTG-XXX-XXX`). Can activate/deactivate `MANAGEMENT_HEAD` accounts. |
| **Management (`MANAGEMENT_HEAD` & `MANAGEMENT_STAFF`)** | Register and manage teachers, students, librarians, class sections, subjects, teacher-class-subject allocations, notices, examination oversight, attendance settings/overrides, library stock overview, and AI Timetable generation. Both Head and Staff can activate/deactivate Teachers, Students, and Librarians. |
| **Teacher** | View assigned classes and timetable, take daily/period attendance, create and upload assignments, author multi-format online tests/exams, inspect student submitted answers & auto-graded marks, review/approve auto-generated report-card remarks, manage academic results (`TeacherAcademicResultsPage`), and host live video classes (`CLS-XXX-XXX`). |
| **Student** | Personal dashboard displaying class teacher info, KPI cards, notice board, timetable, assignment uploads (locked automatically after due date), live online test-taking interface with timer/auto-submit, reviewed results/remarks, attendance self-check-in & history, library catalog/borrowing view, and joining live teacher video classes. |
| **Librarian** | Manage full physical book catalog (ISBN, publisher, shelf, copies, cover images), issue and return books, track overdue fines (`LibraryPolicy`), manage reservations, and inspect school timetable & notices. |

---

## Core Features

### 1. Authentication, Security, Throttling & Background Mailing (`Users`, `Drishya/throttles.py`, `Drishya/celery.py`)
- **JWT Authentication** via `djangorestframework-simplejwt` (`30m` access / `1d` refresh) with automatic silent Axios token refresh (`frontend/src/services/api.js`) and remember-me (`localStorage` vs `sessionStorage`) support.
- **Role-Based API Rate Limiting (`RoleBasedUserRateThrottle`)**: Per-user hourly `UserRateThrottle` limits configured in `REST_FRAMEWORK`:
  - **Student**: `50/hour`
  - **Teacher** & **Librarian**: `100/hour`
  - **Management** & **Principal**: `200/hour`
- **Social OAuth Sign-In**: Google Sign-In (`GOOGLE_CLIENT_ID`) and GitHub OAuth (`GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`).
- **Password Workflows**: Forgot Password, email token Reset Password, Authenticated Change Password, and dual-password confirmation with visibility toggles on registration forms.
- **Role-Aware Registration & Confirmation Prompts**: Multi-step common forms (`AccountDetail`, `PersonalDetail`, `ProfessionalDetail`) and non-blocking `sonner` toast confirmations (`confirmToast.js`) before destructive actions.
- **Asynchronous Celery + Redis Notifications**: Background email delivery (`Users/tasks.py`) for password resets, new assignments created by teachers, student assignment submissions, published/started tests, and live classes started (`Meetings`), with automatic eager fallback (`CELERY_TASK_ALWAYS_EAGER`) and Django `LocMemCache` fallback when Redis is not running.

### 2. Hybrid AI + OR-Tools CP-SAT Timetable Studio (`Management/timetable_agent.py`, `Management/timetable_solver.py`)
- **Separation of Concerns**: An LLM/structured parser translates free-text scheduling requests (e.g., teacher unavailability, daily caps, weekly quotas) into validated JSON grounded against live database rosters (`ClassSection`, `Subject`, `TeacherProfile`, `TeacherClassSubject`) so entities are never hallucinated.
- **Deterministic CP-SAT Solver**: Google **OR-Tools CP-SAT** builds and solves hard constraints (no teacher/class clashes, qualified subject-teacher assignments, unavailable slots, `maxPerDay` caps, exact weekly subject quotas) and soft optimization goals (minimizing teacher gaps, spreading subjects across days), with constraint relaxation diagnostics on infeasibility.
- **Narrator & Interactive Grid**: Human-readable schedule summary, natural-language tweak support, and database persistence rendered via `TimetablePeriodGrid.jsx` and `DayPills.jsx`.

### 3. Examinations, Assignments & Auto-Generated Report-Card Remarks (`Examinations/`, `Teacher/`, `Student/`)
- **8 Supported Test Question Types** (`TestQuestion`):
  - `MCQ_SINGLE`, `MCQ_MULTIPLE`, `TRUE_FALSE`, `SHORT_ANSWER`, `LONG_ANSWER`, `FILL_BLANKS`, `MATCH_FOLLOWING`, and `NUMERICAL` (with tolerance), plus optional math expressions, code snippets, and aligned question images.
- **Automated Grading & Exam Controls** (`Examinations/grading.py`): Automatic evaluation for objective/keyed questions, negative marking support, question/option randomization, expiry `auto_submit_on_expiry`, strict past-due locks, teacher answer-sheet inspection (`StudentAnswerInspectionModal.jsx`), session reopening (`SessionReopenModal.jsx`), and result publishing controls.
- **Auto-Generated Report-Card Remarks** (`Examinations/remarks_engine.py`):
  - Aggregates chronological scores from offline `TestMarks`, online `TestAttempt`, `AssignmentSubmission`, and `AttendanceRecord`.
  - Generates deterministic template-first academic commentary with optional LLM polish (`OPENAI_REMARKS_MODEL`) and explicit teacher review/approve/edit before publishing to students.
- **Assignments**: Teachers create assignments with max marks and due dates; students upload submissions until `due_date` (locked afterward); teachers review and grade submissions.

### 4. Dual-Mode Attendance System (`Attendance/`)
- **Configurable Modes** (`AttendanceSettings`): Switch school-wide between **Class-Teacher Daily (`CLASS_TEACHER`)** and **Every-Period (`EVERY_PERIOD`)** modes via `AttendancePeriodConfig`.
- **Self Check-In Codes**: Configurable time-limited attendance check-in codes (`code_validity_minutes`, `allow_student_checkin`).
- **Policies, Alerts & Auditability**: Late arrival credit weights, excused-absence rules, low-attendance threshold alerts, record correction workflow (`RecordCorrectionModal.jsx`), student drill-down modals (`StudentAttendanceDetailModal.jsx`), and scoped CSV export controls.

### 5. Library Management (`Library/`)
- Full book inventory (`Book`: title, author, unique ISBN, publisher, year, category, language, shelf number, total/available copies, cover image).
- Borrowing lifecycle: issue/return tracking (`IssuedBooksPage`, `IssueReturnPage`), student reservations (`ReservationsPage`), configurable `LibraryPolicy` (`max_books_per_student`, `borrow_duration_days`, `fine_per_day`, `max_fine`), and read-only inventory visibility for Management & Principal.

### 6. Live Video Classes & Meetings (`Meetings/`)
- Room creation and room-code access (`CLS-XXX-XXX` for Teacher-hosted classes linked to `ClassSection`/`Subject`; `MTG-XXX-XXX` for Principal/Management/Teacher meetings).
- Automatic **Celery email notifications** to enrolled students with the join code and direct `/meet/<roomCode>` URL when a teacher starts a live class (or promotes a scheduled class to `LIVE`).
- Participant presence, audio mute/camera state controls, WebRTC signaling relay, and dedicated live room views (`MeetingsHubPage.jsx`, `VideoMeetPage.jsx`, `TeacherLiveSessionPage.jsx`).

### 7. Interactive UI, 3D Scenes & Smooth Scroll Experience (`frontend/src/`)
- **Three.js + GSAP 3D Scenes**: Custom WebGL Login backdrop (`ThreeLoginCanvas.jsx`) and interactive cursor-reactive 3D school Logout animation (`ThreeSchoolLogoutCanvas.jsx`).
- **Scroll Choreography**: Smooth scrolling & scroll-triggered animations with **Lenis + GSAP** (`useLenisGsap.js`), zoom/reveal transitions on Notices, animated custom dropdowns (`Dropdown.jsx`, `GlobalAnimatedSelects.jsx`), and a responsive sticky **sidebar green-dot scroll progress indicator** (`Sidebar.jsx`) with clean horizontal section dividers.
- **Theme & Optimization**: Dark/Light theme switching (`ThemeContext.jsx`, `ThemeToggle.jsx`), lazy-loaded route bundles (`App.jsx`), and manual Vite vendor chunk splitting (`vite.config.js`).

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3, Django `6.1.3`, Django REST Framework `3.18.3`, SimpleJWT `5.5.1`, django-cors-headers `4.9.0`, Pillow `13.0.0`, PyJWT `2.15.1` |
| **AI & Optimization** | Google OR-Tools `>=9.11.0` (CP-SAT Timetable Solver), OpenAI-compatible LLM integration (`OPENAI_API_KEY`) for Timetable Parser/Narrator & Report-Card Remark Polishing |
| **Async Tasks & Cache** | Celery `>=5.4.0`, Redis `>=5.0.0`, `django-redis` `>=5.4.0` (with local memory & eager fallbacks) |
| **Database** | SQLite (`backend/db.sqlite3` default for local development; standard Django ORM for PostgreSQL/MySQL migration) |
| **Frontend** | React `19.2.8`, Vite `8.3.0`, React Router DOM `7.18.4`, Tailwind CSS `4.3.3` (`@tailwindcss/vite`), Axios `1.20.0` |
| **3D, Motion & UI** | Three.js `0.187.0`, GSAP `3.15.1`, Lenis `1.3.30`, Framer Motion `14.5.0`, Lucide React `1.55.0`, Sonner `2.0.8` |

---

## Visual Assets & Screenshots

## Management Portal

<p align="center">
  <img src="frontend/src/assets/Management_dashboard.png" width="80%" />
  <br/>
  <img src="frontend/src/assets/Management_dashboard_2.png" width="80%" />
</p>

## Teacher Portal

<p align="center">
  <img src="frontend/src/assets/teacher_illustration.jpg" width="80%" />
  <br/>
  <img src="frontend/src/assets/teacher_illustration_2.jpg" width="80%" />
</p>

## Student Portal

<p align="center">
  <img src="frontend/src/assets/student_illustration.jpg" width="80%" />
  <br/>
  <img src="frontend/src/assets/student_illustration_2.jpg" width="80%" />
</p>

### Application Screenshots (Add Manually)

> [!NOTE]
> Live UI screenshots are not committed yet. Create a `docs/screenshots/` folder in the repository root and add `.png` captures matching the Markdown image lines below (or replace the paths with your own screenshots) before pushing to GitHub.

**1. 3D Login & Logout Experiences (Three.js + GSAP)**
![Login Page (3D Three.js Scene & OAuth)](docs/screenshots/01-login-3d.png)
![Logout Page (Interactive 3D School Scene)](docs/screenshots/02-logout-3d.png)

**2. Role Dashboards (Principal, Management, Teacher, Student, Librarian)**
![Management Dashboard & Academic Performance KPIs](docs/screenshots/03-management-dashboard.png)
![Teacher Dashboard & Class Overview](docs/screenshots/04-teacher-dashboard.png)
![Student Dashboard, Timetable & Progress Indicator](docs/screenshots/05-student-dashboard.png)
![Librarian Dashboard & Inventory Overview](docs/screenshots/06-librarian-dashboard.png)

**3. Hybrid AI + OR-Tools Timetable Studio**
![AI Timetable Generator & Clash-Free Grid](docs/screenshots/07-ai-timetable-studio.png)

**4. Online Examinations, Answer Inspection & Auto Remarks**
![Teacher Exam Builder & Answer Inspection Modal](docs/screenshots/08-examinations-teacher.png)
![Student Online Test Interface & Timer](docs/screenshots/09-examinations-student.png)
![Auto-Generated Report-Card Remarks Review](docs/screenshots/10-report-card-remarks.png)

**5. Attendance, Library & Live Video Meetings**
![Dual-Mode Attendance Tracker & Check-In Codes](docs/screenshots/11-attendance-tracker.png)
![Live Video Class & Principal Meeting Room](docs/screenshots/12-video-meetings.png)

---

## Directory Structure

```text
Drishya/ (sms2/)
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example                     # Sample environment variables for settings.py & AI integrations
│   ├── manage.py
│   ├── list_urls.py                     # Utility script to print all registered Django routes
│   ├── requirements.txt
│   ├── Drishya/                         # Core Django project configuration
│   │   ├── settings.py                  # Installed apps, JWT, throttling, Redis/Cache, Celery, SMTP, OAuth, CDN config
│   │   ├── throttles.py                 # RoleBasedUserRateThrottle (50/hr Student, 100/hr Teacher/Lib, 200/hr Mgmt/Prin)
│   │   ├── urls.py                      # Root API URL routing
│   │   ├── celery.py                    # Celery application & task autodiscovery
│   │   ├── cache_utils.py               # Cache helpers with safe Redis/local fallback
│   │   ├── middleware.py
│   │   ├── asgi.py
│   │   └── wsgi.py
│   ├── Users/                           # Custom User model, JWT, Google/GitHub OAuth, Password flows, Celery mail tasks
│   ├── Management/                      # Principal & Management APIs, ClassSections, Subjects, Notices, AI Timetable
│   │   ├── timetable_agent.py           # LLM/structured prompt parser, roster validator & narrator
│   │   └── timetable_solver.py          # Google OR-Tools CP-SAT clash-free timetable solver
│   ├── Teacher/                         # Teacher profiles, Assignments, Offline TestMarks, Class/Student views
│   ├── Student/                         # Student profiles, Assignment submissions, Test/Marks views
│   ├── Examinations/                    # Online Tests, 8 question types, Auto-grading, Attempts & Remarks engine
│   │   ├── grading.py                   # Objective & keyed answer evaluation logic
│   │   └── remarks_engine.py            # Template-first + LLM-polished report-card remark engine
│   ├── Attendance/                      # Daily & Every-Period modes, Check-in codes, Corrections, Exports
│   ├── Library/                         # Books catalog, Issue/Return, Fines, Reservations, LibraryPolicy
│   └── Meetings/                        # Live VideoRoom (CLS/MTG room codes) & RoomParticipant state
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js                   # Tailwind CSS v4 plugin & manual vendor chunk splitting
    ├── eslint.config.js
    └── src/
        ├── App.jsx                      # Lazy-loaded routes & role-protected portal routing
        ├── main.jsx
        ├── index.css
        ├── assets/                      # Portal illustration images
        ├── context/
        │   └── ThemeContext.jsx         # Light/Dark theme state
        ├── effect/
        │   ├── Typing.jsx
        │   └── useLenisGsap.js          # Smooth scroll + GSAP ScrollTrigger choreography
        ├── services/
        │   ├── api.js                   # Axios instance (http://127.0.0.1:8000) + JWT auto-refresh interceptor
        │   ├── attendanceApi.js
        │   ├── confirmToast.js          # Toast confirmation dialog helper
        │   ├── examinationsApi.js
        │   ├── libraryApi.js
        │   └── meetingsApi.js
        ├── commonform/                  # Reusable registration step components
        ├── components/                  # Sidebar (green-dot progress), Header, Footer, Three.js canvases, Modals, Grids
        └── pages/
            ├── commonpage/              # Login, Logout, Profile, Notice, TimeTable, MeetingsHub, VideoMeet
            ├── principal/               # PrincipalAttendancePage
            ├── management/              # Dashboard, AgentTimetablePage, Directories, ClassSections, Subjects, Exams, Library
            ├── teacher/                 # Dashboard, LiveSession, Exams, AssignmentsMarks, AcademicResults, Attendance, Timetable
            ├── student/                 # Dashboard, TestTaking, Exams, AssignmentsMarks, Attendance, Library, Timetable
            └── librarian/               # Dashboard, BookCatalog, IssueReturn, IssuedBooks, Reservations, Policy, Timetable
```

---

## Prerequisites

Make sure the following tools are installed on your machine:

- **Git**
- **Python 3.10+** (`venv` recommended)
- **Node.js & npm** (compatible with Vite 8 and React 19)
- *(Optional)* **Redis Server** if you want distributed caching and background Celery workers instead of local fallbacks

---

## How to Download & Run Locally

### 1. Clone the Repository

```bash
git clone https://github.com/samyaktiwari16/Drishya.git
cd Drishya
```

---

### 2. Backend Setup (Django)

1. Navigate to `backend/` and create + activate a virtual environment:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
```

2. Install Python dependencies:

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

3. Apply database migrations and (optionally) create a Django superuser:

```bash
python manage.py migrate
python manage.py createsuperuser
```

4. Start the Django development server (runs at `http://127.0.0.1:8000`, matching `frontend/src/services/api.js`):

```bash
python manage.py runserver 127.0.0.1:8000
```

> [!TIP]
> Out of the box (without configuring Redis or SMTP), Django automatically uses local memory caching (`LocMemCache`), synchronous eager execution for Celery tasks (`CELERY_TASK_ALWAYS_EAGER`), and Django's console email backend (`EMAIL_BACKEND`) so emails print directly to your backend terminal.

---

### 3. Frontend Setup (React + Vite)

Open a new terminal window from the repository root:

```bash
cd frontend
npm install
npm run dev
```

Vite starts the frontend dev server at **`http://localhost:5173`**. Open it in your browser while the Django server is running on **`http://127.0.0.1:8000`**.

---

### 4. Optional Services: Redis, Celery, SMTP, OAuth & OpenAI

Copy `backend/.env.example` to `backend/.env`, fill in the values you want to enable, and export them into your shell before starting Django or Celery (`settings.py` reads `os.environ.get(...)` directly):

```bash
cd backend
cp .env.example .env
set -a; source .env; set +a
```

Available environment variables in `backend/.env.example`:

```bash
# Caching & Celery Task Queue (Redis)
REDIS_URL=redis://127.0.0.1:6379/1
CELERY_BROKER_URL=redis://127.0.0.1:6379/0
CELERY_RESULT_BACKEND=redis://127.0.0.1:6379/0
CELERY_TASK_ALWAYS_EAGER=False

# Email / SMTP (Password Reset, Assignment Upload & Test Start Alerts)
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_HOST_USER=your-email@example.com
EMAIL_HOST_PASSWORD=your-app-password
DEFAULT_FROM_EMAIL=your-email@example.com
FRONTEND_URL=http://localhost:5173

# Social Login (OAuth)
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GITHUB_CLIENT_ID=your-github-oauth-client-id
GITHUB_CLIENT_SECRET=your-github-oauth-client-secret

# Optional AI LLM Layer (Timetable Parsing/Narration & Report-Card Remark Polish)
OPENAI_API_KEY=your-openai-api-key
OPENAI_TIMETABLE_MODEL=gpt-4o-mini
OPENAI_REMARKS_MODEL=gpt-4o-mini

# Optional Static/Media CDN Prefix
CDN_URL=
```

When `CELERY_TASK_ALWAYS_EAGER=False` and Redis is running, start a Celery worker inside `backend/`:

```bash
cd backend
source venv/bin/activate
celery -A Drishya worker -l info
```

---

## Running Tests & Production Builds

### Backend Automated Test Suite
Run all 8 Django app test suites (`Users`, `Management`, `Teacher`, `Student`, `Examinations`, `Attendance`, `Library`, `Meetings`):

```bash
cd backend
source venv/bin/activate
python manage.py test Users Management Teacher Student Examinations Attendance Library Meetings
```

### Frontend Lint & Production Build

```bash
cd frontend
npm run lint
npm run build
npm run preview
```

---

## API Route Prefixes

All backend routes are mounted in `backend/Drishya/urls.py`:

| Prefix | App | Purpose |
| --- | --- | --- |
| `/admin/` | Django Admin | Built-in administrative panel |
| `/users/` | `Users` | Login, JWT refresh, Google/GitHub OAuth, forgot/reset/change password, profile updates, active toggles |
| `/management/` | `Management` | Principal/Management CRUD, class sections, subjects, notices, AI + OR-Tools timetable endpoints |
| `/teacher/` | `Teacher` | Teacher assignments, offline marks, directories, teacher class/student endpoints |
| `/student/` | `Student` | Student dashboard, submissions, marks, directories |
| `/examinations/` & `/tests/` | `Examinations` | Test authoring, questions, student test-taking, answer inspection, auto/manual grading, remarks |
| `/attendance/` | `Attendance` | Settings, period configs, daily/period marking, check-in codes, corrections, analytics |
| `/library/` | `Library` | Book catalog, issue/return, reservations, fines, library policy |
| `/meetings/` | `Meetings` | Video rooms (`CLASS` / `MEETING`), room codes, participant state |

> [!TIP]
> To print every registered endpoint path in the terminal, run `python backend/list_urls.py`.
