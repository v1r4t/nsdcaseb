import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Start > Find opens the desktop global search window. Static pages resolve
// immediately and the remote index adds events, projects, people and archive
// entries. Keyboard selection opens the target window and closes Find without
// bouncing through '/'; Escape clears the query before it closes the window.

async function openFind(page: Page, path: string) {
  await page.goto(path);
  await passLogonIfShown(page);
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  await page.getByRole('button', { name: 'Start' }).click();
  const menu = page.getByRole('menu', { name: 'Start menu' });
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Find…' }).click();

  const find = page.getByRole('region', { name: 'Find: All Files' });
  await expect(find).toBeVisible();
  const input = find.getByRole('combobox', { name: 'Search all files' });
  await expect(input).toBeFocused();
  return { find, input };
}

test('guest opens Start > Find, searches a seeded event, and Enter opens it without a "/" detour', async ({
  page,
}) => {
  const { find, input } = await openFind(page, '/about');
  await expect(page.getByRole('region', { name: 'About.txt - Notepad' })).toBeVisible();

  const query = '[E2E] Open Workshop (required question)';
  await input.fill(query);
  const option = find.getByRole('option', {
    name: /EVENT: \[E2E\] Open Workshop \(required question\)/,
  });
  await expect(option).toBeVisible();
  await expect(option).toHaveAttribute('aria-selected', 'true');

  await input.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');

  await expect(page.getByRole('region', { name: 'Find: All Files' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/registrations\/e2e-open-questions$/);
  const eventWin = page.getByRole('region', { name: 'Event' });
  await expect(eventWin).toBeVisible();
  await expect(eventWin.getByRole('heading', { name: query, level: 1 })).toBeVisible();

  // Closing Find must navigate straight to the result: Back returns to the
  // page that was open before, not a pushed '/' detour.
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('region', { name: 'About.txt - Notepad' })).toBeVisible();
});

test('Escape clears the query first, then closes Find and returns focus to the previous window', async ({
  page,
}) => {
  const { find, input } = await openFind(page, '/about');
  const about = page.getByRole('region', { name: 'About.txt - Notepad' });
  await expect(about).toBeVisible();

  await input.fill('projects');
  await expect(find.getByRole('option', { name: /PAGE: Projects/ })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(find).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(find).toHaveCount(0);
  await expect(about).toBeVisible();
  await expect(about).toBeFocused();
});
