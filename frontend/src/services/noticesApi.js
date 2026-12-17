import api from "./api";

const EVENT_NAME = "drishya:notices-read";
const inFlightNoticeRequests = new Map();

function getUserReadStorageKey() {
  if (typeof window === "undefined") return "drishya_read_notices_guest";
  const username = (
    localStorage.getItem("username") ||
    sessionStorage.getItem("username") ||
    "guest"
  )
    .trim()
    .toLowerCase();
  const role = (
    localStorage.getItem("role") ||
    sessionStorage.getItem("role") ||
    "user"
  )
    .trim()
    .toLowerCase();
  return `drishya_read_notices:${role}:${username}`;
}

export function getLocalReadNoticeIds() {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(getUserReadStorageKey());
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((id) => Number(id)).filter((id) => !Number.isNaN(id)));
  } catch {
    return new Set();
  }
}

function saveLocalReadNoticeIds(ids) {
  if (typeof window === "undefined" || !ids.length) return;
  const merged = getLocalReadNoticeIds();
  ids.forEach((id) => {
    const num = Number(id);
    if (!Number.isNaN(num)) merged.add(num);
  });
  try {
    localStorage.setItem(getUserReadStorageKey(), JSON.stringify(Array.from(merged)));
  } catch {
    // Ignore storage quota errors cleanly
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { ids: Array.from(merged) } }));
}

export function subscribeNoticesRead(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

export function isNoticeRead(notice, localIds = getLocalReadNoticeIds()) {
  if (!notice) return true;
  if (notice.is_read === true) return true;
  const numId = Number(notice.id);
  return !Number.isNaN(numId) && localIds.has(numId);
}

export function getUnreadNoticeCount(notices = []) {
  if (!Array.isArray(notices) || notices.length === 0) return 0;
  const localIds = getLocalReadNoticeIds();
  return notices.filter((notice) => !isNoticeRead(notice, localIds)).length;
}

export function fetchNotices(endpoint = "/users/notices/") {
  const key = endpoint || "/users/notices/";
  if (inFlightNoticeRequests.has(key)) {
    return inFlightNoticeRequests.get(key);
  }
  const promise = api.get(key).finally(() => {
    inFlightNoticeRequests.delete(key);
  });
  inFlightNoticeRequests.set(key, promise);
  return promise;
}

export async function markNoticesAsRead(noticeIds = [], { markAll = false } = {}) {
  const cleanIds = (Array.isArray(noticeIds) ? noticeIds : [noticeIds])
    .map((id) => Number(id))
    .filter((id) => !Number.isNaN(id));

  if (cleanIds.length > 0) {
    saveLocalReadNoticeIds(cleanIds);
  }

  try {
    const payload = markAll
      ? { mark_all: true, notice_ids: cleanIds }
      : { notice_ids: cleanIds };
    const res = await api.post("/users/notices/mark-read/", payload);
    return res.data;
  } catch {
    return null;
  }
}
