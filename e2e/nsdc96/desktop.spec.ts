import type { Locator, Page } from '@playwright/test';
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

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function windowRect(win: Locator): Promise<Rect> {
  const box = await win.boundingBox();
  if (!box) throw new Error('window is not laid out');
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
  };
}

async function dragWestEdge(page: Page, win: Locator, deltaX: number): Promise<void> {
  const handle = win.locator('[data-edge="w"]');
  const box = await handle.boundingBox();
  if (!box) throw new Error('west resize handle is not laid out');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + deltaX, y, { steps: 5 });
  await page.mouse.up();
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

test('resizing from the left edge changes both x and width', async ({ page }) => {
  const win = await expectWindow(page, '/about', 'About.txt - Notepad');
  const before = await windowRect(win);

  await dragWestEdge(page, win, -40);

  await expect.poll(() => windowRect(win)).toEqual({
    x: before.x - 40,
    y: before.y,
    width: before.width + 40,
    height: before.height,
  });
});

test('window memory survives a reload', async ({ page }) => {
  const title = 'About.txt - Notepad';
  const win = await expectWindow(page, '/about', title);
  const before = await windowRect(win);

  await dragWestEdge(page, win, -40);
  await expect.poll(() => windowRect(win)).toEqual({
    x: before.x - 40,
    y: before.y,
    width: before.width + 40,
    height: before.height,
  });
  const resized = await windowRect(win);

  await page.reload();
  await passLogonIfShown(page);
  const reopened = page.getByRole('region', { name: title });
  await expect(reopened).toBeVisible();

  await expect.poll(() => windowRect(reopened)).toEqual(resized);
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

test('dragging the title bar to the left edge snaps, dragging away restores', async ({
  page,
}) => {
  // 1024 keeps the half width (512) distinct from About's 640px default.
  await page.setViewportSize({ width: 1024, height: 768 });
  const win = await expectWindow(page, '/about', 'About.txt - Notepad');
  const before = await windowRect(win);

  const titlebar = win.locator('.window__titlebar');
  const bar = await titlebar.boundingBox();
  if (!bar) throw new Error('title bar is not laid out');

  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(2, bar.y + bar.height / 2, { steps: 10 });

  // The preview shows the target before the drop, then disappears.
  const preview = page.locator('.snap-preview');
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute('data-snap-zone', 'left');
  const previewBox = await preview.boundingBox();
  if (!previewBox) throw new Error('snap preview is not laid out');
  const expectedRect = {
    x: Math.round(previewBox.x),
    y: Math.round(previewBox.y),
    width: Math.round(previewBox.width),
    height: Math.round(previewBox.height),
  };

  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  // The dropped window must match the rect the preview showed mid-drag.
  expect(expectedRect).toEqual({ x: 0, y: 0, width: 512, height: 738 });
  await expect.poll(() => windowRect(win)).toEqual(expectedRect);

  // Dragging the snapped window away restores the pre-snap size.
  const snappedBar = await titlebar.boundingBox();
  if (!snappedBar) throw new Error('snapped title bar is not laid out');
  const grabX = snappedBar.x + snappedBar.width / 2;
  const grabY = snappedBar.y + snappedBar.height / 2;

  await page.mouse.move(grabX, grabY);
  await page.mouse.down();
  await page.mouse.move(grabX + 160, grabY + 120, { steps: 10 });
  await page.mouse.up();

  await expect.poll(() => windowRect(win)).toMatchObject({
    width: before.width,
    height: before.height,
  });
});

test('right-edge snap respects the Events minimum width', async ({ page }) => {
  // Half of 1024 is 512, below Events' 560px minimum.
  await page.setViewportSize({ width: 1024, height: 768 });
  const win = await expectWindow(page, '/registrations', 'Events');

  const titlebar = win.locator('.window__titlebar');
  const bar = await titlebar.boundingBox();
  if (!bar) throw new Error('title bar is not laid out');

  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(1022, bar.y + bar.height / 2, { steps: 10 });

  const preview = page.locator('.snap-preview');
  await expect(preview).toHaveAttribute('data-snap-zone', 'right');
  const previewBox = await preview.boundingBox();
  if (!previewBox) throw new Error('snap preview is not laid out');

  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  // Poll the settled drop: a single read can catch the pre-drop layout.
  await expect.poll(() => windowRect(win)).toEqual({
    x: Math.round(previewBox.x),
    y: Math.round(previewBox.y),
    width: Math.round(previewBox.width),
    height: Math.round(previewBox.height),
  });

  // Preview and drop share the min-aware helper, so they agree exactly.
  const snapped = await windowRect(win);
  expect(snapped.width).toBeGreaterThanOrEqual(560);
  expect(snapped.x + snapped.width).toBeLessThanOrEqual(1024);
});
