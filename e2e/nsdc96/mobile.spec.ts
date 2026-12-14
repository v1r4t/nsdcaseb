import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Real-phone viewport: hasTouch enables tap(), and 390px puts the desktop in
// its compact mode, where a tap opens a row/tile instead of only selecting it.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page must not scroll horizontally at 390px').toBeLessThanOrEqual(1);
}

test('390px: tapping an event row opens the Event window', async ({ page }) => {
  await page.goto('/registrations');
  await passLogonIfShown(page);

  const events = page.getByRole('region', { name: 'Events' });
  const row = events
    .getByRole('row')
    .filter({ hasText: '[E2E] Open Workshop (required question)' });
  await expect(row).toBeVisible();

  await row.tap();

  const event = page.getByRole('region', { name: 'Event' });
  await expect(event).toBeVisible();
  await expect(
    event.getByRole('heading', { name: '[E2E] Open Workshop (required question)', level: 1 }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('390px: tapping a project tile opens the Project window', async ({ page }) => {
  await page.goto('/projects');
  await passLogonIfShown(page);

  const projects = page.getByRole('region', { name: 'Projects' });
  const tile = projects.getByRole('button').filter({ hasText: 'Jadal' });
  await expect(tile).toBeVisible();

  await tile.tap();

  const project = page.getByRole('region', { name: 'Project' });
  await expect(project).toBeVisible();
  await expect(project.getByRole('heading', { name: 'Jadal', level: 1 })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('390px: logon and desktop do not overflow horizontally', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
