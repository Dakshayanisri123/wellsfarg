import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeApiError(error);
    return Promise.reject(normalized);
  }
);

export function normalizeApiError(error) {
  if (error?.isNormalized) return error;

  if (error?.code === 'ECONNABORTED') {
    return {
      isNormalized: true,
      status: 408,
      message: `Backend request timed out after 15s (${API_BASE_URL}).`,
    };
  }
  if (!error?.response) {
    return {
      isNormalized: true,
      status: 0,
      message: `Unable to reach FastAPI backend at ${API_BASE_URL}. Check that the server is running or switch to Demo Mode.`,
    };
  }
  const detail =
    error.response.data?.detail ||
    error.response.data?.message ||
    error.response.statusText ||
    'Unexpected server error.';
  return {
    isNormalized: true,
    status: error.response.status,
    message: typeof detail === 'string' ? detail : JSON.stringify(detail),
  };
}

export default apiClient;
