import { useEffect, useMemo, useState } from 'react';
import type { GroundCalibration } from './roadGroundRange';
import type { RoadVehicleProfile } from '@novaway/shared-types';
import type { RoadImage } from './roadObjectPresentation';
import type { MotionSample } from './deviceMotion';
import { appendForwardSample, forwardSample, stableForwardReading, type ForwardSample } from './roadForwardContact';
import { ROAD_FRAME_FRESH_MS } from './roadCameraWarning';
import type { RoadOrientation } from './roadHeading';
import { advanceOpticalTrack, opticalForwardReading, recentOpticalReading } from './roadOpticalContact';

type TtcReadiness = 'calibration' | 'vehicle' | 'camera' | 'gps' | 'slow' | 'heading' |
  'target' | 'tracking' | 'closing' | 'ready';

export function useRoadForwardCue(frame: (RoadImage & { at: number }) | null, ground: GroundCalibration | null,
  profile: RoadVehicleProfile | null | undefined, motion: MotionSample | null, now: number,
  orientation: RoadOrientation | null, cameraHeading: number | null) {
  const [history, setHistory] = useState<ForwardSample[]>([]);
  const [opticalHistory, setOpticalHistory] = useState<ReturnType<typeof advanceOpticalTrack>>([]);
  const measured = motion?.speedSource === 'gps' && !motion.discontinuity && motion.speedKmh !== null &&
    motion.fix.accuracy <= 20 && now >= motion.fix.timestamp && now - motion.fix.timestamp < 2500;
  const stopped = measured && motion.speedKmh! <= 1 && cameraHeading !== null;
  const moving = measured && motion.speedKmh! >= 5 && motion.heading.degrees !== null;
  const heading = stopped ? cameraHeading : moving ? motion.heading.degrees : null;
  const sample = useMemo(() => {
    if (!frame || !ground || !profile || heading === null || !orientation) return null;
    const point = forwardSample(frame, ground, profile, frame.at, heading, stopped);
    return point ? { ...point, tilt: { beta: orientation.beta, gamma: orientation.gamma } } : null;
  }, [frame, ground, profile, heading, stopped, orientation]);
  const next = history.at(-1)?.at === sample?.at ? history : appendForwardSample(history, sample);
  useEffect(() => {
    setHistory(previous => {
      if (!sample) return previous.length ? [] : previous;
      if (previous.at(-1)?.at === sample.at) return previous;
      return appendForwardSample(previous, sample);
    });
  }, [sample]);
  const fresh = !!frame && performance.now() - frame.at <= ROAD_FRAME_FRESH_MS;
  const forward = fresh && sample && profile?.width_mm ? stableForwardReading(next, profile.width_mm) : null;
  const opticalFrame = fresh && moving && ground?.estimatedMount ? frame : null;
  const nextOptical = advanceOpticalTrack(opticalHistory, opticalFrame, heading, orientation);
  useEffect(() => {
    setOpticalHistory(previous => {
      const next = advanceOpticalTrack(previous, opticalFrame, heading, orientation);
      return next.length || previous.length ? next : previous;
    });
  }, [opticalFrame, heading, orientation]);
  const optical = opticalFrame ? opticalForwardReading(nextOptical) : null;
  const recent = opticalFrame && !optical && !forward?.contact ? recentOpticalReading(nextOptical) : null;
  let readiness: TtcReadiness;
  if (!ground) readiness = 'calibration';
  else if (!profile?.geometry_confirmed || !profile.width_mm) readiness = 'vehicle';
  else if (!fresh) readiness = 'camera';
  else if (!measured) readiness = 'gps';
  else if (motion.speedKmh! > 1 && motion.speedKmh! < 5) readiness = 'slow';
  else if (heading === null) readiness = 'heading';
  else if (optical || recent) readiness = 'ready';
  else if (nextOptical.length) readiness = nextOptical.length < 3 ? 'tracking' : 'closing';
  else if (!sample) readiness = 'target';
  else if (!forward) readiness = 'tracking';
  else readiness = forward.contact ? 'ready' : 'closing';
  return {
    forward,
    optical,
    recent,
    readiness,
    stopped,
    moving,
    lead: fresh && stopped && sample ? next : [],
  };
}

