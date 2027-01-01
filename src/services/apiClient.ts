import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';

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

let sessionGeneration = 0;
const requestGenerations = new WeakMap<InternalAxiosRequestConfig, number>();
const expiryListeners = new Set<() => void>();

export function subscribeSessionExpired(listener: () => void): () => void {
  expiryListeners.add(listener);
  return () => { expiryListeners.delete(listener); };
}
export function markSessionChanged(): void {
  sessionGeneration += 1;
  csrfToken = null;
  csrfPromise = null;
}
export function getSessionGeneration(): number { return sessionGeneration; }

let csrfToken: string | null = null;
let csrfPromise: Promise<string> | null = null;

const csrfClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (csrfPromise) return csrfPromise;
  if (!forceRefresh && csrfToken) return csrfToken;
  const generation = sessionGeneration;
  const pending = csrfClient
    .get<ApiResponse<CsrfTokenResponse>>('/auth/csrf')
    .then((response) => {
      const token = response.data.data?.token;
      if (!token) throw new Error('CSRF token response was invalid');
      if(generation === sessionGeneration) csrfToken = token;
      return token;
    })
    .finally(() => {
      if(csrfPromise === pending) csrfPromise = null;
    });
  csrfPromise = pending;

  return csrfPromise;
}

apiClient.interceptors.request.use(async (config) => {
  requestGenerations.set(config, sessionGeneration);
  const generation = sessionGeneration;
  const method = config.method?.toLowerCase();
  if (method && !['get', 'head', 'options'].includes(method)) {
    const token = await ensureCsrfToken(true);
    if(generation !== sessionGeneration) throw new Error('Account session changed; retry the action');
    config.headers = AxiosHeaders.from(config.headers);
    config.headers.set('X-XSRF-TOKEN', token);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const config = error.config ?? error.response?.config;
    const url = config?.url;
    if (error.response?.status === 401 && config &&
        requestGenerations.get(config) === sessionGeneration &&
        !['/auth/login','/auth/register','/auth/csrf','/auth/logout','/auth/me'].includes(url)) {
      markSessionChanged();
      for (const listener of expiryListeners) listener();
    }
    return Promise.reject(error);
  }
);
