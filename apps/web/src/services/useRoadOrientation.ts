import { useEffect, useState } from 'react';
import { readRoadOrientation, type RoadOrientation } from './roadHeading';

type OrientationPermission = typeof DeviceOrientationEvent & {
  requestPermission?: (absolute?: boolean) => Promise<'granted' | 'denied'>;
};

export function roadScreenAngle() {
  const display = screen.orientation;
  const legacyAngle = typeof window.orientation === 'number' ? window.orientation : null;
  if (!display) return legacyAngle ?? 0;
  // Some mobile WebKit contexts report the host display's rotation instead of the phone's.
  const portrait = display.type.startsWith('portrait');
  if (legacyAngle !== null && portrait !== (display.angle % 180 === 0)) return legacyAngle;
  return display.angle;
}

export function useRoadOrientation(active: boolean) {
  const [orientation, setOrientation] = useState<RoadOrientation | null>(null);
  const [permissionNotice, setPermissionNotice] = useState('');
  const [screenAngle, setScreenAngle] = useState(roadScreenAngle);
  const api = window.DeviceOrientationEvent as OrientationPermission | undefined;

  useEffect(() => {
    if (!active) return;
    const read = (event: DeviceOrientationEvent) => {
      const next = readRoadOrientation(event, roadScreenAngle(), Date.now());
      if (!next) return;
      setOrientation(previous => {
        if (previous?.heading?.source === 'absolute' && !event.absolute && next.at - previous.at < 1000) {
          return previous;
        }
        return next.at - (previous?.at ?? 0) < 120 ? previous : next;
      });
    };
    const displayChanged = () => {
      setScreenAngle(roadScreenAngle());
      setOrientation(null);
    };
    window.addEventListener('deviceorientation', read);
    window.addEventListener('deviceorientationabsolute', read);
    window.addEventListener('orientationchange', displayChanged);
    screen.orientation?.addEventListener('change', displayChanged);
    displayChanged();
    return () => {
      window.removeEventListener('deviceorientation', read);
      window.removeEventListener('deviceorientationabsolute', read);
      window.removeEventListener('orientationchange', displayChanged);
      screen.orientation?.removeEventListener('change', displayChanged);
    };
  }, [active]);

  async function enableCompass() {
    try {
      if (!api) {
        setPermissionNotice('Thiết bị chưa cung cấp la bàn');
        return;
      }
      const permission = await api.requestPermission?.(true);
      setPermissionNotice(permission === 'denied' ? 'La bàn chưa được cấp quyền' : '');
    } catch {
      setPermissionNotice('Không truy cập được la bàn');
    }
  }

  return { orientation: active ? orientation : null, screenAngle, enableCompass, permissionNotice,
    permissionNeeded: typeof api?.requestPermission === 'function' };
}

