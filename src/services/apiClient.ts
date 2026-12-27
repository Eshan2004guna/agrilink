import axios, { AxiosHeaders } from 'axios';

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

interface CsrfTokenResponse {
  headerName: string;
  token: string;
}

export const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
});

let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

const csrfClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    csrfToken = null;
    csrfPromise = null;
  }
  if (csrfToken) return csrfToken;
  if (csrfPromise) return csrfPromise;

  csrfPromise = csrfClient
    .get<ApiResponse<CsrfTokenResponse>>('/auth/csrf')
    .then((response) => {
      const token = response.data.data?.token;
      if (!token) {
        throw new Error('CSRF token response was invalid');
      }
      csrfToken = token;
      return token;
    })
    .finally(() => {
      csrfPromise = null;
    });

  return csrfPromise;
}

apiClient.interceptors.request.use(async (config) => {
  const method = config.method?.toLowerCase();
  if (method && !['get', 'head', 'options'].includes(method)) {
    const token = await ensureCsrfToken(true);
    config.headers = AxiosHeaders.from(config.headers);
    config.headers.set('X-XSRF-TOKEN', token);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.warn('Unauthorized API request');
    }
    return Promise.reject(error);
  }
);
