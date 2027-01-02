import axios from 'axios';

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'https://selfy-yu0z.onrender.com',
  withCredentials: true,
});

/** Rewrite any legacy :8001 or mismatched /avatar/render URL onto the active API baseURL. */
export function resolveAvatarUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const idx = url.indexOf('/avatar/render');
  if (idx !== -1) {
    const base = (apiClient.defaults.baseURL || '').replace(/\/$/, '');
    return `${base}${url.slice(idx)}`;
  }
  return url;
}

let refreshPromise: Promise<void> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const url: string = originalRequest?.url || '';
    const isAuthBypass =
      url.includes('/auth/refresh') ||
      url.includes('/auth/login') ||
      url.includes('/auth/register');

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthBypass) {
      originalRequest._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = apiClient
            .post('/auth/refresh')
            .then(() => undefined)
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return apiClient(originalRequest);
      } catch {
        if (
          typeof window !== 'undefined' &&
          !['/login', '/register'].includes(window.location.pathname)
        ) {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);