import api from "./api";

const BASE = "/attendance";

export const attendanceApi = {
  // ─── Management ──────────────────────────────────────────────────────────
  getSettings: () => api.get(`${BASE}/management/settings/`),
  updateSettings: (data) => api.patch(`${BASE}/management/settings/`, data),

  getPeriods: () => api.get(`${BASE}/management/periods/`),
  createPeriod: (data) => api.post(`${BASE}/management/periods/`, data),
  updatePeriod: (id, data) => api.patch(`${BASE}/management/periods/${id}/`, data),

  getTeacherPermissions: () => api.get(`${BASE}/management/teacher-permissions/`),
  updateTeacherPermission: (teacherId, data) =>
    api.patch(`${BASE}/management/teacher-permissions/${teacherId}/`, data),

  getSummary: (params = {}) => api.get(`${BASE}/management/summary/`, { params }),
  getReports: (params = {}) => api.get(`${BASE}/management/reports/`, { params }),
  getStudents: (params = {}) => api.get(`${BASE}/management/students/`, { params }),
  getManagementStudentHistory: (studentId, params = {}) =>
    api.get(`${BASE}/management/students/${studentId}/history/`, { params }),

  getSessions: (params = {}) => api.get(`${BASE}/management/sessions/`, { params }),
  reopenSession: (sessionId, data) =>
    api.post(`${BASE}/management/sessions/${sessionId}/reopen/`, data),
  correctRecord: (recordId, data) =>
    api.patch(`${BASE}/management/records/${recordId}/`, data),

  getManagementExportBlob: (params = {}) =>
    api.get(`${BASE}/management/export/`, { params, responseType: "blob" }),

  // ─── Principal ───────────────────────────────────────────────────────────
  getPrincipalSummary: (params = {}) =>
    api.get(`${BASE}/principal/summary/`, { params }),
  getPrincipalStudents: (params = {}) =>
    api.get(`${BASE}/principal/students/`, { params }),
  getPrincipalStudentHistory: (studentId, params = {}) =>
    api.get(`${BASE}/principal/students/${studentId}/history/`, { params }),
  getPrincipalReports: (params = {}) =>
    api.get(`${BASE}/principal/reports/`, { params }),
  getPrincipalSessions: (params = {}) =>
    api.get(`${BASE}/principal/sessions/`, { params }),
  getPrincipalAuditLogs: (params = {}) =>
    api.get(`${BASE}/principal/audit-logs/`, { params }),
  principalReopenSession: (sessionId, data) =>
    api.post(`${BASE}/principal/sessions/${sessionId}/reopen/`, data),
  principalCorrectRecord: (recordId, data) =>
    api.patch(`${BASE}/principal/records/${recordId}/`, data),
  getPrincipalExportBlob: (params = {}) =>
    api.get(`${BASE}/principal/export/`, { params, responseType: "blob" }),

  // ─── Teacher ─────────────────────────────────────────────────────────────
  getTeacherClasses: () => api.get(`${BASE}/teacher/classes/`),
  getTeacherStudents: (params = {}) =>
    api.get(`${BASE}/teacher/students/`, { params }),
  getTeacherStudentHistory: (studentId, params = {}) =>
    api.get(`${BASE}/teacher/students/${studentId}/history/`, { params }),
  getTeacherSessions: (params = {}) =>
    api.get(`${BASE}/teacher/sessions/`, { params }),
  createTeacherSession: (data) => api.post(`${BASE}/teacher/sessions/`, data),
  getTeacherSessionDetail: (sessionId) =>
    api.get(`${BASE}/teacher/sessions/${sessionId}/`),
  generateSessionCode: (sessionId) =>
    api.post(`${BASE}/teacher/sessions/${sessionId}/generate-code/`),
  closeSessionCode: (sessionId) =>
    api.post(`${BASE}/teacher/sessions/${sessionId}/close-code/`),
  saveManualRecords: (sessionId, data) =>
    api.post(`${BASE}/teacher/sessions/${sessionId}/manual-records/`, data),
  finalizeSession: (sessionId) =>
    api.post(`${BASE}/teacher/sessions/${sessionId}/finalize/`),
  getTeacherReports: (params = {}) =>
    api.get(`${BASE}/teacher/reports/`, { params }),
  getTeacherExportBlob: (params = {}) =>
    api.get(`${BASE}/teacher/export/`, { params, responseType: "blob" }),

  // ─── Student ─────────────────────────────────────────────────────────────
  getStudentSummary: () => api.get(`${BASE}/student/my-summary/`),
  getStudentHistory: (params = {}) =>
    api.get(`${BASE}/student/my-history/`, { params }),
  submitStudentCode: (data) => api.post(`${BASE}/student/submit-code/`, data),
};

export default attendanceApi;
