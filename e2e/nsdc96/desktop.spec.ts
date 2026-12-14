import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Deep links are the desktop's routing contract: each public URL opens its 98
// application window, and the title-bar controls drive the window manager.

async function expectWindow(page: Page, path: string, title: string) {
  await page.goto(path);
  await passLogonIfShown(page);
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  const win = page.getByRole('region', { name: title });
  await expect(win).toBeVisible();
  return win;
}

test('/about opens the About window', async ({ page }) => {
  const win = await expectWindow(page, '/about', 'About.txt - Notepad');
  await expect(win.getByText('NSDC — National Student Data Corps')).toBeVisible();
});

test('/registrations opens the Events window', async ({ page }) => {
  const win = await expectWindow(page, '/registrations', 'Events');
  await expect(win.getByRole('table')).toBeVisible();
});

test('/projects opens the Projects window', async ({ page }) => {
  const win = await expectWindow(page, '/projects', 'Projects');
  await expect(win.getByLabel('Filter projects by status')).toBeVisible();
});

test('/archive opens the Archive window', async ({ page }) => {
  const win = await expectWindow(page, '/archive', 'Archive');
  await expect(win.getByLabel('Filter photos by album')).toBeVisible();
});

test('window controls maximize, restore, minimize, reopen and close', async ({ page }) => {
  const title = 'About.txt - Notepad';
  const win = await expectWindow(page, '/about', title);

  await page.getByRole('button', { name: `Maximize ${title}` }).click();
  await expect(win).toHaveClass(/window--maximized/);

  await page.getByRole('button', { name: `Restore ${title}` }).click();
  await expect(win).not.toHaveClass(/window--maximized/);

  await page.getByRole('button', { name: `Minimize ${title}` }).click();
  await expect(win).toHaveCount(0);

  // The taskbar button restores a minimized window.
  await page.getByRole('button', { name: title }).click();
  await expect(win).toBeVisible();

  await page.getByRole('button', { name: `Close ${title}` }).click();
  await expect(win).toHaveCount(0);
});

test('Start menu opens a program', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  await page.getByRole('button', { name: 'Start' }).click();
  const menu = page.getByRole('menu', { name: 'Start menu' });
  await expect(menu).toBeVisible();

  await menu.getByRole('menuitem', { name: 'Programs' }).click();
  await menu.getByRole('menuitem', { name: 'About.txt' }).click();

  await expect(page.getByRole('region', { name: 'About.txt - Notepad' })).toBeVisible();
  await expect(menu).toHaveCount(0);
});
