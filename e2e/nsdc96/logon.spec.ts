import type { Page } from '@playwright/test';
import { test, expect, registerViaApi, uniqueEmail } from '../fixtures';

// The 98 logon gate. A cold browser context lands on the logon screen; a live
// session (or "Continue as guest") opens the desktop without it.

async function openLogon(page: Page) {
  await page.goto('/');
  const logon = page.getByRole('region', { name: 'Welcome to NSDC' });
  await expect(logon).toBeVisible();
  return logon;
}

test('fresh context opens / and shows the 98 logon', async ({ page }) => {
  const logon = await openLogon(page);

  await expect(logon.getByRole('heading', { name: 'Log on to NSDC' })).toBeVisible();
  await expect(logon.getByLabel('College email')).toBeVisible();
  await expect(logon.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toHaveCount(0);
});

test('Continue as guest opens the desktop', async ({ page }) => {
  await openLogon(page);

  await page.getByRole('button', { name: 'Continue as guest' }).click();

  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toHaveCount(0);
  // The desktop opens its Welcome.txt window on the first visit.
  await expect(page.getByRole('region', { name: 'Welcome.txt - Notepad' })).toBeVisible();
});

test('a session created via registerViaApi skips the logon', async ({ page }) => {
  // page.request is the browser context's request client, so the session
  // cookie it receives is the one the page sends on its first navigation.
  await registerViaApi(page.request, {
    name: 'E2E Logon Member',
    email: uniqueEmail('nsdc-logon'),
    mobile: '9876543210',
    password: 'E2eTest123456',
  });

  await page.goto('/');

  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toHaveCount(0);
});

test('Create an account shows the signup fields', async ({ page }) => {
  const logon = await openLogon(page);

  await logon.getByRole('button', { name: 'Create an account' }).click();

  await expect(logon.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await expect(logon.getByLabel('Full name')).toBeVisible();
  await expect(logon.getByLabel('College email')).toBeVisible();
  await expect(logon.getByLabel('Mobile')).toBeVisible();
  await expect(logon.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(logon.getByLabel('Confirm password')).toBeVisible();
  await expect(logon.getByRole('button', { name: 'Create account' })).toBeVisible();
});
