import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Guest registration through the 98 Event window on the seeded event with a
// required question. Guests have no account, so the registered panel offers no
// cancel control — it points them at the organizers instead.

test('guest registers for the seeded open event', async ({ page }) => {
  await page.goto('/registrations/e2e-open-questions');
  await passLogonIfShown(page);

  const win = page.getByRole('region', { name: 'Event' });
  await expect(
    win.getByRole('heading', { name: '[E2E] Open Workshop (required question)', level: 1 }),
  ).toBeVisible();
  await expect(win.getByText('Register as a guest')).toBeVisible();

  const regNumber = `E2E-G-${Date.now().toString(36)}`;
  await win.getByLabel('Full name').fill('E2E Guest');
  await win.getByLabel('Register number').fill(regNumber);
  await win.getByLabel('Phone number').fill('+91 98765 43210');
  await win.getByLabel('Email').fill(`guest-${Date.now().toString(36)}@example.com`);
  await win.getByLabel('Why do you want to join?').fill('I want to learn data science with the club.');
  await win.getByRole('button', { name: 'Register', exact: true }).click();

  await expect(win.getByRole('status')).toContainText('You are registered.');
  await expect(win.getByText('Guest registration cannot be cancelled from here.')).toBeVisible();
  await expect(win.getByRole('button', { name: 'Cancel registration' })).toHaveCount(0);
});
