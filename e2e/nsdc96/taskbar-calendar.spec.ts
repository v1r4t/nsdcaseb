import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// The taskbar clock opens a traditional month calendar above the tray. These
// specs cover opening, month navigation, Today and Escape focus restoration.

async function openCalendar(page: Page) {
  await page.goto('/');
  await passLogonIfShown(page);
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  const clock = page.getByRole('button', { name: /^Open calendar,/ });
  await clock.click();
  const dialog = page.getByRole('dialog', { name: 'Calendar' });
  await expect(dialog).toBeVisible();
  return { clock, dialog };
}

test('taskbar clock opens a month calendar and navigates months', async ({ page }) => {
  const { clock, dialog } = await openCalendar(page);

  await expect(clock).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  await expect(clock).toHaveAttribute('aria-controls', 'calendar-flyout');

  const heading = dialog.getByRole('heading', { level: 2 });
  await expect(heading).toBeVisible();
  const currentMonth = ((await heading.textContent()) ?? '').trim();
  expect(currentMonth).toMatch(/^[A-Z][a-z]+ \d{4}$/);

  await dialog.getByRole('button', { name: 'Next month' }).click();
  await expect(heading).not.toHaveText(currentMonth);

  await dialog.getByRole('button', { name: 'Today' }).click();
  await expect(heading).toHaveText(currentMonth);
});

test('Escape closes the calendar and returns focus to the clock button', async ({ page }) => {
  const { clock, dialog } = await openCalendar(page);

  await dialog.getByRole('button', { name: 'Next month' }).click();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await expect(clock).toBeFocused();
});
