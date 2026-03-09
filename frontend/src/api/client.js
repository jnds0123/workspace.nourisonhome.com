import axios from 'axios';

let accessTokenGetter = null;

export function setTokenGetter(fn) {
  accessTokenGetter = fn;
}

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// Inject access token from memory
apiClient.interceptors.request.use((config) => {
  if (accessTokenGetter) {
    const token = accessTokenGetter();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Response error interceptor
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.error || error.message || 'An error occurred';
    return Promise.reject(new Error(message));
  }
);
