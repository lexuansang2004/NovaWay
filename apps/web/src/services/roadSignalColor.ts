export type RoadSignalColor = 'red' | 'green';

// Read the illuminated end of a visible horizontal or vertical signal housing.
export function classifyRoadSignal(data: Uint8ClampedArray, width: number, height: number, horizontal: boolean): RoadSignalColor | undefined {
  let red = 0, green = 0, inconsistent = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const offset = (y * width + x) * 4;
      const r = data[offset], g = data[offset + 1], b = data[offset + 2];
      const along = horizontal ? x / width : y / height;
      const across = horizontal ? y / height : x / width;
      if (across < .12 || across > .88) continue;
      if (r > 150 && r > g * 1.45 && r > b * 1.4) {
        if (along < .45) red++;
        else inconsistent++;
      } else if (g > 140 && g > r * 1.35 && g > b * 1.12) {
        if (along > .55) green++;
        else inconsistent++;
      }
    }
  }
  const minimum = Math.max(8, Math.round(width * height * .025));
  if (red >= minimum && red <= width * height * .22 && red > (green + inconsistent) * 3) return 'red';
  if (green >= minimum && green <= width * height * .22 && green > (red + inconsistent) * 3) return 'green';
  return undefined;
}

export function readRoadSignal(context: CanvasRenderingContext2D, video: HTMLVideoElement,
  box: { x: number; y: number; width: number; height: number }) {
  const { x, y, width, height } = box;
  const horizontal = width > height;
  if (Math.min(width, height) < 7 || Math.max(width, height) / Math.min(width, height) < 1.45 ||
      x < 1 || y < 1 || x + width > video.videoWidth - 1 || y + height > video.videoHeight - 1) return undefined;
  const cropWidth = horizontal ? 48 : 24, cropHeight = horizontal ? 24 : 48;
  try {
    context.drawImage(video, x, y, width, height, 0, 0, cropWidth, cropHeight);
    return classifyRoadSignal(context.getImageData(0, 0, cropWidth, cropHeight).data, cropWidth, cropHeight, horizontal);
  } catch {
    return undefined;
  }
}
