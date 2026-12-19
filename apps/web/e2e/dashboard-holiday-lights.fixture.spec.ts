import { expect, test } from '@playwright/test';
import { fixture } from './navigation-fixture';

test('holiday lights fit a narrow phone and link to trip preparation without starting a trip', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00+07:00'));
  const { requests } = await fixture(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Chuyến đi mùa lễ' })).toBeVisible();
  await expect(page.getByTestId('dashboard-holiday-lights')).toHaveAttribute('aria-hidden', 'true');
  const shortcuts = page.getByRole('navigation', { name: 'Truy cập nhanh' });
  await expect(shortcuts.getByRole('link', { name: 'Phương tiện' })).toHaveAttribute('href', '/vehicles');
  await expect(shortcuts.getByRole('link', { name: 'Lịch sử' })).toHaveAttribute('href', '/trip-history');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const action = page.getByRole('button', { name: 'Bắt đầu chuyến đi' });
  expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await action.click();
  await expect(page).toHaveURL(/\/start-trip\?start=1$/);
  expect(requests.some(call => /\/trips\/start/.test(call.path))).toBe(false);
});

test('the decoration is mobile only and ends at midnight in Vietnam', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.clock.setFixedTime(new Date('2026-12-31T23:59:59+07:00'));
  await fixture(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Chuyến đi', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByTestId('dashboard-holiday-lights')).toBeHidden();
  await page.setViewportSize({ width: 430, height: 860 });
  await expect(page.getByTestId('dashboard-holiday-lights')).toBeVisible();
  await page.clock.setFixedTime(new Date('2027-01-01T00:00:00+07:00'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chuyến đi', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByTestId('dashboard-holiday-lights')).toHaveCount(0);
});
