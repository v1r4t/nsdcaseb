import {
  clearEventRegistrations,
  deleteUserByEmail,
  expect,
  registerObViaApi,
  registerViaApi,
  test,
  uniqueEmail,
} from '../fixtures';
import { openNativeAdminConsole, passLogonIfShown } from './helpers';
import type { APIRequestContext, Browser, BrowserContext } from '@playwright/test';

// Admin account deletion through the native Accounts tab: member A holds the
// only seat, B is waitlisted, an OB deletes A with the typed confirmation. The
// account, its registration and pending mail are gone; B is promoted and
// mailed. The same endpoint refuses to delete the acting OB.

const PASSWORD = 'E2eTest123456';

// Local D1 helper calls spawn wrangler per invocation; on Windows each can take
// 15-30s, so the setup/cleanup chain needs more than the global 120s budget.
test.setTimeout(300_000);

interface OutboxRow {
  to_email: string;
  subject: string;
  kind: string;
  preview?: string | null;
}

async function signedInMember(
  browser: Browser,
  baseURL: string,
  name: string,
  prefix: string,
  mobile: string,
): Promise<{ context: BrowserContext; email: string }> {
  const context = await browser.newContext({ baseURL });
  const email = uniqueEmail(prefix);
  await registerViaApi(context.request, { name, email, mobile, password: PASSWORD });
  return { context, email };
}

async function registerForEvent(
  request: APIRequestContext,
  eventId: string,
  name: string,
  regNumber: string,
): Promise<string> {
  const res = await request.post(`/api/events/${encodeURIComponent(eventId)}/register`, {
    data: { name, reg_number: regNumber, answers: {} },
  });
  const text = await res.text();
  expect(res.status(), text).toBe(201);
  return (JSON.parse(text) as { status: string }).status;
}

async function pendingOutbox(request: APIRequestContext, kind: string): Promise<OutboxRow[]> {
  const res = await request.get(`/api/admin/outbox?kind=${encodeURIComponent(kind)}`);
  const text = await res.text();
  expect(res.status(), text).toBe(200);
  return (JSON.parse(text) as { outbox: OutboxRow[] }).outbox;
}

test('admin delete account removes registrations and promotes the waiter', async ({
  browser,
  page,
  request,
  tinyEvent,
}) => {
  const baseURL = test.info().project.use.baseURL as string;
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const contexts: BrowserContext[] = [];
  const emailsToDelete: string[] = [];
  const adminEmail = uniqueEmail('delete-ob');
  emailsToDelete.push(adminEmail);

  await clearEventRegistrations(tinyEvent.id);

  try {
    // Member A takes the only seat; member B is waitlisted behind them.
    const first = await signedInMember(browser, baseURL, 'E2E Delete First', 'delete-first', '+919000000201');
    contexts.push(first.context);
    emailsToDelete.push(first.email);
    const second = await signedInMember(browser, baseURL, 'E2E Delete Second', 'delete-second', '+919000000202');
    contexts.push(second.context);
    emailsToDelete.push(second.email);

    expect(
      await registerForEvent(first.context.request, tinyEvent.id, 'E2E Delete First', `E2ED1-${stamp}`),
    ).toBe('registered');
    expect(
      await registerForEvent(second.context.request, tinyEvent.id, 'E2E Delete Second', `E2ED2-${stamp}`),
    ).toBe('waitlisted');

    const pageB = await second.context.newPage();
    await pageB.goto(`/registrations/${tinyEvent.id}`);
    await passLogonIfShown(pageB);
    const eventWinB = pageB.getByRole('region', { name: 'Event' });
    await expect(eventWinB.getByText('Waitlisted', { exact: true })).toBeVisible();

    // The OB is the test's own page, so page.request carries its session.
    await registerObViaApi(page.request, {
      name: 'E2E Delete Admin',
      email: adminEmail,
      mobile: '+919000000203',
      password: PASSWORD,
    });

    const win = await openNativeAdminConsole(page);
    await win.getByRole('tab', { name: 'Accounts' }).click();

    const accounts = win.getByRole('region', { name: 'Accounts and roles' });
    await expect(accounts).toBeVisible();
    // A full college address is longer than D1's 50-byte LIKE-pattern limit;
    // this search also guards the worker's `instr` fix for that 500.
    await accounts.getByLabel('Search accounts by email or name').fill(first.email);

    const deleteButton = accounts.getByRole('button', { name: `Delete ${first.email}` });
    await expect(deleteButton).toBeVisible();
    await deleteButton.click();

    const dialog = win.getByRole('alertdialog', { name: `Delete account ${first.email}` });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(first.email);
    const confirm = dialog.getByLabel('Confirm email');
    await confirm.fill(first.email);

    const deleteAccount = dialog.getByRole('button', { name: 'Delete account' });
    await expect(deleteAccount).toBeEnabled();
    await deleteAccount.click();

    // The row leaves the account list and the panel closes.
    await expect(win.getByRole('alertdialog')).toHaveCount(0);
    await expect(win.getByRole('table').getByText(first.email, { exact: true })).toHaveCount(0);
    await expect(win.getByRole('status').filter({ hasText: 'Deleted' })).toBeVisible();

    // A's registration is gone from the roster; B now holds the seat.
    await win.getByRole('tab', { name: 'Registrations' }).click();
    const roster = win.getByRole('region', { name: 'Roster' });
    await expect(roster).toBeVisible();
    await roster.getByLabel('Event').selectOption(tinyEvent.id);

    const table = roster.getByRole('table');
    await expect(table.getByText(first.email, { exact: true })).toHaveCount(0);
    const rowB = table.getByRole('row').filter({ hasText: second.email });
    await expect(rowB).toBeVisible();
    await expect(rowB.getByText('registered', { exact: true })).toBeVisible();

    // B sees the promotion on their own event page...
    await pageB.reload();
    await passLogonIfShown(pageB);
    const promotedWin = pageB.getByRole('region', { name: 'Event' });
    await expect(promotedWin.getByText('Registered', { exact: true })).toBeVisible();
    await expect(promotedWin.getByRole('button', { name: 'Cancel registration' })).toBeVisible();

    // ...and the promotion mail is queued.
    const waitlistMail = await pendingOutbox(page.request, 'waitlist');
    const promotion = waitlistMail.find(
      (row) => row.to_email === second.email && row.subject.startsWith("You're in:"),
    );
    expect(promotion, JSON.stringify(waitlistMail)).toBeTruthy();
    expect(promotion?.preview ?? '').toContain('A seat opened up');

    // The deleted account can no longer authenticate.
    const login = await request.post('/api/auth/login', {
      data: { email: first.email, password: PASSWORD },
    });
    expect(login.status()).toBe(401);

    // Self-delete is refused before the last-OB guard.
    const meRes = await page.request.get('/api/auth/me');
    expect(meRes.status()).toBe(200);
    const me = (await meRes.json()) as { user: { id: string; role: string } };
    expect(me.user.role).toBe('ob');
    const selfDelete = await page.request.delete(`/api/admin/users/${encodeURIComponent(me.user.id)}`);
    const selfDeleteBody = (await selfDelete.json()) as { error: string };
    expect(selfDelete.status()).toBe(400);
    expect(selfDeleteBody.error).toBe('cannot_delete_self');
  } finally {
    for (const context of contexts) {
      await context.close().catch(() => {});
    }
    for (const email of emailsToDelete) {
      await deleteUserByEmail(email).catch(() => {});
    }
    await clearEventRegistrations(tinyEvent.id).catch(() => {});
  }
});
