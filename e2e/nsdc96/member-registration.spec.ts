import { test, expect, registerViaApi, uniqueEmail } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Member registration through the 98 Event window: a live account gets the
// prefilled seat form, registers for the event with a required question, sees
// the registered panel with a Cancel control, then cancels through the
// confirmation and the form returns (the existing spec covers a guest, who
// cannot cancel).

const EVENT_ID = 'e2e-open-questions';
const PASSWORD = 'E2eTest123456';

test('member registers, sees the registered state, then cancels', async ({ page }) => {
  const name = 'E2E Member Registration';
  await registerViaApi(page.request, {
    name,
    email: uniqueEmail('nsdc96-member'),
    mobile: '9876543213',
    password: PASSWORD,
  });

  await page.goto(`/registrations/${EVENT_ID}`);
  await passLogonIfShown(page);

  const win = page.getByRole('region', { name: 'Event' });
  await expect(
    win.getByRole('heading', { name: '[E2E] Open Workshop (required question)', level: 1 }),
  ).toBeVisible();
  await expect(win.getByText('Register your seat')).toBeVisible();
  await expect(win.getByLabel('Full name')).toHaveValue(name);

  await win
    .getByLabel('Register number')
    .fill(`E2E-M-${Date.now().toString(36)}`);
  await win
    .getByLabel('Why do you want to join?')
    .fill('I want to help run data science workshops for other students.');
  await win.getByRole('button', { name: 'Register', exact: true }).click();

  await expect(win.getByRole('status')).toContainText('You are registered.');
  const cancel = win.getByRole('button', { name: 'Cancel registration' });
  await expect(cancel).toBeVisible();

  await cancel.click();
  const dialog = page.getByRole('alertdialog', { name: 'Cancel registration' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Yes, cancel' }).click();

  await expect(win.getByText('Register your seat')).toBeVisible();
  await expect(win.getByRole('status')).toContainText('Registration cancelled.');
  await expect(cancel).toHaveCount(0);
});
