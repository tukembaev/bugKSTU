import axios from "axios";

function readCookie(name: string) {
  const parts = document.cookie.split("; ");
  for (const part of parts) {
    const [key, ...rest] = part.split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export const api = axios.create({
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toLowerCase();
  if (method !== "get" && method !== "head" && method !== "options") {
    const csrf = readCookie("csrftoken") || readCookie("csrf_token");
    if (csrf) config.headers.set("X-CSRFToken", csrf);
  }
  return config;
});

export function isUnauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isUnauthorized(error) && axios.isAxiosError(error)) {
      const url = error.config?.url ?? "";
      const isAuthCheck =
        url.includes("/admin/login") || url.includes("/admin/me");
      if (!isAuthCheck && window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
    }
    return Promise.reject(error);
  }
);
