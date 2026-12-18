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

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isRefreshEndpoint = originalRequest.url?.includes('/auth/refresh');

    if (error.response?.status === 401 && !originalRequest._retry && !isRefreshEndpoint) {
      originalRequest._retry = true;

      try {
   
        await apiClient.post('/auth/refresh');
        
        return apiClient(originalRequest);
      } catch (refreshError) {
        window.location.href = '/login';
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);