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
  // The office-bearer code belongs to registration, never to sign-in.
  await expect(logon.getByLabel(/office bearer code/i)).toHaveCount(0);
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

test('a remembered session on a fresh tab stops at the enter screen', async ({ page }) => {
  // page.request is the browser context's request client, so the session
  // cookie it receives is the one the page sends on its first navigation.
  await registerViaApi(page.request, {
    name: 'E2E Logon Member',
    email: uniqueEmail('nsdc-logon'),
    mobile: '9876543210',
    password: 'E2eTest123456',
  });

  await page.goto('/');

  const enter = page.getByRole('region', { name: 'Welcome back' });
  await expect(enter).toBeVisible();
  await expect(enter.getByRole('heading', { name: 'E2E Logon Member' })).toBeVisible();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Open environment' }).click();

  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();
  await expect(enter).toHaveCount(0);

  // Reloading inside the same tab skips the gate.
  await page.reload();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByRole('region', { name: 'Welcome back' })).toHaveCount(0);
});

test('a cold deep link is gated and keeps its target after guest logon', async ({ page }) => {
  await page.goto('/projects');

  const logon = page.getByRole('region', { name: 'Welcome to NSDC' });
  await expect(logon).toBeVisible();
  await logon.getByRole('button', { name: 'Continue as guest' }).click();

  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Projects' })).toBeVisible();
  await expect(page).toHaveURL(/\/projects$/);
});

test('boot runs once per browser profile', async ({ page }) => {
  const logon = await openLogon(page);
  await logon.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  // A same-profile navigation after the first boot must not replay the BIOS.
  await page.goto('/about');
  await expect(page.getByRole('region', { name: 'About.txt - Notepad' })).toBeVisible({ timeout: 2_500 });
  await expect(page.getByText(/Starting NSDC/)).toHaveCount(0);
});

test('a guest can log off and stays logged off after reload', async ({ page }) => {
  const logon = await openLogon(page);
  await logon.getByRole('button', { name: 'Continue as guest' }).click();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('menu', { name: 'Start menu' }).getByRole('button', { name: 'Log off' }).click();

  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Log on to NSDC' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toBeVisible({ timeout: 2_500 });
  await expect(page.getByText(/Starting NSDC/)).toHaveCount(0);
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
  await expect(logon.getByLabel(/office bearer code/i)).toBeVisible();
  await expect(logon.getByRole('button', { name: 'Create account' })).toBeVisible();
});
