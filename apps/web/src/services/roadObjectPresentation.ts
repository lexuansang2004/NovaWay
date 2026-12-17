import type { RoadObject, RoadObjectKind } from './roadObjectDetector';
import { rangeFromBox, type GroundCalibration } from './roadGroundRange';

export const roadGroups = {
  people: { label: 'Người', color: '#ffd685' },
  vehicles: { label: 'Xe', color: '#74dcfa' },
  animals: { label: 'Động vật', color: '#9de8b7' },
  obstacles: { label: 'Đồ vật', color: '#ffbc8c' },
  signs: { label: 'Biển và đèn', color: '#fff07c' },
};

const groups: Record<RoadObjectKind, keyof typeof roadGroups> = {
  person: 'people', bicycle: 'vehicles', motorcycle: 'vehicles', car: 'vehicles', bus: 'vehicles',
  truck: 'vehicles', dog: 'animals', cat: 'animals', chair: 'obstacles', bench: 'obstacles',
  'potted plant': 'obstacles', backpack: 'obstacles', suitcase: 'obstacles', 'fire hydrant': 'obstacles',
  'stop sign': 'signs', 'traffic light': 'signs',
};

export interface RoadImage {
  width: number;
  height: number;
  objects: RoadObject[];
}

export const isRoadVehicle = (object: RoadObject) => groups[object.kind] === 'vehicles';
export const ROAD_RED_METERS = 50;
export function roadVehicleBand(meters: number | null | undefined) {
  if (meters == null || !Number.isFinite(meters) || meters <= 0 || meters > 100) return null;
  return meters <= ROAD_RED_METERS ? 'red' : 'yellow';
}

export function roadBoxOverlap(a: RoadObject, b: RoadObject) {
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  const common = width * height;
  return common / (a.width * a.height + b.width * b.height - common);
}

export function roadObjectCount(frame: RoadImage) {
  const distinct: RoadObject[] = [];
  for (const object of frame.objects) {
    if (groups[object.kind] === 'signs') continue;
    if (!distinct.some(previous => previous.kind === object.kind && roadBoxOverlap(previous, object) >= 0.6)) {
      distinct.push(object);
    }
  }
  return distinct.length;
}

export function visibleRoadItems(frame: RoadImage, ground: GroundCalibration | null, target?: RoadObject) {
  const ordered = frame.objects.map(object => {
    const group = groups[object.kind];
    const center = (object.x + object.width / 2) / frame.width;
    const estimate = group === 'signs' ? null : rangeFromBox(ground, object, frame);
    const distanceBand = group === 'vehicles' ? roadVehicleBand(estimate?.cameraMeters) : null;
    return { object, group, center, estimate,
      band: ground?.estimatedMount ? null : distanceBand,
      trialBand: ground?.estimatedMount ? distanceBand : null };
  }).sort((a, b) => {
    const sign = Number(b.group === 'signs') - Number(a.group === 'signs');
    if (sign) return sign;
    const tracked = Number(b.object === target) - Number(a.object === target);
    if (tracked) return tracked;
    const measuredVehicles = Number(!!(b.band || b.trialBand)) - Number(!!(a.band || a.trialBand));
    if (measuredVehicles) return measuredVehicles;
    const centered = Number(Math.abs(a.center - .5) > .23) - Number(Math.abs(b.center - .5) > .23);
    if (centered) return centered;
    if (a.estimate && b.estimate) return a.estimate.cameraMeters - b.estimate.cameraMeters;
    return (b.object.y + b.object.height) - (a.object.y + a.object.height);
  });
  const sign = ordered.find(item => item.group === 'signs');
  const other = ordered.filter(item => item.group !== 'signs');
  const featured = other.slice(0, sign ? 2 : 3);
  const selected = [...featured, ...other.slice(featured.length).filter(item => item.band || item.trialBand)];
  return sign ? [sign, ...selected] : selected;
}

