

import axios from "axios";
import { clearAuthSession, isJwtExpired } from "./authSession";

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
const BASE_URL = rawBaseUrl || "http://127.0.0.1:8000";

if (import.meta.env.PROD && !rawBaseUrl) {
  console.warn(
    "VITE_API_BASE_URL is not set. Set it in Vercel Project Settings -> Environment Variables to your deployed backend URL."
  );
}

const api = axios.create({
  baseURL: BASE_URL,
});

api.interceptors.request.use(
  (config) => {
    const token =
      localStorage.getItem("access") ||
      sessionStorage.getItem("access");

    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = originalRequest?.url || "";

    const skipRefresh =
      !originalRequest ||
      originalRequest._retry ||
      status !== 401 ||
      url.includes("/users/login/") ||
      url.includes("/users/token/refresh/") ||
      url.includes("/users/forgot-password/") ||
      url.includes("/users/reset-password/") ||
      url.includes("/users/auth/");

    if (skipRefresh) {
      return Promise.reject(error);
    }

    const useLocal = Boolean(localStorage.getItem("refresh"));
    const refresh =
      localStorage.getItem("refresh") || sessionStorage.getItem("refresh");

    if (!refresh || isJwtExpired(refresh)) {
      clearAuthSession();
      if (
        typeof window !== "undefined" &&
        window.location.pathname !== "/" &&
        window.location.pathname !== "/logout"
      ) {
        window.location.replace("/");
      }
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${BASE_URL}/users/token/refresh/`, { refresh })
          .then((res) => {
            const newAccess = res.data?.access;
            if (!newAccess) throw new Error("Missing access token");
            const storage = useLocal ? localStorage : sessionStorage;
            storage.setItem("access", newAccess);
            if (res.data?.refresh) {
              storage.setItem("refresh", res.data.refresh);
            }
            return newAccess;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newToken = await refreshPromise;
      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      return api(originalRequest);
    } catch (refreshErr) {
      clearAuthSession();
      if (
        typeof window !== "undefined" &&
        window.location.pathname !== "/" &&
        window.location.pathname !== "/logout"
      ) {
        window.location.replace("/");
      }
      return Promise.reject(refreshErr);
    }
  }
);

export default api;
