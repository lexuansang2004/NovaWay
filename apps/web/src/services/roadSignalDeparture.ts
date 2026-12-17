import type { ForwardSample } from './roadForwardContact';
import type { RoadObject } from './roadObjectDetector';
import { roadBoxOverlap, type RoadImage } from './roadObjectPresentation';

interface StopSequence {
  at: number;
  signal: RoadObject;
  lead: RoadObject;
  redAt: number;
  redFrames: number;
  redGap: number;
  greenFrames: number;
  announcedAt: number | null;
  estimatedMount?: boolean;
}

export function advanceRoadDeparture(previous: StopSequence | null, frame: (RoadImage & { at: number }) | null,
  lead: ForwardSample[], stopped: boolean): StopSequence | null {
  if (!frame || !stopped || !lead.length) return null;
  if (previous?.at === frame.at) return previous;
  const signals = frame.objects.filter(object => {
    const x = (object.x + object.width / 2) / frame.width;
    return object.kind === 'traffic light' && x >= .18 && x <= .82 && object.y < frame.height * .52;
  });
  const car = lead.at(-1)!;
  if (signals.length !== 1 || car.gap > 35) return null;
  const signal = signals[0];
  const same = previous && previous.estimatedMount === car.estimatedMount &&
    frame.at - previous.at <= 900 && roadBoxOverlap(previous.signal, signal) >= .3 &&
    previous.lead.kind === car.object.kind && roadBoxOverlap(previous.lead, car.object) >= .3 ? previous : null;
  if (signal.signalColor === 'red') {
    const consecutive = same && same.at === same.redAt && same.greenFrames === 0;
    return { at: frame.at, signal, lead: car.object, redAt: frame.at,
      redFrames: Math.min(3, (consecutive ? same.redFrames : 0) + 1), redGap: car.gap, greenFrames: 0,
      announcedAt: null, estimatedMount: car.estimatedMount };
  }
  if (!same || same.redFrames < 3 || frame.at - same.redAt > 15_000) return null;
  if (signal.signalColor !== 'green') {
    return frame.at - same.at <= 900 ? { ...same, at: frame.at, signal, lead: car.object, greenFrames: 0 } : null;
  }
  const greenFrames = Math.min(3, same.greenFrames + 1);
  const pullingAway = greenFrames >= 3 && lead.length === 3 && car.gap - same.redGap >= 1.2 &&
    lead[1].gap - lead[0].gap >= .25 && lead[2].gap - lead[1].gap >= .25;
  return { ...same, at: frame.at, signal, lead: car.object, greenFrames,
    announcedAt: same.announcedAt ?? (pullingAway ? frame.at : null) };
}

export function roadDepartureAnnouncing(sequence: StopSequence | null) {
  return sequence?.announcedAt != null && sequence.signal.signalColor === 'green' &&
    sequence.at - sequence.announcedAt < 3_500;
}
