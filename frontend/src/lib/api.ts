import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

import { getActiveSchool, setActiveSchool } from "./activeSchool";
import { reportNetwork } from "@/services/connectivity";
import { USE_MOCKS } from "@/services/source";

const baseURL =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "http://127.0.0.1:8000/api/v1";

export const api = axios.create({
  baseURL,
  withCredentials: true, // send/receive HttpOnly auth cookies
  headers: { "Content-Type": "application/json" },
  // Cookie-authenticated writes must carry Django's CSRF token: echo the
  // `csrftoken` cookie (set by login / refresh / me) in X-CSRFToken. Axios only
  // does this cross-origin (dev: :5173 -> :8000) when withXSRFToken is true; this
  // client only ever talks to our own API, so sending it is safe.
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
  withXSRFToken: true,
});

// Scope every request to the school chosen in the header switcher.
api.interceptors.request.use((config) => {
  const school = getActiveSchool();
  if (school) config.headers.set("X-School-ID", school);
  return config;
});

const AUTH_ENDPOINTS = ["/auth/login", "/auth/refresh", "/auth/logout"];

// On a 401, try a one-shot token refresh, then replay the original request.
let refreshPromise: Promise<unknown> | null = null;

api.interceptors.response.use(
  (response) => {
    if (!USE_MOCKS) reportNetwork(true);
    return response;
  },
  async (error: AxiosError) => {
    // No answer at all: the connection is gone (only the server decides this; demo data doesn't need one).
    if (!USE_MOCKS && !error.response && error.code !== "ERR_CANCELED") reportNetwork(false);
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    const isAuthCall = AUTH_ENDPOINTS.some((u) => original?.url?.includes(u));

    // A remembered school this user can no longer access (roles changed, or a
    // different account on this browser): forget it and retry unscoped.
    const data = error.response?.data as { code?: string } | undefined;
    if (error.response?.status === 403 && data?.code === "school_not_allowed" && original && !original._retry) {
      original._retry = true;
      setActiveSchool(null);
      original.headers.delete("X-School-ID");
      return api(original);
    }

    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        refreshPromise =
          refreshPromise ??
          api.post("/auth/refresh/").finally(() => {
            refreshPromise = null;
          });
        await refreshPromise;
        return api(original);
      } catch {
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  },
);
