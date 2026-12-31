import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/commonpage/Login";
import Notification from "./components/Notify";
import GlobalAnimatedSelects from "./components/GlobalAnimatedSelects";
import { RequireAuth, SessionTimeoutWatcher } from "./components/SessionSecurityGuard";
import { ThemeProvider } from "./context/ThemeContext";
import ErrorBoundary from "./components/ErrorBoundary";

// Route-level code splitting for fast initial load & smaller chunks
const StudentDashboard = lazy(() => import("./pages/student/StudentDashboard"));
const TeacherDashboard = lazy(() => import("./pages/teacher/TeacherDashboard"));
const ManagementDashboard = lazy(() => import("./pages/management/ManagementDashboard"));
const StudentRegistration = lazy(() => import("./pages/management/ResgisterStudent"));
const TeacherRegistration = lazy(() => import("./pages/management/RegsterTeacher"));
const ClassSectionsPage = lazy(() => import("./pages/management/ClassSections"));
const TimetablePage = lazy(() => import("./pages/commonpage/TimeTable"));
const AgentTimetablePage = lazy(() => import("./pages/management/AgentTimetablePage"));
const NoticePage = lazy(() => import("./pages/commonpage/Notice"));

const SubjectsManagementPage = lazy(() => import("./pages/management/SubjectsManagementPage"));
const CreateSubject = lazy(() => import("./pages/management/CreateSubject"));
const CreateNotice = lazy(() => import("./pages/management/CreateNotice"));
const TeacherAssignmentsMarksPage = lazy(() => import("./pages/teacher/TeacherAssignmentsMarksPage"));
const TeacherTimetablePage = lazy(() => import("./pages/teacher/TeacherTimetablePage"));
const StudentAssignmentsMarksPage = lazy(() => import("./pages/student/StudentAssignmentsMarksPage"));
const StudentTimetablePage = lazy(() => import("./pages/student/StudentTimetablePage"));
const ProfilePage = lazy(() => import("./pages/commonpage/ProfilePage"));
const LogoutPage = lazy(() => import("./pages/commonpage/LogoutPage"));
const AllStudentsPage = lazy(() => import("./pages/management/AllStudentsPage"));
const ClassSectionStudentsPage = lazy(() => import("./pages/management/ClassSectionStudentsPage"));
const AllTeachersPage = lazy(() => import("./pages/management/AllTeachersPage"));
const AllLibrariansPage = lazy(() => import("./pages/management/AllLibrariansPage"));

// Librarian Pages
const LibrarianDashboard = lazy(() => import("./pages/librarian/LibrarianDashboard"));
const BookCatalogPage = lazy(() => import("./pages/librarian/BookCatalogPage"));
const IssueReturnPage = lazy(() => import("./pages/librarian/IssueReturnPage"));
const IssuedBooksPage = lazy(() => import("./pages/librarian/IssuedBooksPage"));
const ReservationsPage = lazy(() => import("./pages/librarian/ReservationsPage"));
const LibrarianTimetablePage = lazy(() => import("./pages/librarian/LibrarianTimetablePage"));
const LibraryPolicyPage = lazy(() => import("./pages/librarian/LibraryPolicyPage"));

// Student & Teacher & Management Library Pages
const StudentLibraryPage = lazy(() => import("./pages/student/StudentLibraryPage"));
const ManagementLibraryPage = lazy(() => import("./pages/management/ManagementLibraryPage"));

// Attendance Pages
const ManagementAttendancePage = lazy(() => import("./pages/management/ManagementAttendancePage"));
const PrincipalDashboard = lazy(() => import("./pages/principal/PrincipalDashboard"));
const PrincipalAttendancePage = lazy(() => import("./pages/principal/PrincipalAttendancePage"));
const TeacherAttendancePage = lazy(() => import("./pages/teacher/TeacherAttendancePage"));
const TeacherLiveSessionPage = lazy(() => import("./pages/teacher/TeacherLiveSessionPage"));
const StudentAttendancePage = lazy(() => import("./pages/student/StudentAttendancePage"));

// Examinations Pages
const TeacherExaminationsPage = lazy(() => import("./pages/teacher/TeacherExaminationsPage"));
const TeacherAcademicResultsPage = lazy(() => import("./pages/teacher/TeacherAcademicResultsPage"));
const StudentExaminationsPage = lazy(() => import("./pages/student/StudentExaminationsPage"));
const StudentTestTakingPage = lazy(() => import("./pages/student/StudentTestTakingPage"));
const ManagementExaminationsPage = lazy(() => import("./pages/management/ManagementExaminationsPage"));

// Video Conferencing & Live Classes
const MeetingsHubPage = lazy(() => import("./pages/commonpage/MeetingsHubPage"));
const VideoMeetPage = lazy(() => import("./pages/commonpage/VideoMeetPage"));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
      <div className="flex flex-col items-center gap-3">
        <div className="size-9 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
        <p className="text-xs font-semibold tracking-wide">Loading Drishya...</p>
      </div>
    </div>
  );
}

function LibraryGateway() {
  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "").toUpperCase();
  if (role === "LIBRARIAN") return <Navigate to="/librarian/dashboard" replace />;
  if (role === "STUDENT") return <Navigate to="/student/library" replace />;
  if (role === "TEACHER") return <Navigate to="/teacher/library" replace />;
  if (role === "MANAGEMENT" || role === "PRINCIPAL") return <Navigate to="/management/library" replace />;
  return <Navigate to="/" replace />;
}

function AttendanceGateway() {
  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "").toUpperCase();
  if (role === "STUDENT") return <Navigate to="/student/attendance" replace />;
  if (role === "TEACHER") return <Navigate to="/teacher/attendance" replace />;
  if (role === "PRINCIPAL") return <Navigate to="/principal/attendance" replace />;
  if (role === "MANAGEMENT") return <Navigate to="/management/attendance" replace />;
  return <Navigate to="/" replace />;
}

function ExaminationsGateway() {
  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "").toUpperCase();
  if (role === "STUDENT") return <Navigate to="/student/examinations" replace />;
  if (role === "TEACHER") return <Navigate to="/teacher/examinations" replace />;
  if (role === "PRINCIPAL") return <Navigate to="/principal/examinations" replace />;
  if (role === "MANAGEMENT") return <Navigate to="/management/examinations" replace />;
  return <Navigate to="/" replace />;
}

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Notification />
        <GlobalAnimatedSelects />
        <SessionTimeoutWatcher />
        <ErrorBoundary>
          <Suspense fallback={<PageLoader />}>
            <Routes>
            {/* Public / Auth */}
            <Route path="/" element={<Login />} />
            <Route path="/reset-password" element={<Login />} />
            <Route path="/logout" element={<LogoutPage />} />

            {/* Universal Profile Route */}
            <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
            <Route path="/management/profile" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ProfilePage /></RequireAuth>} />
            <Route path="/teacher/profile" element={<RequireAuth allowedRoles={["TEACHER"]}><ProfilePage /></RequireAuth>} />
            <Route path="/student/profile" element={<RequireAuth allowedRoles={["STUDENT"]}><ProfilePage /></RequireAuth>} />
            <Route path="/librarian/profile" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><ProfilePage /></RequireAuth>} />

            {/* Universal Gateways */}
            <Route path="/library" element={<RequireAuth><LibraryGateway /></RequireAuth>} />
            <Route path="/attendance" element={<RequireAuth><AttendanceGateway /></RequireAuth>} />
            <Route path="/examinations" element={<RequireAuth><ExaminationsGateway /></RequireAuth>} />
            <Route path="/tests" element={<RequireAuth><ExaminationsGateway /></RequireAuth>} />

            {/* Librarian Routes */}
            <Route path="/librarian/dashboard" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><LibrarianDashboard /></RequireAuth>} />
            <Route path="/librarian/books" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><BookCatalogPage /></RequireAuth>} />
            <Route path="/librarian/issue" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><IssueReturnPage /></RequireAuth>} />
            <Route path="/librarian/issued-books" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><IssuedBooksPage overdueOnly={false} /></RequireAuth>} />
            <Route path="/librarian/overdue" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><IssuedBooksPage overdueOnly={true} /></RequireAuth>} />
            <Route path="/librarian/reservations" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><ReservationsPage /></RequireAuth>} />
            <Route path="/librarian/timetable" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><LibrarianTimetablePage /></RequireAuth>} />
            <Route path="/librarian/policy" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><LibraryPolicyPage /></RequireAuth>} />

            {/* Student Routes */}
            <Route path="/student/dashboard" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentDashboard /></RequireAuth>} />
            <Route path="/student/attendance" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentAttendancePage /></RequireAuth>} />
            <Route path="/student/examinations" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentExaminationsPage /></RequireAuth>} />
            <Route path="/student/examinations/:testId/take" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentTestTakingPage /></RequireAuth>} />
            <Route path="/student/examinations/take/:testId" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentTestTakingPage /></RequireAuth>} />
            <Route path="/student/library" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentLibraryPage isTeacher={false} /></RequireAuth>} />
            <Route path="/student/assignments" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentAssignmentsMarksPage /></RequireAuth>} />
            <Route path="/student/assignments-marks" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentAssignmentsMarksPage /></RequireAuth>} />
            <Route path="/student/marks" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentAssignmentsMarksPage /></RequireAuth>} />
            <Route path="/student/timetable" element={<RequireAuth allowedRoles={["STUDENT"]}><StudentTimetablePage /></RequireAuth>} />
            <Route path="/student/notices" element={<RequireAuth allowedRoles={["STUDENT"]}><NoticePage /></RequireAuth>} />

            {/* Teacher Routes */}
            <Route path="/teacher/dashboard" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherDashboard /></RequireAuth>} />
            <Route path="/teacher/academic-results" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherAcademicResultsPage /></RequireAuth>} />
            <Route path="/teacher/results-evaluation" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherAcademicResultsPage /></RequireAuth>} />
            <Route path="/teacher/attendance" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherAttendancePage /></RequireAuth>} />
            <Route path="/teacher/attendance/session/:sessionId" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherLiveSessionPage /></RequireAuth>} />
            <Route path="/teacher/examinations" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherExaminationsPage /></RequireAuth>} />
            <Route path="/teacher/library" element={<RequireAuth allowedRoles={["TEACHER"]}><StudentLibraryPage isTeacher={true} /></RequireAuth>} />
            <Route path="/teacher/assignments" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherAssignmentsMarksPage /></RequireAuth>} />
            <Route path="/teacher/marks" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherAssignmentsMarksPage /></RequireAuth>} />
            <Route path="/teacher/timetable" element={<RequireAuth allowedRoles={["TEACHER"]}><TeacherTimetablePage /></RequireAuth>} />
            <Route path="/teacher/notices" element={<RequireAuth allowedRoles={["TEACHER"]}><NoticePage /></RequireAuth>} />
            <Route path="/teacher/students-directory" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><AllStudentsPage /></RequireAuth>} />
            <Route path="/teacher/students" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><AllStudentsPage /></RequireAuth>} />
            <Route path="/teacher/teachers/directory" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><AllTeachersPage /></RequireAuth>} />
            <Route path="/teacher/teachers-directory" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><AllTeachersPage /></RequireAuth>} />

            {/* Management & Principal Routes */}
            <Route path="/management/dashboard" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ManagementDashboard /></RequireAuth>} />
            <Route path="/management/attendance" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ManagementAttendancePage /></RequireAuth>} />
            <Route path="/management/examinations" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ManagementExaminationsPage /></RequireAuth>} />
            <Route path="/principal/dashboard" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><PrincipalDashboard /></RequireAuth>} />
            <Route path="/principal/attendance" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><PrincipalAttendancePage /></RequireAuth>} />
            <Route path="/principal/examinations" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><ManagementExaminationsPage /></RequireAuth>} />
            <Route path="/management/library" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ManagementLibraryPage /></RequireAuth>} />
            <Route path="/principal/library" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><ManagementLibraryPage /></RequireAuth>} />
            <Route path="/meetings" element={<RequireAuth><MeetingsHubPage /></RequireAuth>} />
            <Route path="/meeting" element={<RequireAuth><MeetingsHubPage /></RequireAuth>} />
            <Route path="/meet" element={<RequireAuth><MeetingsHubPage /></RequireAuth>} />
            <Route path="/meet/:roomCode" element={<RequireAuth><VideoMeetPage /></RequireAuth>} />
            <Route path="/live-classes" element={<RequireAuth><MeetingsHubPage /></RequireAuth>} />
            <Route path="/student/live-classes" element={<RequireAuth allowedRoles={["STUDENT"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/student/meetings" element={<RequireAuth allowedRoles={["STUDENT"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/student/meeting" element={<RequireAuth allowedRoles={["STUDENT"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/teacher/live-classes" element={<RequireAuth allowedRoles={["TEACHER"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/teacher/meetings" element={<RequireAuth allowedRoles={["TEACHER"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/teacher/meeting" element={<RequireAuth allowedRoles={["TEACHER"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/management/meetings" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/management/meeting" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/management/live-classes" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/principal/meetings" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/principal/meeting" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/principal/live-classes" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/librarian/meetings" element={<RequireAuth allowedRoles={["LIBRARIAN"]}><MeetingsHubPage /></RequireAuth>} />
            <Route path="/management/subjects" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><SubjectsManagementPage /></RequireAuth>} />
            <Route path="/management/create-subject" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><CreateSubject /></RequireAuth>} />
            <Route path="/management/create-notice" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><CreateNotice /></RequireAuth>} />
            <Route path="/management/classes" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ClassSectionsPage /></RequireAuth>} />
            <Route path="/management/class-sections" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ClassSectionsPage /></RequireAuth>} />
            <Route path="/management/timetable" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><TimetablePage /></RequireAuth>} />
            <Route path="/management/ai-timetable" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><AgentTimetablePage /></RequireAuth>} />
            <Route path="/principal/ai-timetable" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><AgentTimetablePage /></RequireAuth>} />
            <Route path="/management/notices" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><NoticePage /></RequireAuth>} />
            {/* Directory Full List Routes */}
            <Route path="/management/students-directory" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><AllStudentsPage /></RequireAuth>} />
            <Route path="/principal/students-directory" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><AllStudentsPage /></RequireAuth>} />
            <Route path="/classes/:classId/students" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><ClassSectionStudentsPage /></RequireAuth>} />
            <Route path="/management/classes/:classId/students" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><ClassSectionStudentsPage /></RequireAuth>} />
            <Route path="/teacher/classes/:classId/students" element={<RequireAuth allowedRoles={["TEACHER", "MANAGEMENT", "PRINCIPAL"]}><ClassSectionStudentsPage /></RequireAuth>} />
            <Route path="/principal/classes/:classId/students" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><ClassSectionStudentsPage /></RequireAuth>} />
            <Route path="/management/teachers-directory" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><AllTeachersPage /></RequireAuth>} />
            <Route path="/principal/teachers-directory" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><AllTeachersPage /></RequireAuth>} />
            <Route path="/management/librarians-directory" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><AllLibrariansPage /></RequireAuth>} />
            <Route path="/principal/librarians-directory" element={<RequireAuth allowedRoles={["PRINCIPAL"]}><AllLibrariansPage /></RequireAuth>} />

            <Route path="/management/register-student" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><StudentRegistration /></RequireAuth>} />
            <Route path="/management/register-teacher" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><TeacherRegistration /></RequireAuth>} />
            <Route path="/management/register-staff" element={<RequireAuth allowedRoles={["MANAGEMENT", "PRINCIPAL"]}><TeacherRegistration /></RequireAuth>} />

            {/* Common routes */}
            <Route path="/timetable" element={<TimetablePage />} />
            <Route path="/notifications" element={<NoticePage />} />
            <Route path="/notices" element={<NoticePage />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
