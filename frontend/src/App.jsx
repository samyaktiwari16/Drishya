import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/commonpage/Login";
import StudentDashboard from "./pages/student/StudentDashboard";
import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import ManagementDashboard from "./pages/management/ManagementDashboard";
import StudentRegistration from "./pages/management/ResgisterStudent";
import TeacherRegistration from "./pages/management/RegsterTeacher";
import ClassSectionsPage from "./pages/management/ClassSections";
import TimetablePage from "./pages/commonpage/TimeTable";
import NoticePage from "./pages/commonpage/Notice";

import SubjectsManagementPage from "./pages/management/SubjectsManagementPage";
import CreateSubject from "./pages/management/CreateSubject";
import CreateNotice from "./pages/management/CreateNotice";
import TeacherAssignmentsMarksPage from "./pages/teacher/TeacherAssignmentsMarksPage";
import TeacherTimetablePage from "./pages/teacher/TeacherTimetablePage";
import StudentAssignmentsMarksPage from "./pages/student/StudentAssignmentsMarksPage";
import StudentTimetablePage from "./pages/student/StudentTimetablePage";
import ProfilePage from "./pages/commonpage/ProfilePage";
import LogoutPage from "./pages/commonpage/LogoutPage";
import AllStudentsPage from "./pages/management/AllStudentsPage";
import ClassSectionStudentsPage from "./pages/management/ClassSectionStudentsPage";
import AllTeachersPage from "./pages/management/AllTeachersPage";
import AllLibrariansPage from "./pages/management/AllLibrariansPage";

// Librarian Pages
import LibrarianDashboard from "./pages/librarian/LibrarianDashboard";
import BookCatalogPage from "./pages/librarian/BookCatalogPage";
import IssueReturnPage from "./pages/librarian/IssueReturnPage";
import IssuedBooksPage from "./pages/librarian/IssuedBooksPage";
import ReservationsPage from "./pages/librarian/ReservationsPage";
import LibrarianTimetablePage from "./pages/librarian/LibrarianTimetablePage";
import LibraryPolicyPage from "./pages/librarian/LibraryPolicyPage";

// Student & Teacher & Management Library Pages
import StudentLibraryPage from "./pages/student/StudentLibraryPage";
import ManagementLibraryPage from "./pages/management/ManagementLibraryPage";

// Attendance Pages
import ManagementAttendancePage from "./pages/management/ManagementAttendancePage";
import PrincipalAttendancePage from "./pages/principal/PrincipalAttendancePage";
import TeacherAttendancePage from "./pages/teacher/TeacherAttendancePage";
import TeacherLiveSessionPage from "./pages/teacher/TeacherLiveSessionPage";
import StudentAttendancePage from "./pages/student/StudentAttendancePage";

// Examinations Pages
import TeacherExaminationsPage from "./pages/teacher/TeacherExaminationsPage";
import TeacherAcademicResultsPage from "./pages/teacher/TeacherAcademicResultsPage";
import StudentExaminationsPage from "./pages/student/StudentExaminationsPage";
import StudentTestTakingPage from "./pages/student/StudentTestTakingPage";
import ManagementExaminationsPage from "./pages/management/ManagementExaminationsPage";

// Video Conferencing & Live Classes
import MeetingsHubPage from "./pages/commonpage/MeetingsHubPage";
import VideoMeetPage from "./pages/commonpage/VideoMeetPage";

import Notification from "./components/Notify";
import GlobalAnimatedSelects from "./components/GlobalAnimatedSelects";
import { ThemeProvider } from "./context/ThemeContext";
import "./App.css";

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
        <Routes>
          {/* Public / Auth */}
          <Route path="/" element={<Login />} />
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
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
