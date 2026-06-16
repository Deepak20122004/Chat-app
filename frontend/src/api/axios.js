import axios from "axios";
import { getStoredUser } from "../utils/authStorage";

const axiosInstance = axios.create({
  baseURL: "http://localhost:5001/api",
  withCredentials: true,
});

// Attach Authorization header automatically when token is available
axiosInstance.interceptors.request.use((config) => {
  const stored = getStoredUser();
  const token = stored?.token;

  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default axiosInstance;
