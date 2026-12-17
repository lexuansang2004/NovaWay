import { useEffect, useState, type RefObject } from 'react';
import { roadCameraHash, type RoadCapture } from './roadRangeProfile';

export function useRoadCapture(enabled: boolean, video: RefObject<HTMLVideoElement | null>) {
  const [capture, setCapture] = useState<RoadCapture | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let device = '';
    let hash = '';
    const track = (video.current?.srcObject as MediaStream | null)?.getVideoTracks()[0];
    const update = () => {
      const element = video.current;
      const settings = track?.getSettings() as (MediaTrackSettings & { zoom?: number }) | undefined;
      if (!element?.videoWidth || !element.videoHeight || !settings?.deviceId || track?.muted ||
          track?.readyState !== 'live' || element.paused) {
        setCapture(null);
        return;
      }
      if (settings.deviceId !== device) {
        device = settings.deviceId;
        hash = '';
        setCapture(null);
        const snapshot = device;
        void roadCameraHash(snapshot).then(value => {
          if (disposed || snapshot !== device) return;
          hash = value;
          update();
        }).catch(() => {});
        return;
      }
      if (!hash) return;
      const width = element.videoWidth, height = element.videoHeight, zoom = settings.zoom ?? null;
      setCapture(previous => previous?.hash === hash && previous.width === width &&
        previous.height === height && previous.zoom === zoom ? previous : { hash, width, height, zoom });
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      setCapture(null);
    };
  }, [enabled, video]);
  return enabled ? capture : null;
}

