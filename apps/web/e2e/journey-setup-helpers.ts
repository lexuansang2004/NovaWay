import { expect, type Page } from '@playwright/test';

export async function finishInitialSetup(page: Page) {
  await expect(page).toHaveURL(/\/(?:setup|dashboard)$/);
  if (new URL(page.url()).pathname === '/setup') {
    await page.getByRole('link', { name: 'Để sau', exact: true }).click();
  }
  await expect(page).toHaveURL(/\/dashboard$/);
}
