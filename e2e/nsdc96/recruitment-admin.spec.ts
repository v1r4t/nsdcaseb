import {
  test,
  expect,
  deleteRecruitmentApplication,
  deleteUserByEmail,
  registerObViaApi,
  uniqueEmail,
} from '../fixtures';
import { openNativeAdminConsole, passLogonIfShown } from './helpers';

// Admin recruitment flow through the real product paths:
//   register (API) -> verify (local D1) -> promote to ob (local D1) -> login (API)
//   -> /admin unlock -> Recruitment tab -> Select -> pending row gone
//   -> public status lookup says Selected -> CSV export contains the row.
// The applicant and the throwaway ob account are removed via local D1 at the
// end. Rate limits: one register + one login + one application per run.

const PASSWORD = 'E2eTest123456';

// Local D1 helper calls spawn wrangler per invocation; on Windows each can take
// 15-30s, so the setup/cleanup chain needs more than the global 120s budget.
test.setTimeout(240_000);
const WHY_JOIN =
  'I want to help the club run data workshops and learn from senior students.';
const CONTRIBUTE =
  'I can build small dashboards, take notes during sessions and help with logistics.';

function applicant(): { name: string; email: string; reg_number: string } {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  return {
    name: `E2E Admin Recruit ${stamp}`,
    email: uniqueEmail('recruit-admin-applicant'),
    reg_number: `E2E-R-${stamp}`,
  };
}

test('admin recruitment: pending -> Select -> Selected + CSV', async ({ page }) => {
  const adminEmail = uniqueEmail('recruit-ob');
  const input = applicant();

  try {
    // Office bearer through the real API; only the role flip is local D1.
    await registerObViaApi(page.request, {
      name: 'E2E Recruit Admin',
      email: adminEmail,
      mobile: '+911234567892',
      password: PASSWORD,
    });

    // One real application to decide on.
    const submitted = await page.request.post('/api/recruit', {
      data: {
        name: input.name,
        email: input.email,
        reg_number: input.reg_number,
        phone: '+919876543210',
        year: '3',
        branch: 'Computer Science',
        why_join: WHY_JOIN,
        contribute: CONTRIBUTE,
        time_commitment: '5 hours a week',
        remarks: 'E2E admin decision flow',
      },
    });
    expect(submitted.status(), await submitted.text()).toBe(201);

    // /admin is the disguised 404 until the zero-button unlocks the native tabs.
    const win = await openNativeAdminConsole(page);

    await win.getByRole('tab', { name: 'Recruitment' }).click();
    const panel = win.getByRole('region', { name: 'Recruitment' });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Download CSV' })).toBeVisible();

    const table = panel.getByRole('table');
    const row = table.getByRole('row').filter({ hasText: input.name });
    await expect(row).toBeVisible();
    await expect(row.getByText('pending', { exact: true })).toBeVisible();

    // Decisions are final: the UI asks for confirmation first.
    let dialogText = '';
    page.once('dialog', (dialog) => {
      dialogText = dialog.message();
      void dialog.accept();
    });
    await row.getByRole('button', { name: 'Select' }).click();
    expect(dialogText).toContain(input.name);

    // The row leaves the pending bucket and shows up under selected.
    await expect(row.getByText('selected', { exact: true })).toBeVisible();
    await panel.getByRole('button', { name: /^pending \(/ }).click();
    await expect(table.getByText(input.name, { exact: true })).toHaveCount(0);

    await panel.getByRole('button', { name: /^selected \(/ }).click();
    await expect(table.getByText(input.name, { exact: true })).toBeVisible();

    // Public status lookup reflects the decision (contract shape included).
    const statusRes = await page.request.get(
      `/api/recruit/status?email=${encodeURIComponent(input.email)}&reg_number=${encodeURIComponent(input.reg_number)}`,
    );
    expect(statusRes.status()).toBe(200);
    const statusBody = (await statusRes.json()) as {
      application: { status: string; created_at: string; decided_at: string | null };
    };
    expect(statusBody.application.status).toBe('selected');
    expect(statusBody.application.decided_at).toBeTruthy();

    // ...and the desktop Join NSDC window renders the same verdict on its
    // Check status tab.
    await page.goto('/recruit');
    await passLogonIfShown(page);
    const recruitWin = page.getByRole('region', { name: 'Join NSDC' });
    await expect(recruitWin).toBeVisible();
    await recruitWin.getByRole('tab', { name: 'Check status' }).click();
    const statusPanel = recruitWin.getByRole('tabpanel', { name: 'Check status' });
    await expect(statusPanel).toBeVisible();
    await statusPanel.getByLabel('College email').fill(input.email);
    await statusPanel.getByLabel('Register number').fill(input.reg_number);
    await statusPanel.getByRole('button', { name: 'Check status' }).click();
    await expect(statusPanel.getByText('Selected', { exact: true })).toBeVisible();
    await expect(statusPanel.getByText(/You have been selected/)).toBeVisible();

    // CSV export is server-rendered and honours the status filter.
    const csvRes = await page.request.get('/api/admin/recruitment.csv?status=selected');
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()['content-type']).toContain('text/csv');
    expect(csvRes.headers()['content-disposition']).toContain('recruitment.csv');
    const csv = await csvRes.text();
    const lines = csv.trim().split(/\r?\n/);
    expect(lines[0]).toBe(
      'id,name,email,reg_number,phone,year,branch,why_join,contribute,time_commitment,remarks,status,created_at,decided_at',
    );
    expect(lines.some((line) => line.includes(input.email) && line.includes(',selected,'))).toBe(
      true,
    );

    // Open/close switch lives in this tab and drives the public flag.
    // The status check above navigated away, so return through the admin door.
    const win2 = await openNativeAdminConsole(page);
    await win2.getByRole('tab', { name: 'Recruitment' }).click();
    const panel2 = win2.getByRole('region', { name: 'Recruitment' });
    await expect(panel2).toBeVisible();

    let closePrompt = '';
    page.once('dialog', (dialog) => {
      closePrompt = dialog.message();
      void dialog.accept();
    });
    await panel2.getByRole('button', { name: 'Close recruitment' }).click();
    expect(closePrompt).toContain('Close recruitment');
    await expect(panel2.getByText('closed', { exact: true })).toBeVisible();
    const closed = (await (await page.request.get('/api/site')).json()) as {
      recruitment_open: boolean;
    };
    expect(closed.recruitment_open).toBe(false);

    page.once('dialog', (dialog) => void dialog.accept());
    await panel2.getByRole('button', { name: 'Open recruitment' }).click();
    await expect(panel2.getByText('open', { exact: true })).toBeVisible();
    const reopened = (await (await page.request.get('/api/site')).json()) as {
      recruitment_open: boolean;
    };
    expect(reopened.recruitment_open).toBe(true);
  } finally {
    // Never leave the shared local flag closed for sibling specs.
    await page.request.put('/api/site', { data: { recruitment_open: true } }).catch(() => {});
    // Remove the decision + application and the throwaway ob account.
    await deleteRecruitmentApplication(input.email);
    await deleteUserByEmail(adminEmail);
  }
});
