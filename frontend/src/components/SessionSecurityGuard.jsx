import { useEffect, useRef } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  clearAuthSession,
  getLastActivityTimestamp,
  getStoredAuth,
  hasValidSession,
  LAST_ACTIVITY_KEY,
  recordUserActivity,
  ROLE_DASHBOARD_ROUTES,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_WARNING_BEFORE_MS,
} from "../services/authSession";

const PUBLIC_PATHS = new Set([
  "/",
  "/logout",
  "/reset-password",
  "/auth/github/callback",
]);

function isPublicPath(pathname) {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/auth/")) return true;
  return false;
}

export function RequireAuth({ children, allowedRoles = null }) {
  const location = useLocation();
  const valid = hasValidSession();
  const { role } = getStoredAuth();

  if (!valid) {
    clearAuthSession();
    return (
      <Navigate
        to="/"
        replace
        state={{ from: location.pathname, authRequired: true }}
      />
    );
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to={ROLE_DASHBOARD_ROUTES[role] || "/"} replace />;
  }

  return children;
}

export function SessionTimeoutWatcher() {
  const navigate = useNavigate();
  const location = useLocation();
  const warnedRef = useRef(false);
  const lastWriteRef = useRef(0);

  useEffect(() => {
    if (isPublicPath(location.pathname)) {
      warnedRef.current = false;
      return;
    }

    const performTimeoutLogout = (reason = "Session timed out due to 15 minutes of inactivity. Please sign in again.") => {
      clearAuthSession();
      toast.warning(reason);
      navigate("/", { replace: true, state: { timedOut: true } });
    };

    // Enforce immediately if route loaded with stale/expired/timed-out tokens
    if (!hasValidSession()) {
      const { access, refresh } = getStoredAuth();
      if (access || refresh) {
        performTimeoutLogout();
      }
      return;
    }

    if (!getLastActivityTimestamp()) {
      recordUserActivity();
    }

    const handleActivity = () => {
      const now = Date.now();
      warnedRef.current = false;
      if (now - lastWriteRef.current >= 5000) {
        lastWriteRef.current = now;
        recordUserActivity(now);
      }
    };

    const checkSession = () => {
      if (!hasValidSession()) {
        performTimeoutLogout();
        return;
      }

      const last = getLastActivityTimestamp();
      if (!last) return;
      const elapsed = Date.now() - last;
      const remaining = SESSION_IDLE_TIMEOUT_MS - elapsed;

      if (remaining <= 0) {
        performTimeoutLogout();
      } else if (remaining <= SESSION_WARNING_BEFORE_MS && !warnedRef.current) {
        warnedRef.current = true;
        toast.info("Your session will log out in 1 minute due to inactivity.");
      }
    };

    const handleStorageChange = (e) => {
      if (e.key === "access" || e.key === "refresh" || e.key === "role" || e.key === LAST_ACTIVITY_KEY) {
        if (!hasValidSession()) {
          clearAuthSession();
          navigate("/", { replace: true, state: { timedOut: true } });
        }
      }
    };

    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
    window.addEventListener("storage", handleStorageChange);
    document.addEventListener("visibilitychange", checkSession);

    const intervalId = setInterval(checkSession, 10000);

    return () => {
      clearInterval(intervalId);
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
      window.removeEventListener("storage", handleStorageChange);
      document.removeEventListener("visibilitychange", checkSession);
    };
  }, [location.pathname, navigate]);

  return null;
}
