import { apiClient } from '@/lib/apiClient';
import { getToken } from './authService';
import { transact, type Contribution, type Book } from './roadMemory';
export type Pin = Pick<Contribution, 'id' | 'kind' | 'lat' | 'lng' | 'heading'>;
export const states = {
  waiting: 'Chờ gửi',
  pending: 'Chờ nguồn',
  approved: 'Đã xác thực',
  known: 'Đã có',
  rejected: 'Từ chối',
  review: 'Chờ xác thực',
  expired: 'Hết hạn',
};
export async function maskFrom(image?: string) {
  if (!image) return;
  try {
    const i = new Image();
    i.src = image;
    await i.decode();
    if (i.width !== 48 || i.height !== 48) return;
    const c = document.createElement('canvas');
    c.width = c.height = 48;
    const g = c.getContext('2d')!;
    g.drawImage(i, 0, 0);
    const rgba = g.getImageData(0, 0, 48, 48).data;
    let mask = '';
    for (let n = 0; n < rgba.length; n += 4) mask += rgba[n] > 128 ? '1' : '0';
    return mask;
  } catch {
    return;
  }
}
export async function sendRoad<T>(path: string, body: object, signal?: AbortSignal) {
  const token = getToken();
  if (!token) throw Error();
  const result = await apiClient.post<T>('/road-memory/' + path, body, token, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(32000)]) : AbortSignal.timeout(32000),
  });
  if (token !== getToken() || signal?.aborted) throw Error();
  return result;
}
export async function syncRoad(uid: string, tripId: string, signal: AbortSignal) {
  const all = (b: Book) => b.marks.flatMap((m) => m.shared ?? []);
  const current = all(await transact(uid));
  const queue = current.filter((c) => c.state === 'waiting').slice(0, 5);
  const updates = current
    .filter((c) => c.state === 'pending' || c.state === 'review' || c.state === 'approved')
    .sort((a, b) => (a.checked ?? 0) - (b.checked ?? 0))
    .slice(0, 5);
  for (const item of [...queue, ...updates]) {
    if (signal.aborted || document.hidden || !navigator.onLine) return;
    const { id, at, lat, lng, heading, kind, accuracy, mask } = item;
    const res: Pick<Contribution, 'state' | 'osm' | 'mapillary' | 'trust' | 'required' | 'votes'> =
      item.state === 'waiting'
        ? at < Date.now() - 86400000
          ? { state: 'expired' }
          : await sendRoad(
              'observe',
              { tripId, id, at, lat, lng, heading, kind, accuracy, mask, consent: true },
              signal,
            )
        : await sendRoad('status', { id }, signal);
    await transact(uid, (b) => {
      const c = all(b).find((t) => t.id === id);
      if (c) {
        c.checked = Date.now();
        c.state = res.state;
        c.trust = res.trust;
        c.votes = res.votes;
        c.required = res.required;
        c.osm = res.osm;
        c.mapillary = res.mapillary;
        delete c.mask;
      }
    });
  }
}
