import { useMemo } from 'react';
import type { JourneyVehiclePhoto } from '@novaway/shared-types';

type Point = [x: number, height: number, depth: number];
type Face = { vertices: Point[]; fill: string };
type Hull = [left: number, right: number, floor: number, roof: number, front: number, rear: number];

function body(faces: Face[], [l, r, b, t, f, d]: Hull, taper: number, color: string, roof = color) {
  const bottom: Point[] = [[l, b, f], [r, b, f], [r, b, d], [l, b, d]];
  const top: Point[] = [[l + taper, t, f + taper], [r - taper, t, f + taper],
    [r - taper, t, d - taper], [l + taper, t, d - taper]];
  faces.push({ vertices: top, fill: roof });
  const shades = [88, 71, 74, 79];
  bottom.forEach((vertex, i) => {
    const j = (i + 1) % 4;
    faces.push({ vertices: [vertex, bottom[j], top[j], top[i]], fill: color.startsWith('#') && color.length === 7
      ? color + shades[i].toString(16) : color });
  });
}

function wheel(faces: Face[], x: number, z: number, radius: number, thickness: number) {
  const circle = (edge: number): Point[] => Array.from({ length: 10 }, (_, i) => {
    const angle = i * Math.PI / 5;
    return [edge, radius * (1 + Math.sin(angle)), z + radius * Math.cos(angle)];
  });
  const left = circle(x - thickness / 2);
  const right = circle(x + thickness / 2);
  faces.push({ vertices: left, fill: '#2e3b49' }, { vertices: right, fill: '#2e3b49' });
  left.forEach((point, i) => {
    const j = (i + 1) % left.length;
    faces.push({ vertices: [point, left[j], right[j], right[i]], fill: i < 5 ? '#415162' : '#152332' });
  });
}

const ratio = (value: number | undefined, length: number, fallback: number, min: number, max: number) =>
  value ? Math.max(min, Math.min(max, value / length)) : fallback;

function build(vehicle: JourneyVehiclePhoto): Face[] {
  const { road_profile: profile, vehicle_type: type } = vehicle;
  const bike = type === 'motorbike' || (!type && (profile?.width_mm ?? 1000) < 850);
  const color = /^#[0-9a-f]{6}$/i.test(profile?.color_hex ?? '') ? profile!.color_hex! : '#56cce0';
  const length = profile?.length_mm ?? (bike ? 1850 : 4300);
  const width = 90 * ratio(profile?.width_mm, length, bike ? .35 : .42, .23, .58);
  const height = 90 * ratio(profile?.height_mm, length, bike ? .57 : .40, .28, .68);
  const half = width / 2;
  const faces: Face[] = [];
  if (bike) {
    wheel(faces, 0, -30, 10, 6);
    wheel(faces, 0, 29, 10, 7);
    body(faces, [-half * .62, half * .62, 10, height * .63, -28, 28], 3, color);
    body(faces, [-half * .51, half * .51, height * .55, height * .75, -6, 34], 3, '#223548');
    body(faces, [-half * .48, half * .48, 17, height * .91, -35, -12], 3, color);
    body(faces, [-half, half, height * .87, height * .94, -23, -15], 0, '#31485a');
    body(faces, [-half * .54, half * .54, height * .64, height * .73, -36, -29], 0, '#d5f8ff');
    return faces;
  }

  const vf3 = profile?.catalog_id === 'vinfast-vf3' || /\bvf\s*3\b/i.test(vehicle.brand_model ?? '');
  const base = height * (vf3 ? .61 : .53);
  for (const side of [-1, 1]) {
    wheel(faces, side * (half - 1), -28, 9, 6);
    wheel(faces, side * (half - 1), 28, 9, 6);
  }
  body(faces, [-half, half, 7, base, -45, 45], vf3 ? 2 : 4, color);
  body(faces, [-half * .84, half * .84, base - .2, height * .96, vf3 ? -20 : -16, vf3 ? 39 : 28],
    vf3 ? 3 : 7, '#243d52', color);
  body(faces, [-half * .7, half * .7, base * .70, base * .83, -45.4, -43], 0, '#c9f7ff');
  body(faces, [-half * .7, half * .7, base * .63, base * .78, 43, 45.4], 0, '#e56d72');
  return faces;
}

export function RoadVehicleModel({ vehicle, heading }: { vehicle: JourneyVehiclePhoto; heading: number }) {
  const faces = useMemo(() => build(vehicle), [vehicle]);
  const angle = (Number.isFinite(heading) ? heading : 0) * Math.PI / 180;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const projected = faces.map(face => {
    let depth = 0;
    const points = face.vertices.map(([x, height, z]) => {
      const rz = x * sin + z * cos;
      depth += rz + height * .78;
      return [70 + (x * cos - z * sin), 57 + (rz * .64 - height * .70)].join(',');
    }).join(' ');
    return { points, depth: depth / face.vertices.length, fill: face.fill };
  }).sort((a, b) => a.depth - b.depth);
  return <svg viewBox="0 0 140 94" role="img" aria-label={(vehicle.brand_model || 'Xe trong chuyến') + ' · Mô hình 3D minh họa'}
    className="road-scan-vehicle-model" data-testid="road-vehicle-model" data-heading={heading}>
    <ellipse cx="70" cy="61" rx="36" ry="18" fill="#0b213c" opacity=".24" />
    {projected.map(({ points, fill }, i) => <polygon key={i} points={points} fill={fill} stroke="#182e41" strokeWidth=".36" />)}
  </svg>;
}
