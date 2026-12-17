import type { JourneyRangeProfile } from '@novaway/shared-types';

const validDepth = (n: number) => Number.isInteger(n) && n >= 160 && n <= 4096;

export function readJourneyRangeProfile(value: unknown): JourneyRangeProfile | undefined {
  if (value === undefined) return undefined;
  const profile = value as JourneyRangeProfile;
  if (!profile || typeof profile !== 'object' ||
      typeof profile.camera_hash !== 'string' || !/^[0-9a-f]{64}$/.test(profile.camera_hash) ||
      !validDepth(profile.frame_width) || !validDepth(profile.frame_height) ||
      ![0, 90, 180, 270].includes(profile.screen_angle) ||
      !(profile.zoom === null || (Number.isFinite(profile.zoom) && profile.zoom >= 1 && profile.zoom <= 30)) ||
      !Number.isFinite(profile.beta) || Math.abs(profile.beta) > 180 ||
      !Number.isFinite(profile.gamma) || Math.abs(profile.gamma) > 90 ||
      !Array.isArray(profile.corners) || profile.corners.length !== 4 ||
      !profile.corners.every(point => point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
        point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1)) return undefined;
  const ground = profile.ground;
  if (!ground || ![ground.near, ground.far, ground.width, ground.cameraHeight, ground.frontOffset].every(Number.isFinite) ||
      ground.near < 1 || ground.far > 120 || ground.far < ground.near + 2 ||
      ground.width < 1 || ground.width > 10 || ground.cameraHeight < 0.3 || ground.cameraHeight > 3 ||
      ground.frontOffset < 0 || ground.frontOffset >= ground.near) return undefined;
  return {
    camera_hash: profile.camera_hash, frame_width: profile.frame_width, frame_height: profile.frame_height,
    screen_angle: profile.screen_angle, zoom: profile.zoom, beta: profile.beta, gamma: profile.gamma,
    ground: { near: ground.near, far: ground.far, width: ground.width, cameraHeight: ground.cameraHeight,
      frontOffset: ground.frontOffset },
    corners: profile.corners.map(({ x, y }) => ({ x, y })),
  };
}
