import { test, expect, uniqueEmail, verifyUserEmail } from '../fixtures';

// Full credential loop through the 98 desktop: create a member on the logon
// screen, verify the address via local D1 (email delivery is unavailable),
// sign in through the same screen, see the signed-in Start menu and log off
// back to the logon screen.

test('signup -> verify -> sign in -> log off returns to the logon', async ({ page }) => {
  const name = 'E2E Auth Member';
  const email = uniqueEmail('nsdc96-auth');
  const password = 'E2eTest123456';

  await page.goto('/');
  const logon = page.getByRole('region', { name: 'Welcome to NSDC' });
  await expect(logon.getByRole('heading', { name: 'Log on to NSDC' })).toBeVisible();

  await logon.getByRole('button', { name: 'Create an account' }).click();
  await expect(logon.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await logon.getByLabel('Full name').fill(name);
  await logon.getByLabel('College email').fill(email);
  await logon.getByLabel('Mobile').fill('9876543212');
  await logon.getByLabel('Password', { exact: true }).fill(password);
  await logon.getByLabel('Confirm password').fill(password);
  await logon.getByRole('button', { name: 'Create account' }).click();

  await expect(logon.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
  await expect(logon.getByRole('status')).toContainText('Account created.');

  await verifyUserEmail(email);
  await logon.getByRole('button', { name: 'Sign in' }).click();

  await expect(logon.getByRole('heading', { name: 'Log on to NSDC' })).toBeVisible();
  await logon.getByLabel('College email').fill(email);
  await logon.getByLabel('Password', { exact: true }).fill(password);
  await logon.getByRole('button', { name: 'OK', exact: true }).click();

  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  await page.getByRole('button', { name: 'Start' }).click();
  const menu = page.getByRole('menu', { name: 'Start menu' });
  await expect(menu).toBeVisible();
  await expect(menu.getByText('Signed in as')).toBeVisible();
  await expect(menu.getByText(name, { exact: true })).toBeVisible();

  await menu.getByRole('button', { name: 'Log off' }).click();

  await expect(page.getByRole('region', { name: 'Welcome to NSDC' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Log on to NSDC' })).toBeVisible();
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toHaveCount(0);
});
