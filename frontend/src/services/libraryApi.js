import api from "./api";

const LIBRARY = "/library";

export const libraryApi = {
  // Books
  getBooks: (params = {}) => api.get(`${LIBRARY}/books/`, { params }),
  getBook: (id) => api.get(`${LIBRARY}/books/${id}/`),
  createBook: (data) => {
    const form = new FormData();
    Object.entries(data).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, v);
    });
    return api.post(`${LIBRARY}/books/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  updateBook: (id, data) => {
    const form = new FormData();
    Object.entries(data).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, v);
    });
    return api.patch(`${LIBRARY}/books/${id}/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  getCategories: () => api.get(`${LIBRARY}/categories/`),

  // Borrowing
  issueBook: (data) => api.post(`${LIBRARY}/issue/`, data),
  returnBook: (id, data = {}) => api.post(`${LIBRARY}/return/${id}/`, data),
  getMyBooks: () => api.get(`${LIBRARY}/my-books/`),
  getMyHistory: (params = {}) => api.get(`${LIBRARY}/my-history/`, { params }),
  getIssuedBooks: (params = {}) => api.get(`${LIBRARY}/issued-books/`, { params }),
  getOverdueBooks: (params = {}) => api.get(`${LIBRARY}/overdue-books/`, { params }),

  // Reservations
  createReservation: (data) => {
    const payload = { ...data };
    if (payload.book_id && !payload.book) {
      payload.book = payload.book_id;
    }
    return api.post(`${LIBRARY}/reservations/`, payload);
  },
  getMyReservations: () => api.get(`${LIBRARY}/my-reservations/`),
  cancelReservation: (id) => api.post(`${LIBRARY}/reservations/${id}/cancel/`),
  getAllReservations: (params = {}) => api.get(`${LIBRARY}/all-reservations/`, { params }),
  getLibrarians: (params = {}) => api.get("/management/librarians/", { params }),

  // Policy & Reports
  getPolicy: () => api.get(`${LIBRARY}/policy/`),
  updatePolicy: (data) => api.patch(`${LIBRARY}/policy/`, data),
  getDashboard: () => api.get(`${LIBRARY}/dashboard/`),
  getReports: () => api.get(`${LIBRARY}/reports/`),

  // Admin
  getStudentBooks: (studentId) => api.get(`${LIBRARY}/students/${studentId}/books/`),
};

export default libraryApi;
