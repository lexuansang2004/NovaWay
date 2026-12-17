import { useEffect, useState, type RefObject } from 'react';
import type { RoadObject, RoadObjectDetector } from './roadObjectDetector';
import { ROAD_FRAME_FRESH_MS } from './roadCameraWarning';

interface ScanFrame {
  at: number;
  width: number;
  height: number;
  objects: RoadObject[];
}

type ScanStatus = 'loading' | 'waiting' | 'running' | 'unavailable';

export function useRoadObjectScan(enabled: boolean, video: RefObject<HTMLVideoElement | null>) {
  const [status, setStatus] = useState<ScanStatus>('loading');
  const [frame, setFrame] = useState<ScanFrame | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let detector: RoadObjectDetector | undefined;
    let timer: number | undefined;
    let frameExpiry: number | undefined;
    let lastTime = -1;
    let lastFrameAt = 0;

    function stop() {
      window.clearInterval(timer);
      window.clearTimeout(frameExpiry);
      detector?.close();
      detector = undefined;
    }

    function unavailable() {
      if (cancelled) return;
      stop();
      setFrame(null);
      setStatus('unavailable');
    }

    function scan() {
      const element = video.current;
      const now = performance.now();
      const track = (element?.srcObject as MediaStream | null)?.getVideoTracks()[0];
      if (!element || !detector || document.hidden || !track || track.muted || track.readyState !== 'live' ||
          element.paused || element.readyState < 2 || !element.videoWidth || !element.videoHeight ||
          (element.currentTime === lastTime && now - lastFrameAt > 1_500)) {
        setFrame(null);
        setStatus('waiting');
        return;
      }
      if (element.currentTime === lastTime) return;
      lastTime = element.currentTime;
      lastFrameAt = now;
      try {
        const objects = detector.detect(element, now);
        window.clearTimeout(frameExpiry);
        if (performance.now() - now >= ROAD_FRAME_FRESH_MS) {
          setFrame(null);
          return;
        }
        setFrame({ at: now, width: element.videoWidth, height: element.videoHeight, objects });
        frameExpiry = window.setTimeout(() => {
          setFrame(current => current?.at === now ? null : current);
        }, ROAD_FRAME_FRESH_MS - (performance.now() - now));
        setStatus('running');
      } catch {
        unavailable();
      }
    }

    async function start() {
      const { openRoadObjectDetector } = await import('./roadObjectDetector');
      if (cancelled) return;
      const reader = await openRoadObjectDetector();
      if (cancelled) {
        reader.close();
        return;
      }
      detector = reader;
      timer = window.setInterval(scan, 500);
      scan();
    }

    setStatus('loading');
    setFrame(null);
    void start().catch(unavailable);
    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled, video]);

  return { status, frame: enabled ? frame : null };
}

