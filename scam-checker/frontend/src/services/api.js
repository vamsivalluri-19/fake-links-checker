import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

export const analyzeUrl = async (url) => {
  const { data } = await api.post("/api/analyze", { url });
  return data;
};

export const getReports = async (page = 1) => {
  const { data } = await api.get(`/api/reports?page=${page}`);
  return data;
};

export const submitReport = async (payload) => {
  const { data } = await api.post("/api/reports", payload);
  return data;
};

export const exportHtmlReport = async (type, result) => {
  const response = await api.post(
    "/api/reports/export-html",
    { type, result },
    { responseType: "blob" }
  );

  return {
    blob: response.data,
    contentDisposition: response.headers["content-disposition"] || "",
  };
};

export const getStats = async () => {
  const { data } = await api.get("/api/stats");
  return data;
};

export const register = async (email, password) => {
  const { data } = await api.post("/api/auth/register", { email, password });
  return data;
};

export const login = async (email, password) => {
  const { data } = await api.post("/api/auth/login", { email, password });
  return data;
};

export const analyzeProfile = async (profileUrl, forceRefresh = false) => {
  const { data } = await api.post("/api/profile/analyze", {
    profile_url: profileUrl,
    force_refresh: forceRefresh,
  });
  return data;
};

export const getProfileScraperDebug = async () => {
  const { data } = await api.get("/api/profile/debug-scraper");
  return data;
};

export const getProfileLiveReadiness = async () => {
  const { data } = await api.get("/api/profile/live-readiness");
  return data;
};
