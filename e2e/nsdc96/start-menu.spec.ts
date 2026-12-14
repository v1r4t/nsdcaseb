import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// The Start menu search filters launchable programs as you type and hands the
// active result to Enter. These specs pin focus, filtering, the empty state and
// dismissal without relying on the window internals.

async function openStartMenu(page: Page) {
  await page.goto('/');
  await passLogonIfShown(page);
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  await page.getByRole('button', { name: 'Start' }).click();
  const menu = page.getByRole('menu', { name: 'Start menu' });
  await expect(menu).toBeVisible();
  return menu;
}

function searchBox(page: Page) {
  return page.getByRole('searchbox', { name: 'Search programs' });
}

test('Start menu opens with the search input focused', async ({ page }) => {
  await openStartMenu(page);

  const search = searchBox(page);
  await expect(search).toHaveAttribute('aria-label', 'Search programs');
  await expect(search).toBeFocused();
  await expect(page.getByRole('menu', { name: 'Start menu' })).toBeVisible();
});

test('typing "ev" filters to Events and Enter opens it', async ({ page }) => {
  await openStartMenu(page);
  const search = searchBox(page);
  await search.fill('ev');

  const results = page.getByRole('group', { name: 'Search results' });
  await expect(results.getByRole('menuitem', { name: 'Events' })).toBeVisible();
  // Typing replaces the normal rows with the filtered program list.
  await expect(page.getByRole('menuitem', { name: 'Programs' })).toHaveCount(0);

  await search.press('Enter');

  await expect(page.getByRole('region', { name: 'Events' })).toBeVisible();
  await expect(page.getByRole('menu', { name: 'Start menu' })).toHaveCount(0);
});

test('Escape closes the menu and returns focus to the Start button', async ({ page }) => {
  await openStartMenu(page);
  const search = searchBox(page);
  await search.fill('ev');

  await search.press('Escape');

  await expect(page.getByRole('menu', { name: 'Start menu' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start' })).toBeFocused();
});

test('a nonsense query shows the empty row and Enter opens nothing', async ({ page }) => {
  await openStartMenu(page);
  const search = searchBox(page);
  await search.fill('zzzz');

  const noResults = page.getByRole('menuitem', { name: 'No programs match' });
  await expect(noResults).toBeVisible();
  await expect(noResults).toBeDisabled();

  await search.press('Enter');

  // A launch always closes the menu, so a visible menu proves Enter was a no-op.
  await expect(page.getByRole('menu', { name: 'Start menu' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Events' })).toHaveCount(0);
});

test('clearing the query restores the normal Start menu sections', async ({ page }) => {
  await openStartMenu(page);
  const search = searchBox(page);
  await search.fill('zzzz');
  await expect(page.getByRole('menuitem', { name: 'No programs match' })).toBeVisible();

  await search.fill('');

  await expect(page.getByRole('menuitem', { name: 'No programs match' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Programs' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log off' })).toBeVisible();
});
