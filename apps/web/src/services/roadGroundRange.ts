export interface GroundPoint {
  x: number;
  y: number;
}

export interface GroundSetup {
  near: number;
  far: number;
  width: number;
  cameraHeight: number;
  frontOffset: number | null;
}

export interface GroundCalibration extends GroundSetup {
  projection: number[];
  maxReliableForward?: number;
  estimatedMount?: boolean;
}

const EPSILON = 1e-8;
export const MAX_GROUND_RANGE_METERS = 120;

export function validateGroundSetup(setup: GroundSetup): boolean {
  const { near, far, width, cameraHeight, frontOffset } = setup;
  return near >= 1 && far <= MAX_GROUND_RANGE_METERS && far >= near + 2 &&
    width >= 1 && width <= 10 && cameraHeight >= 0.3 && cameraHeight <= 3 &&
    (frontOffset === null || (frontOffset >= 0 && frontOffset < near));
}

// Inverse homography from normalized image points to a measured rectangle on the ground.
export function calibrateGround(points: GroundPoint[], setup: GroundSetup): GroundCalibration | null {
  if (!validateGroundSetup(setup) || points.length !== 4 ||
      points.some(({ x, y }) => !(x > 0 && x < 1 && y > 0 && y < 1))) return null;
  const [nearLeft, nearRight, farRight, farLeft] = points;
  if (nearLeft.x >= nearRight.x || farLeft.x >= farRight.x ||
      nearLeft.y <= farLeft.y || nearRight.y <= farRight.y) return null;
  const cross = points.map((point, i) => {
    const next = points[(i + 1) % 4];
    const end = points[(i + 2) % 4];
    return (next.x - point.x) * (end.y - next.y) - (next.y - point.y) * (end.x - next.x);
  });
  if (cross.some(value => value >= -0.001)) return null;

  const half = setup.width / 2;
  const rectangle = [[-half, setup.near], [half, setup.near], [half, setup.far], [-half, setup.far]];
  const rows = points.flatMap(({ x, y }, index) => {
    const [east, forward] = rectangle[index];
    return [
      [x, y, 1, 0, 0, 0, -x * east, -y * east, east],
      [0, 0, 0, x, y, 1, -x * forward, -y * forward, forward],
    ];
  });

  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < EPSILON) return null;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    rows[column] = rows[column].map(value => value / divisor);
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      rows[row] = rows[row].map((value, index) => value - rows[column][index] * factor);
    }
  }

  const projection = rows.map(row => row[8]);
  if (projection.some(value => !Number.isFinite(value)) ||
      points.some(({ x, y }) => Math.abs(projection[6] * x + projection[7] * y + 1) < EPSILON)) return null;
  const denominators = points.map(({ x, y }) => projection[6] * x + projection[7] * y + 1);
  if (denominators.some(value => Math.sign(value) !== Math.sign(denominators[0]))) return null;
  return { ...setup, projection };
}

function groundPosition(calibration: GroundCalibration, point: GroundPoint) {
  const [a, b, c, d, e, f, g, h] = calibration.projection;
  const scale = g * point.x + h * point.y + 1;
  const lateral = (a * point.x + b * point.y + c) / scale;
  const forward = (d * point.x + e * point.y + f) / scale;
  if (!Number.isFinite(lateral) || !Number.isFinite(forward) ||
      Math.abs(lateral) > calibration.width / 2 + EPSILON ||
      forward < calibration.near - EPSILON || forward > (calibration.maxReliableForward ?? calibration.far) + EPSILON) return null;
  return { lateral, forward };
}

export function roadObjectRange(calibration: GroundCalibration, point: GroundPoint) {
  const position = groundPosition(calibration, point);
  return position ? rangeAtPosition(calibration, position) : null;
}

function rangeAtPosition(calibration: GroundCalibration, { lateral, forward }: { lateral: number; forward: number }) {
  return {
    cameraMeters: Math.hypot(lateral, forward, calibration.cameraHeight),
    frontMeters: calibration.frontOffset === null ? null : Math.hypot(lateral, forward - calibration.frontOffset),
  };
}


type GroundBox = { x: number; y: number; width: number; height: number };

function boxGroundPoint(calibration: GroundCalibration | null,
  box: GroundBox,
  frame: { width: number; height: number }) {
  if (!calibration || box.x <= frame.width * 0.01 || box.y <= frame.height * 0.01 ||
      box.x + box.width >= frame.width * 0.99 || box.y + box.height >= frame.height * 0.99) return null;
  return {
    x: (box.x + box.width / 2) / frame.width,
    y: (box.y + box.height) / frame.height,
  };
}

export function groundPositionFromBox(calibration: GroundCalibration, box: GroundBox,
  frame: { width: number; height: number }) {
  const point = boxGroundPoint(calibration, box, frame);
  if (!point) return null;
  const position = groundPosition(calibration, point);
  if (!position || position.forward <= 30) return position;
  if (box.height < 16 || box.width < 10) return null;
  const uncertainty = 2 / frame.height;
  const before = groundPosition(calibration, { ...point, y: point.y - uncertainty });
  const after = groundPosition(calibration, { ...point, y: point.y + uncertainty });
  return before && after && Math.abs(before.forward - after.forward) / 2 <= position.forward * .10 ? position : null;
}

export function rangeFromBox(calibration: GroundCalibration | null, box: GroundBox,
  frame: { width: number; height: number }) {
  const position = calibration && groundPositionFromBox(calibration, box, frame);
  return calibration && position ? rangeAtPosition(calibration, position) : null;
}

const meterFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

export function formatBoxRange(range: NonNullable<ReturnType<typeof rangeFromBox>>) {
  const camera = 'Cam ≈ ' + meterFormat.format(range.cameraMeters) + ' m';
  return range.frontMeters === null ? camera : camera + ' · Đầu xe ≈ ' + meterFormat.format(range.frontMeters) + ' m';
}
