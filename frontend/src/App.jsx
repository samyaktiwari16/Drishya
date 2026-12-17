import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/commonpage/Login";
import Notification from "./components/Notify";
import GlobalAnimatedSelects from "./components/GlobalAnimatedSelects";
import { ThemeProvider } from "./context/ThemeContext";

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
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public / Auth */}
            <Route path="/" element={<Login />} />
            <Route path="/reset-password" element={<Login />} />
            <Route path="/auth/github/callback" element={<Login />} />
            <Route path="/logout" element={<LogoutPage />} />

            {/* Universal Profile Route */}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/management/profile" element={<ProfilePage />} />
            <Route path="/teacher/profile" element={<ProfilePage />} />
            <Route path="/student/profile" element={<ProfilePage />} />
            <Route path="/librarian/profile" element={<ProfilePage />} />

            {/* Universal Gateways */}
            <Route path="/library" element={<LibraryGateway />} />
            <Route path="/attendance" element={<AttendanceGateway />} />
            <Route path="/examinations" element={<ExaminationsGateway />} />
            <Route path="/tests" element={<ExaminationsGateway />} />

            {/* Librarian Routes */}
            <Route path="/librarian/dashboard" element={<LibrarianDashboard />} />
            <Route path="/librarian/books" element={<BookCatalogPage />} />
            <Route path="/librarian/issue" element={<IssueReturnPage />} />
            <Route path="/librarian/issued-books" element={<IssuedBooksPage overdueOnly={false} />} />
            <Route path="/librarian/overdue" element={<IssuedBooksPage overdueOnly={true} />} />
            <Route path="/librarian/reservations" element={<ReservationsPage />} />
            <Route path="/librarian/timetable" element={<LibrarianTimetablePage />} />
            <Route path="/librarian/policy" element={<LibraryPolicyPage />} />

            {/* Student Routes */}
            <Route path="/student/dashboard" element={<StudentDashboard />} />
            <Route path="/student/attendance" element={<StudentAttendancePage />} />
            <Route path="/student/examinations" element={<StudentExaminationsPage />} />
            <Route path="/student/examinations/:testId/take" element={<StudentTestTakingPage />} />
            <Route path="/student/examinations/take/:testId" element={<StudentTestTakingPage />} />
            <Route path="/student/library" element={<StudentLibraryPage isTeacher={false} />} />
            <Route path="/student/assignments" element={<StudentAssignmentsMarksPage />} />
            <Route path="/student/assignments-marks" element={<StudentAssignmentsMarksPage />} />
            <Route path="/student/marks" element={<StudentAssignmentsMarksPage />} />
            <Route path="/student/timetable" element={<StudentTimetablePage />} />
            <Route path="/student/notices" element={<NoticePage />} />

            {/* Teacher Routes */}
            <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
            <Route path="/teacher/academic-results" element={<TeacherAcademicResultsPage />} />
            <Route path="/teacher/results-evaluation" element={<TeacherAcademicResultsPage />} />
            <Route path="/teacher/attendance" element={<TeacherAttendancePage />} />
            <Route path="/teacher/attendance/session/:sessionId" element={<TeacherLiveSessionPage />} />
            <Route path="/teacher/examinations" element={<TeacherExaminationsPage />} />
            <Route path="/teacher/library" element={<StudentLibraryPage isTeacher={true} />} />
            <Route path="/teacher/assignments" element={<TeacherAssignmentsMarksPage />} />
            <Route path="/teacher/marks" element={<TeacherAssignmentsMarksPage />} />
            <Route path="/teacher/timetable" element={<TeacherTimetablePage />} />
            <Route path="/teacher/notices" element={<NoticePage />} />
            <Route path="/teacher/students-directory" element={<AllStudentsPage />} />
            <Route path="/teacher/students" element={<AllStudentsPage />} />
            <Route path="/teacher/teachers/directory" element={<AllTeachersPage />} />
            <Route path="/teacher/teachers-directory" element={<AllTeachersPage />} />

            {/* Management & Principal Routes */}
            <Route path="/management/dashboard" element={<ManagementDashboard />} />
            <Route path="/management/attendance" element={<ManagementAttendancePage />} />
            <Route path="/management/examinations" element={<ManagementExaminationsPage />} />
            <Route path="/principal/dashboard" element={<ManagementDashboard />} />
            <Route path="/principal/attendance" element={<PrincipalAttendancePage />} />
            <Route path="/principal/examinations" element={<ManagementExaminationsPage />} />
            <Route path="/management/library" element={<ManagementLibraryPage />} />
            <Route path="/principal/library" element={<ManagementLibraryPage />} />
            <Route path="/meetings" element={<MeetingsHubPage />} />
            <Route path="/meeting" element={<MeetingsHubPage />} />
            <Route path="/meet" element={<MeetingsHubPage />} />
            <Route path="/meet/:roomCode" element={<VideoMeetPage />} />
            <Route path="/live-classes" element={<MeetingsHubPage />} />
            <Route path="/student/live-classes" element={<MeetingsHubPage />} />
            <Route path="/student/meetings" element={<MeetingsHubPage />} />
            <Route path="/student/meeting" element={<MeetingsHubPage />} />
            <Route path="/teacher/live-classes" element={<MeetingsHubPage />} />
            <Route path="/teacher/meetings" element={<MeetingsHubPage />} />
            <Route path="/teacher/meeting" element={<MeetingsHubPage />} />
            <Route path="/management/meetings" element={<MeetingsHubPage />} />
            <Route path="/management/meeting" element={<MeetingsHubPage />} />
            <Route path="/management/live-classes" element={<MeetingsHubPage />} />
            <Route path="/principal/meetings" element={<MeetingsHubPage />} />
            <Route path="/principal/meeting" element={<MeetingsHubPage />} />
            <Route path="/principal/live-classes" element={<MeetingsHubPage />} />
            <Route path="/librarian/meetings" element={<MeetingsHubPage />} />
            <Route path="/management/subjects" element={<SubjectsManagementPage />} />
            <Route path="/management/create-subject" element={<CreateSubject />} />
            <Route path="/management/create-notice" element={<CreateNotice />} />
            <Route path="/management/classes" element={<ClassSectionsPage />} />
            <Route path="/management/class-sections" element={<ClassSectionsPage />} />
            <Route path="/management/timetable" element={<TimetablePage />} />
            <Route path="/management/ai-timetable" element={<AgentTimetablePage />} />
            <Route path="/principal/ai-timetable" element={<AgentTimetablePage />} />
            <Route path="/management/notices" element={<NoticePage />} />
            {/* Directory Full List Routes */}
            <Route path="/management/students-directory" element={<AllStudentsPage />} />
            <Route path="/principal/students-directory" element={<AllStudentsPage />} />
            <Route path="/classes/:classId/students" element={<ClassSectionStudentsPage />} />
            <Route path="/management/classes/:classId/students" element={<ClassSectionStudentsPage />} />
            <Route path="/teacher/classes/:classId/students" element={<ClassSectionStudentsPage />} />
            <Route path="/principal/classes/:classId/students" element={<ClassSectionStudentsPage />} />
            <Route path="/management/teachers-directory" element={<AllTeachersPage />} />
            <Route path="/principal/teachers-directory" element={<AllTeachersPage />} />
            <Route path="/management/librarians-directory" element={<AllLibrariansPage />} />
            <Route path="/principal/librarians-directory" element={<AllLibrariansPage />} />

            <Route path="/management/register-student" element={<StudentRegistration />} />
            <Route path="/management/register-teacher" element={<TeacherRegistration />} />
            <Route path="/management/register-staff" element={<TeacherRegistration />} />

            {/* Common routes accessible by anyone */}
            <Route path="/timetable" element={<TimetablePage />} />
            <Route path="/notifications" element={<NoticePage />} />
            <Route path="/notices" element={<NoticePage />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
