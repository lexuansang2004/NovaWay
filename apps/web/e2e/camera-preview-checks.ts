import { expect, type Page } from '@playwright/test';

// Four synthetic quadrants, never a person's camera or face.
export async function expectOriginalFrame(page: Page, encoded: string) {
  const colors = await page.evaluate(async data => {
    const image = new Image(); image.src = 'data:image/jpeg;base64,' + data; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    try {
      ctx.drawImage(image, 0, 0);
      return [[.25, .25], [.75, .25], [.25, .75], [.75, .75]].map(([x, y]) =>
        Array.from(ctx.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data).slice(0, 3));
    } finally { ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.width = 0; canvas.height = 0; image.src = ''; }
  }, encoded);
  const expected = [[255, 0, 0], [0, 0, 255], [0, 255, 0], [255, 255, 0]];
  colors.forEach((rgb, i) => rgb.forEach((channel, c) => expect(Math.abs(channel - expected[i][c])).toBeLessThan(12)));
}
