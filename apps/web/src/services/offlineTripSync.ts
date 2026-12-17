import type { LocationUpdatePayload } from '@novaway/shared-types';
import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from './authService';

type OfflineEvent = Omit<LocationUpdatePayload, 'trip_id'> & { vehicle_id: string; source: 'gps' };
interface Row {
  owner: string;
  trip: string;
  id: string;
  savedAt: number;
  event: OfflineEvent;
  failed?: true;
}

const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_ROWS = 5000;
const BATCH_SIZE = 100;
const STORE_NAME = 'gps';
const change = 'novaway:offline-gps';
const setting = (owner: string) => 'novaway:web:offline-gps:' + owner;
const changed = () => window.dispatchEvent(new Event(change));

export function offlineGpsEnabled(owner: string) {
  try { return localStorage.getItem(setting(owner)) === '1'; } catch { return false; }
}

export function setOfflineGps(owner: string, enabled: boolean) {
  localStorage.setItem(setting(owner), enabled ? '1' : '0');
  changed();
}

export function observeOfflineGps(listener: () => void) {
  const events = [change, 'storage', 'online', 'offline'];
  events.forEach(event => window.addEventListener(event, listener));
  return () => events.forEach(event => window.removeEventListener(event, listener));
}

let connection: Promise<IDBDatabase> | undefined;

function database() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('novaway-trip-sync', 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE_NAME, { keyPath: ['owner', 'id'] });
        store.createIndex('owner', 'owner');
        store.createIndex('savedAt', 'savedAt');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

async function runTransaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, set: (value: T) => void) => void) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    let result: T;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error ?? new Error('GPS storage transaction aborted'));
    try { work(transaction.objectStore(STORE_NAME), value => { result = value; }); }
    catch (error) { transaction.abort(); reject(error); }
  });
}

export async function enqueueOfflineGps(owner: string, vehicle: string, payload: LocationUpdatePayload, current: () => boolean) {
  const { trip_id, ...fields } = payload;
  const row: Row = { owner, trip: trip_id, id: fields.client_event_id,
    savedAt: Date.now(), event: { ...fields, source: 'gps', vehicle_id: vehicle } };
  const saved = await runTransaction<boolean>('readwrite', (store, set) => {
    const count = store.index('owner').count(owner);
    count.onsuccess = () => {
      if (!current() || !offlineGpsEnabled(owner) || count.result >= MAX_ROWS) { set(false); return; }
      store.put(row);
      set(true);
    };
  });
  if (saved) changed();
  return saved;
}

async function ownedRows(owner: string) {
  return runTransaction<Row[]>('readwrite', (store, set) => {
    const expired = store.index('savedAt').openCursor(IDBKeyRange.upperBound(Date.now() - MAX_AGE));
    expired.onsuccess = () => {
      const cursor = expired.result;
      if (cursor) { cursor.delete(); cursor.continue(); return; }
      const request = store.index('owner').getAll(owner);
      request.onsuccess = () => set(request.result as Row[]);
    };
  });
}

export async function offlineGpsCounts(owner: string) {
  const rows = await ownedRows(owner);
  const failed = rows.filter(row => row.failed).length;
  return { queued: rows.length - failed, failed };
}

export async function clearOfflineGps(owner: string) {
  await runTransaction<void>('readwrite', store => {
    const request = store.index('owner').openCursor(owner);
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) { cursor.delete(); cursor.continue(); }
    };
  });
  changed();
}

interface SyncResponse {
  accepted: number;
  duplicate_count: number;
  failed_count: number;
  failed_events: { client_event_id: string; error_code: string }[];
}

const running = new Map<string, Promise<void>>();
const retryAt = new Map<string, number>();

export function flushOfflineGps(owner: string, current: () => boolean, signal?: AbortSignal) {
  const existing = running.get(owner);
  if (existing) return existing;
  const token = getToken();
  const canSend = () => token && token === getToken() && current() &&
    !signal?.aborted && navigator.onLine && offlineGpsEnabled(owner);
  if (!canSend() || Date.now() < (retryAt.get(owner) ?? 0)) return Promise.resolve();
  const work = (async () => {
    const rows = (await ownedRows(owner)).filter(row => !row.failed).sort((a, b) => a.savedAt - b.savedAt);
    const byTrip = new Map<string, Row[]>();
    for (const row of rows) {
      const list = byTrip.get(row.trip) ?? [];
      if (!byTrip.has(row.trip)) byTrip.set(row.trip, list);
      list.push(row);
    }
    let budget = 4;
    for (const [trip, list] of byTrip) {
      for (let start = 0; start < list.length && budget > 0; start += BATCH_SIZE) {
        if (!canSend()) return;
        budget--;
        const batch = list.slice(start, start + BATCH_SIZE);
        const timeout = AbortSignal.timeout(20_000);
        let failed: Map<string, string>;
        try {
          const result = await apiClient.post<SyncResponse>('/trips/sync',
            { trip_id: trip, events: batch.map(row => row.event) }, token ?? undefined,
            { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
          failed = new Map(result.failed_events.map(event => [event.client_event_id, event.error_code]));
          if (result.accepted + result.duplicate_count + result.failed_count !== batch.length ||
              failed.size !== result.failed_count || ![...failed.keys()].every(id => batch.some(row => row.id === id))) {
            throw new Error('Invalid GPS sync response');
          }
        } catch (error) {
          if (error instanceof ApiError && (error.status === 404 && ['NOT_FOUND', 'TRIP_NOT_FOUND'].includes(error.errorCode))) {
            failed = new Map(batch.map(row => [row.id, 'TRIP_NOT_FOUND']));
          } else {
            if (error instanceof ApiError && error.status === 429) {
              retryAt.set(owner, Date.now() + (error.retryAfterSeconds ?? 60) * 1000);
            }
            throw error;
          }
        }
        if (signal?.aborted || !current() || token !== getToken()) return;
        await runTransaction<void>('readwrite', store => {
          for (const row of batch) {
            const code = failed.get(row.id);
            const key = [owner, row.id];
            if (!code) { store.delete(key); continue; }
            if (code !== 'VALIDATION_ERROR' && code !== 'TRIP_NOT_FOUND') continue;
            const request = store.get(key);
            request.onsuccess = () => {
              if (request.result) store.put({ ...row, failed: true });
            };
          }
        });
        changed();
      }
      if (!budget) break;
    }
  })().finally(() => { running.delete(owner); });
  running.set(owner, work);
  return work;
}
