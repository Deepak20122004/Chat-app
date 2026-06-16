const backendUrl = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/+$/, "");

export const BACKEND_URL = backendUrl;
export const API_URL = `${backendUrl}/api`;
