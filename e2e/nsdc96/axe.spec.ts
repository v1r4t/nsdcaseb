import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Accessibility contract: serious/critical axe findings fail. Minor/moderate
// findings do not break the suite.

function blockers(page: Page) {
  return new AxeBuilder({ page })
    .analyze()
    .then((results) =>
      results.violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map(
          (violation) =>
            `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s)`,
        ),
    );
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => null);
}

test('axe: logon screen has no critical/serious findings', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toBeVisible();
  await settle(page);

  expect(await blockers(page), 'axe blockers on the logon screen').toEqual([]);
});

test('axe: About window has no critical/serious findings', async ({ page }) => {
  await page.goto('/about');
  await passLogonIfShown(page);
  await expect(page.getByRole('region', { name: 'About.txt - Notepad' })).toBeVisible();
  await settle(page);

  expect(await blockers(page), 'axe blockers on the About window').toEqual([]);
});
