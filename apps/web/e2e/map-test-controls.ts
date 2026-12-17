import { expect, type Page } from '@playwright/test';

export async function openJourneyInformation(page: Page) {
  const details = page.getByTestId('journey-information');
  await expect(details).toBeVisible();
  if (await details.getAttribute('open') === null) {
    await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
  }
  await expect(page.getByTestId('journey-information-panel')).toBeVisible();
}
export async function closeJourneyInformation(page: Page) {
  const panel = page.getByTestId('journey-information-panel');
  if (await panel.isVisible()) {
    const close = panel.getByRole('button', { name: 'Đóng thông tin chuyến đi', exact: true });
    if (await close.isVisible()) await close.click();
    else await page.getByLabel('Thông tin chuyến đi', { exact: true }).click();
  }
  await expect(panel).toBeHidden();
}
export async function openMapDetails(page: Page) {
  const details = page.getByTestId('map-details');
  await expect(details).toBeVisible();
  if (await details.getAttribute('open') === null) {
    await details.locator('summary').click();
  }
  await expect(page.getByTestId('map-details-panel')).toBeVisible();
}
export async function closeMapDetails(page: Page) {
  const panel = page.getByTestId('map-details-panel');
  const close = panel.getByRole('button', { name: 'Đóng chi tiết bản đồ', exact: true });
  if (await close.isVisible()) await close.click();
  else await page.getByTestId('map-details').locator('summary').click();
  await expect(panel).toBeHidden();
}
