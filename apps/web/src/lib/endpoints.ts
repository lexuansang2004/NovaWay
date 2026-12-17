// HTTP and realtime belong to the same deployment unless explicitly separated.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:3000/api';

export function resolveRealtimeUrl(apiBase: string, wsBase: string | undefined, pageOrigin: string): string {
  const override = wsBase?.trim();
  const url = new URL(override || apiBase, pageOrigin);
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Cấu hình kết nối trực tiếp không hợp lệ.');
  }
  if (!override) url.pathname = '/';
  url.search = ''; url.hash = '';
  return url.toString().replace(/\/+$/, '') + '/realtime';
}

export const REALTIME_URL = resolveRealtimeUrl(API_BASE_URL, import.meta.env.VITE_WS_BASE_URL, globalThis.location?.origin ?? 'http://localhost');
