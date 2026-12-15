import type { Page } from '@playwright/test';
import { test, expect, clearEventRegistrations, registerViaApi, uniqueEmail } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Capacity-1 waitlist and promotion: two separate signed-in browser contexts
// fill the single seat, the overflow joins the waitlist, and cancelling the
// confirmed seat promotes the waiter (the worker cancels and promotes in one
// D1 batch). Local D1 only; the event is cleared before and after the test.

const EVENT_ID = 'e2e-tiny-cap1';
const PASSWORD = 'E2eTest123456';
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:8787';

interface Member {
  name: string;
  email: string;
  mobile: string;
  regNumber: string;
}

function member(label: string, mobile: string): Member {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  return {
    name: `E2E ${label} ${stamp}`,
    email: uniqueEmail(`nsdc96-${label}`),
    mobile,
    regNumber: `E2E-${label}-${stamp}`,
  };
}

async function openSeatForm(page: Page) {
  await page.goto(`/registrations/${EVENT_ID}`);
  await passLogonIfShown(page);
  const win = page.getByRole('region', { name: 'Event' });
  await expect(win.getByText('Register your seat')).toBeVisible();
  return win;
}

test('capacity 1: first registers, second waitlists, cancel promotes the waiter', async ({
  browser,
}) => {
  await clearEventRegistrations(EVENT_ID);
  const first = member('wait-first', '9876543214');
  const second = member('wait-second', '9876543215');
  const firstContext = await browser.newContext({ baseURL: BASE_URL, reducedMotion: 'reduce' });
  const secondContext = await browser.newContext({ baseURL: BASE_URL, reducedMotion: 'reduce' });

  try {
    await registerViaApi(firstContext.request, {
      name: first.name,
      email: first.email,
      mobile: first.mobile,
      password: PASSWORD,
    });
    await registerViaApi(secondContext.request, {
      name: second.name,
      email: second.email,
      mobile: second.mobile,
      password: PASSWORD,
    });

    const firstPage = await firstContext.newPage();
    const firstWin = await openSeatForm(firstPage);
    await expect(firstWin.getByLabel('Full name')).toHaveValue(first.name);
    await firstWin.getByLabel('Register number').fill(first.regNumber);
    await firstWin.getByRole('button', { name: 'Register', exact: true }).click();
    await expect(firstWin.getByRole('status')).toContainText('You are registered.');
    await expect(firstWin.getByRole('button', { name: 'Cancel registration' })).toBeVisible();

    const secondPage = await secondContext.newPage();
    const secondWin = await openSeatForm(secondPage);
    await secondWin.getByLabel('Register number').fill(second.regNumber);
    const waitlistButton = secondWin.getByRole('button', { name: 'Join waitlist' });
    await expect(waitlistButton).toBeVisible();
    await waitlistButton.click();
    await expect(secondWin.getByRole('status')).toContainText('You are on the waitlist.');

    await firstWin.getByRole('button', { name: 'Cancel registration' }).click();
    const dialog = firstPage.getByRole('alertdialog', { name: 'Cancel registration' });
    await dialog.getByRole('button', { name: 'Yes, cancel' }).click();
    await expect(firstWin.getByText('Register your seat')).toBeVisible();

    await secondPage.reload();
    const promoted = secondPage.getByRole('region', { name: 'Event' });
    await expect(promoted.getByText('Registered', { exact: true })).toBeVisible();
    await expect(promoted.getByText('Waitlisted', { exact: true })).toHaveCount(0);
    await expect(promoted.getByRole('button', { name: 'Cancel registration' })).toBeVisible();
  } finally {
    await firstContext.close();
    await secondContext.close();
    await clearEventRegistrations(EVENT_ID);
  }
});
