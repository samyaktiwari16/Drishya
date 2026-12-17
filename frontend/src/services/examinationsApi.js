import api from "./api";

const BASE = "/tests";

export const examinationsApi = {
  // ─── Teacher APIs ─────────────────────────────────────────────────────────
  getTeacherAssignments: () => api.get(`${BASE}/teacher/assignments/`),
  getTeacherTimetable: () => api.get(`${BASE}/teacher/timetable/`),
  checkConflicts: (data) => api.post(`${BASE}/teacher/check-conflicts/`, data),
  getTeacherTests: (params = {}) => api.get(`${BASE}/teacher/`, { params }),
  createTest: (data) => api.post(`${BASE}/teacher/`, data),
  getTestDetail: (id) => api.get(`${BASE}/${id}/`),
  updateTest: (id, data) => api.put(`${BASE}/${id}/`, data),
  deleteTest: (id) => api.delete(`${BASE}/${id}/`),
  updateTestStatus: (id, actionType) => api.post(`${BASE}/${id}/${actionType}/`),
  uploadImage: (formData) =>
    api.post(`${BASE}/upload-image/`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  // Submissions & Evaluation
  getSubmissions: (id, params = {}) =>
    api.get(`${BASE}/${id}/submissions/`, { params }),
  autoGrade: (testId) => api.post(`${BASE}/${testId}/auto-grade/`),
  getSubmissionDetail: (testId, submissionId) =>
    api.get(`${BASE}/${testId}/submissions/${submissionId}/`),
  evaluateSubmission: (testId, submissionId, data) =>
    api.post(`${BASE}/${testId}/submissions/${submissionId}/evaluate/`, data),
  reopenSubmission: (testId, submissionId, data) =>
    api.post(`${BASE}/${testId}/submissions/${submissionId}/reopen/`, data),
  publishResults: (id) => api.post(`${BASE}/${id}/results/publish/`),
  exportResultsCSV: (id) =>
    api.get(`${BASE}/${id}/results/export/`, { responseType: "blob" }),

  // ─── Student APIs ─────────────────────────────────────────────────────────
  getStudentTests: (params = {}) => api.get(`${BASE}/student/`, { params }),
  getStudentTestDetail: (id) => api.get(`${BASE}/student/${id}/`),
  startOrResumeAttempt: (id) => api.post(`${BASE}/${id}/attempts/`),
  getCurrentAttempt: (id) => api.get(`${BASE}/${id}/attempts/current/`),
  saveAnswer: (attemptId, data) =>
    api.post(`${BASE}/attempts/${attemptId}/answers/`, data),
  submitAttempt: (attemptId) =>
    api.post(`${BASE}/attempts/${attemptId}/submit/`),
  getAttemptResult: (attemptId) =>
    api.get(`${BASE}/attempts/${attemptId}/result/`),

  // ─── Management & Principal APIs ──────────────────────────────────────────
  getManagementTests: (params = {}) =>
    api.get(`${BASE}/management/`, { params }),
  getManagementAnalytics: (params = {}) =>
    api.get(`${BASE}/management/analytics/`, { params }),
  getStudentAcademicDetail: (studentId) =>
    api.get(`${BASE}/management/student-analytics/${studentId}/`),

  // ─── Auto-Generated Report-Card Remarks APIs ──────────────────────────────
  getReportCardRemarks: (params = {}) =>
    api.get(`${BASE}/remarks/`, { params }),
  generateReportCardRemarks: (data) =>
    api.post(`${BASE}/remarks/generate/`, data),
  approveReportCardRemark: (remarkId, data) =>
    api.post(`${BASE}/remarks/${remarkId}/approve/`, data),
  publishBulkReportCardRemarks: (data) =>
    api.post(`${BASE}/remarks/publish-bulk/`, data),
};

export default examinationsApi;
