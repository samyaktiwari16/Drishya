import api from "./api";

const BASE = "/meetings";

export const meetingsApi = {
  getLiveKitToken: (meetingId) => api.post(`${BASE}/token/`, { meeting_id: meetingId }),
  moderateMic: (meetingId, action, targetIdentity = "all") =>
    api.post(`${BASE}/moderate/`, {
      meeting_id: meetingId,
      action,
      target_identity: targetIdentity,
    }),
  getIceServers: () => api.get(`${BASE}/ice-servers/`),
  getOptions: () => api.get(`${BASE}/options/`),
  getRooms: (params = {}) => api.get(`${BASE}/rooms/`, { params }),
  createRoom: (data) => api.post(`${BASE}/rooms/`, data),
  joinByCode: (roomCode) => api.post(`${BASE}/rooms/join/`, { room_code: roomCode }),
  getRoomDetail: (roomCode) => api.get(`${BASE}/rooms/${encodeURIComponent(roomCode)}/`),
  syncRoom: (roomCode, data) => api.post(`${BASE}/rooms/${encodeURIComponent(roomCode)}/sync/`, data),
  sendChat: (roomCode, content) =>
    api.post(`${BASE}/rooms/${encodeURIComponent(roomCode)}/chat/`, { content }),
  leaveRoom: (roomCode) => api.post(`${BASE}/rooms/${encodeURIComponent(roomCode)}/leave/`),
  endRoom: (roomCode) => api.post(`${BASE}/rooms/${encodeURIComponent(roomCode)}/end/`),
};

export default meetingsApi;
