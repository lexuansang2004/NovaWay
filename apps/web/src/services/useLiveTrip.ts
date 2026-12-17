import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { LocationBroadcastPayload } from '@novaway/shared-types';
import type { LatLng } from '@/components/map/TripMap';
import { getToken } from '@/services/authService';
import { listTrips, type Trip } from '@/services/tripsService';
import { REALTIME_URL } from '@/lib/endpoints';

const ACTIVE_TRIP_POLL_MS = 5000;
const MAX_TRAIL_POINTS = 500;
type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error' | 'rejected';
interface LiveTripState {
  trip: Trip | null;
  position: LatLng | null;
  speedKmh: number;
  positionMeasuredAt: number | null;
  trail: LatLng[];
  connectionStatus: ConnectionStatus;
  lookup: 'loading' | 'ready' | 'error';
}
const empty = (lookup: LiveTripState['lookup']): LiveTripState => ({ trip: null, position: null, speedKmh: 0, positionMeasuredAt: null, trail: [], connectionStatus: 'connecting', lookup });

// Observe the current trip. Late polls/socket events cannot resurrect a
// server-confirmed ended id (TRIP-LIFE00).
export function useLiveTrip() {
  const [state, setState] = useState<LiveTripState>(() => empty('loading'));
  const controls = useRef<{ refresh: () => void; ended: (id: string) => void } | null>(null);
  const refresh = useCallback(() => controls.current?.refresh(), []);
  const confirmEnded = useCallback((id: string) => controls.current?.ended(id), []);
  useEffect(() => {
    let cancelled = false, generation = 0, inFlight = false;
    let controller: AbortController | null = null;
    let socket: Socket | null = null;
    let activeId: string | null = null;
    const knownEnded = new Set<string>();
    const teardownSocket = () => { const previous = socket; socket = null; previous?.disconnect(); };
    const invalidate = () => { generation++; controller?.abort(); controller = null; inFlight = false; };
    async function poll(force = false) {
      if (cancelled || (inFlight && !force)) return;
      const token = getToken(); if (!token) return;
      if (force) invalidate();
      if (force) setState(s => ({ ...s, lookup: 'loading' }));
      const own = ++generation;
      const request = new AbortController(); controller = request; inFlight = true;
      const current = () => !cancelled && own === generation && token === getToken();
      try {
        const trips = await listTrips(undefined, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]) });
        if (!current()) return;
        const trip = trips.find(t => t.status === 'active' && !knownEnded.has(t.id)) ?? null;
        if (trip?.id === activeId) { setState(s => ({ ...s, lookup: 'ready' })); return; }
        teardownSocket(); activeId = trip?.id ?? null;
        if (!trip) { setState(empty('ready')); return; }
        setState({ ...empty('ready'), trip });
        const room = io(REALTIME_URL, { auth: { token }, transports: ['websocket'] }); socket = room;
        let authenticated = false, rejected = false;
        const ownsRoom = () => !cancelled && socket === room && activeId === trip.id && getToken() === token;
        room.on('connect', () => {
          if (!ownsRoom()) return;
          authenticated = false; rejected = false;
          setState(s => ({ ...s, connectionStatus: 'connecting' }));
        });
        room.on('connection:ready', (payload: { authenticated?: unknown } | null) => {
          if (!ownsRoom() || !room.connected || payload?.authenticated !== true || rejected || authenticated) return;
          authenticated = true;
          room.emit('join:trip', { trip_id: trip.id }); setState(s => ({ ...s, connectionStatus: 'connected' }));
        });
        room.on('connection:rejected', () => {
          if (!ownsRoom()) return;
          authenticated = false; rejected = true; setState(s => ({ ...s, connectionStatus: 'rejected' })); room.disconnect();
        });
        room.on('disconnect', () => { authenticated = false; if (ownsRoom() && !rejected) setState(s => ({ ...s, connectionStatus: 'disconnected' })); });
        room.on('connect_error', () => { if (ownsRoom()) setState(s => ({ ...s, connectionStatus: 'error' })); });
        room.on('location:broadcast', (payload: LocationBroadcastPayload) => {
          if (!ownsRoom() || !authenticated || payload.trip_id !== trip.id) return;
          const position: LatLng = [payload.latitude, payload.longitude];
          const measuredAt = Date.parse(payload.timestamp);
          setState(s => ({ ...s, position, speedKmh: payload.speed_kmh, positionMeasuredAt: Number.isFinite(measuredAt) ? measuredAt : null, trail: [...s.trail, position].slice(-MAX_TRAIL_POINTS), connectionStatus: 'connected' }));
        });
      } catch { if (current()) setState(s => ({ ...s, lookup: 'error' })); }
      finally { if (own === generation) { inFlight = false; controller = null; } }
    }
    controls.current = {
      refresh: () => { void poll(true); },
      ended: id => {
        knownEnded.add(id); if (knownEnded.size > 20) knownEnded.delete(knownEnded.values().next().value!);
        if (activeId !== id) return;
        invalidate(); teardownSocket(); activeId = null; setState(empty('ready'));
      },
    };
    void poll(); const timer = setInterval(() => void poll(), ACTIVE_TRIP_POLL_MS);
    return () => { cancelled = true; invalidate(); clearInterval(timer); teardownSocket(); controls.current = null; };
  }, []);
  return { ...state, refresh, confirmEnded };
}
