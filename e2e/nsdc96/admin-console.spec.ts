import type { Page } from '@playwright/test';
import { test, expect, makeOfficeBearer, registerViaApi, uniqueEmail } from '../fixtures';
import { passLogonIfShown } from './helpers';

// The /admin entry is a 404 disguise in the Control Panel window: the middle
// zero unlocks the gate. Guests stop at "Administrator logon required"; an
// office bearer reaches the embedded console (admin-console.html) with its
// dashboard and section tabs.

const PASSWORD = 'E2eTest123456';

function adminWindow(page: Page) {
  return page.getByRole('region', { name: 'Control Panel' });
}

test('guest door: the zero unlocks a logon-required state, not the console', async ({ page }) => {
  await page.goto('/admin');
  await passLogonIfShown(page);

  const win = adminWindow(page);
  await expect(win.getByRole('heading', { name: 'Cannot find file', level: 1 })).toBeVisible();

  await win.getByRole('button', { name: 'Open admin console' }).click();

  await expect(
    win.getByText('Administrator logon required. Sign in with an office-bearer account.'),
  ).toBeVisible();
  await expect(win.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByTitle('NSDC Control Panel')).toHaveCount(0);
});

test('office bearer door: the zero opens the Control Panel console', async ({ page }) => {
  const email = uniqueEmail('nsdc96-admin');
  await registerViaApi(page.request, {
    name: 'E2E Office Bearer',
    email,
    mobile: '9876543216',
    password: PASSWORD,
  });
  await makeOfficeBearer(email);

  await page.goto('/admin');
  await passLogonIfShown(page);
  const win = adminWindow(page);
  await expect(win.getByRole('heading', { name: 'Cannot find file', level: 1 })).toBeVisible();

  await win.getByRole('button', { name: 'Open admin console' }).click();

  const consoleFrame = page.getByTitle('NSDC Control Panel').contentFrame();
  await expect(consoleFrame.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible();
  await expect(consoleFrame.getByRole('tablist', { name: 'Admin sections' })).toBeVisible();
  await expect(consoleFrame.getByRole('tab', { name: 'Registrations' })).toBeVisible();
  await expect(consoleFrame.getByRole('tab', { name: 'Accounts' })).toBeVisible();
});
