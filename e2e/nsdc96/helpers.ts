import { expect, type Page } from '@playwright/test';

/**
 * Boot and the logon gate are both part of the first visit. Tests that target a
 * deep link must either have a session (desktop wins) or explicitly continue as
 * guest. This helper waits for whichever state appears and dismisses logon.
 */
export async function passLogonIfShown(page: Page): Promise<void> {
  const logon = page.getByRole('region', { name: 'Welcome to NSDC' });
  const desktop = page.getByRole('main', { name: 'NSDC desktop' });

  await Promise.race([
    logon.waitFor({ state: 'visible', timeout: 8_000 }),
    desktop.waitFor({ state: 'visible', timeout: 8_000 }),
  ]).catch(() => null);

  if (await logon.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await expect(desktop).toBeVisible();
  }
}
