export const SESSION_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
export const SESSION_WARNING_BEFORE_MS = 60 * 1000; // 1 minute warning before logout
export const LAST_ACTIVITY_KEY = "drishya_last_activity";

export const ROLE_DASHBOARD_ROUTES = {
  STUDENT: "/student/dashboard",
  TEACHER: "/teacher/dashboard",
  MANAGEMENT: "/management/dashboard",
  PRINCIPAL: "/principal/dashboard",
  LIBRARIAN: "/librarian/dashboard",
};

const AUTH_KEYS = [
  "access",
  "refresh",
  "role",
  "username",
  "management_level",
];

export function parseJwtExp(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = JSON.parse(atob(padded));
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isJwtExpired(token, bufferMs = 5000) {
  if (!token) return true;
  const expMs = parseJwtExp(token);
  if (!expMs) return false;
  return Date.now() >= expMs - bufferMs;
}

export function getStoredAuth() {
  if (typeof window === "undefined") {
    return { access: "", refresh: "", role: "", username: "" };
  }
  const access = localStorage.getItem("access") || sessionStorage.getItem("access") || "";
  const refresh = localStorage.getItem("refresh") || sessionStorage.getItem("refresh") || "";
  const role = (localStorage.getItem("role") || sessionStorage.getItem("role") || "").toUpperCase();
  const username = localStorage.getItem("username") || sessionStorage.getItem("username") || "";
  return { access, refresh, role, username };
}

export function recordUserActivity(ts = Date.now()) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function getLastActivityTimestamp() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  AUTH_KEYS.forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
  localStorage.removeItem(LAST_ACTIVITY_KEY);
  sessionStorage.removeItem(LAST_ACTIVITY_KEY);
}

export function isSessionTimedOut() {
  const last = getLastActivityTimestamp();
  if (!last) return false;
  return Date.now() - last >= SESSION_IDLE_TIMEOUT_MS;
}

export function hasValidSession() {
  const { access, refresh, role } = getStoredAuth();
  if (!role || !ROLE_DASHBOARD_ROUTES[role]) return false;
  if (!access && !refresh) return false;

  const accessValid = Boolean(access) && !isJwtExpired(access);
  const refreshValid = Boolean(refresh) && !isJwtExpired(refresh);
  if (!accessValid && !refreshValid) return false;

  if (isSessionTimedOut()) return false;
  return true;
}
