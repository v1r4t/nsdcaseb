import { expect, type Locator, type Page } from '@playwright/test';

/**
 * First-visit or remembered-session gates. Tests that target a deep link must
 * either have a session (which now stops at the enter screen on a fresh tab) or
 * explicitly continue as guest. This helper waits for whichever state appears
 * and dismisses logon or the remembered-session enter gate.
 */
export async function passLogonIfShown(page: Page): Promise<void> {
  const logon = page.getByRole('region', { name: 'Welcome to NSDC' });
  const enter = page.getByRole('region', { name: 'Welcome back' });
  const desktop = page.getByRole('main', { name: 'NSDC desktop' });

  await Promise.race([
    logon.waitFor({ state: 'visible', timeout: 8_000 }),
    enter.waitFor({ state: 'visible', timeout: 8_000 }),
    desktop.waitFor({ state: 'visible', timeout: 8_000 }),
  ]).catch(() => null);

  if (await enter.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Open environment' }).click();
    await expect(desktop).toBeVisible();
    return;
  }

  if (await logon.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await expect(desktop).toBeVisible();
  }
}

/**
 * Open the desktop Control Panel window, unlock the 404 door and wait for the
 * native 98 admin tabs (panels live in an open shadow root under this window).
 */
export async function openNativeAdminConsole(page: Page): Promise<Locator> {
  await page.goto('/admin');
  await passLogonIfShown(page);
  const win = page.getByRole('region', { name: 'Control Panel' });
  await expect(win.getByRole('heading', { name: 'Cannot find file', level: 1 })).toBeVisible();
  await win.getByRole('button', { name: 'Open admin console' }).click();
  await expect(win.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible();
  return win;
}
