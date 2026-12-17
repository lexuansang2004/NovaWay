const neutral = [233, 240, 248] as const;

// Legacy captured photos were flattened on this color. Remove only matching
// pixels connected to an outside edge so details inside the vehicle remain.
export function clearVehiclePhotoMatte(pixels: Uint8ClampedArray, width: number, height: number): number {
  const queue = new Uint32Array(width * height);
  let end = 0;
  const enqueue = (index: number) => {
    const pixel = index * 4;
    if (!pixels[pixel + 3]) return;
    const distance = neutral.reduce((sum, channel, offset) => sum + (channel - pixels[pixel + offset]) ** 2, 0);
    if (distance > 450) return;
    pixels[pixel + 3] = 0;
    queue[end++] = index;
  };
  for (let x = 0; x < width; x++) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    enqueue(y * width);
    enqueue(y * width + width - 1);
  }
  for (let start = 0; start < end; start++) {
    const index = queue[start];
    const x = index % width;
    if (x > 0) enqueue(index - 1);
    if (x + 1 < width) enqueue(index + 1);
    if (index >= width) enqueue(index - width);
    if (index + width < queue.length) enqueue(index + width);
  }
  return end;
}

export async function transparentVehiclePhoto(source: string): Promise<string> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Vehicle photo could not be decoded'));
    image.src = source;
  });
  const limit = 480;
  const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return source;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const removed = clearVehiclePhotoMatte(imageData.data, canvas.width, canvas.height);
  if (!removed || removed > canvas.width * canvas.height * 0.95) return source;
  context.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
