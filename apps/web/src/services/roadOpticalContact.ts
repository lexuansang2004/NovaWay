import { isRoadVehicle, roadBoxOverlap, type RoadImage } from './roadObjectPresentation';
import type { RoadObject } from './roadObjectDetector';
import type { RoadOrientation } from './roadHeading';

type OpticalFrame = RoadImage & { at: number };
interface OpticalSample {
  at: number;
  object: RoadObject;
  width: number;
  height: number;
  heading: number;
  beta: number;
  gamma: number;
}

function angleGap(a: number, b: number) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

function center(object: RoadObject, imageWidth: number) {
  return (object.x + object.width / 2) / imageWidth;
}

function inPath(object: RoadObject, imageWidth: number) {
  return Math.abs(center(object, imageWidth) - .5) <= .18 &&
    object.x <= imageWidth * .56 && object.x + object.width >= imageWidth * .44;
}

function clearBox(object: RoadObject, frame: OpticalFrame) {
  return isRoadVehicle(object) && object.width >= Math.max(16, frame.width * .035) &&
    object.height >= Math.max(16, frame.height * .025) &&
    object.x > frame.width * .01 && object.y > frame.height * .01 &&
    object.x + object.width < frame.width * .99 && object.y + object.height < frame.height * .99 &&
    inPath(object, frame.width);
}

export function advanceOpticalTrack(previous: OpticalSample[], frame: OpticalFrame | null,
  heading: number | null, orientation: RoadOrientation | null): OpticalSample[] {
  if (!frame || heading === null || !orientation) return [];
  const last = previous.at(-1);
  if (last?.at === frame.at) return previous;
  const candidates = frame.objects.filter(object => clearBox(object, frame));
  if (!candidates.length) return [];
  const elapsed = last ? frame.at - last.at : Infinity;
  const continueTrack = last && elapsed >= 250 && elapsed <= 1100 &&
    last.width === frame.width && last.height === frame.height &&
    angleGap(last.heading, heading) <= 7 && angleGap(last.beta, orientation.beta) <= 3 &&
    angleGap(last.gamma, orientation.gamma) <= 3;
  const ranked = candidates.map(object => ({
    object,
    overlap: continueTrack && object.kind === last.object.kind ? roadBoxOverlap(last.object, object) : 0,
  })).sort((a, b) => b.overlap - a.overlap);
  const [best, second] = ranked;
  const matched = continueTrack && best.overlap >= .3 &&
    (!second || best.overlap - second.overlap >= .2) &&
    Math.abs(center(best.object, frame.width) - center(last.object, frame.width)) <= .06;
  // Do not associate a new target in a crowded or ambiguous forward corridor.
  if (!matched && candidates.length > 1) return [];
  const next = { at: frame.at, object: best.object, width: frame.width, height: frame.height,
    heading, beta: orientation.beta, gamma: orientation.gamma };
  return matched ? [...previous.slice(-4), next] : [next];
}

export function opticalForwardReading(samples: OpticalSample[]) {
  const last = samples.at(-1);
  if (!last || samples.length < 3) return null;
  const first = samples[0];
  const span = (last.at - first.at) / 1000;
  if (span < .8 || span > 4.4 || angleGap(first.heading, last.heading) > 10 ||
      angleGap(first.beta, last.beta) > 4 || angleGap(first.gamma, last.gamma) > 4 ||
      Math.abs(center(first.object, first.width) - center(last.object, last.width)) > .075 ||
      last.object.width / first.object.width < 1.05 || last.object.height / first.object.height < 1.05) return null;

  // Under near-frontal rigid motion, inverse apparent scale is proportional to optical depth.
  const aspect = first.object.width / first.object.height;
  const scale = Math.sqrt(first.object.width * first.object.height);
  const values = samples.map(({ at, object }) => ({
    t: (at - first.at) / 1000,
    inverse: scale / Math.sqrt(object.width * object.height),
    aspect: object.width / object.height,
  }));
  if (values.some(value => Math.abs(value.aspect / aspect - 1) > .22)) return null;
  const final = values[values.length - 1].inverse;
  if (final > .91 || values[values.length - 2].inverse - final < .008) return null;
  const meanT = values.reduce((sum, value) => sum + value.t, 0) / values.length;
  const meanY = values.reduce((sum, value) => sum + value.inverse, 0) / values.length;
  const varianceT = values.reduce((sum, value) => sum + (value.t - meanT) ** 2, 0);
  const slope = values.reduce((sum, value) => sum + (value.t - meanT) * (value.inverse - meanY), 0) / varianceT;
  if (!(slope < 0)) return null;
  const varianceY = values.reduce((sum, value) => sum + (value.inverse - meanY) ** 2, 0);
  const residual = values.reduce((sum, value) => sum + (value.inverse - meanY - slope * (value.t - meanT)) ** 2, 0);
  const seconds = final / -slope;
  if (varianceY <= 0 || 1 - residual / varianceY < .8 || seconds <= 0 || seconds > 30) return null;
  return { object: last.object, contact: { seconds } };
}

// Display only. A target may start closing after a period of constant range.
// Require a consistent recent trend on the same track, never extrapolate a lost box.
export function recentOpticalReading(samples: OpticalSample[]) {
  if (samples.length < 4) return null;
  for (const size of [4, 3]) {
    const tail = samples.slice(-size);
    if (tail.some((s, i) => i > 0 && (s.object.width <= tail[i-1].object.width ||
        s.object.height <= tail[i-1].object.height))) continue;
    const reading = opticalForwardReading(tail);
    if (reading) return reading;
  }
  return null;
}
