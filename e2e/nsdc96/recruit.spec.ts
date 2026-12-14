import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// The recruitment window still hosts the real application form (it is not a
// 98 mockup): empty submits paint per-field validation, and the window's tabs
// swap between the form and the status lookup.

test('recruit shows the real application form', async ({ page }) => {
  await page.goto('/recruit');
  await passLogonIfShown(page);

  const win = page.getByRole('region', { name: 'Join NSDC' });
  await expect(win.getByRole('heading', { name: 'Join NSDC', level: 1 })).toBeVisible();
  await expect(win.getByText(/Recruitment is open/)).toBeVisible();
  await expect(win.getByLabel('Full name')).toBeVisible();
  await expect(win.getByLabel('College email')).toBeVisible();
  await expect(win.getByRole('button', { name: 'Send application' })).toBeVisible();
});

test('submitting an empty application shows validation errors', async ({ page }) => {
  await page.goto('/recruit');
  await passLogonIfShown(page);

  const win = page.getByRole('region', { name: 'Join NSDC' });
  await win.getByRole('button', { name: 'Send application' }).click();

  await expect(win.getByLabel('Full name')).toHaveAttribute('aria-invalid', 'true');
  await expect(win.getByText('Enter your full name.')).toBeVisible();
  await expect(win.getByLabel('College email')).toHaveAttribute('aria-invalid', 'true');
  await expect(win.getByText('Enter your college email.')).toBeVisible();
  await expect(win.getByLabel('Year of study')).toHaveAttribute('aria-invalid', 'true');
  await expect(win.getByText('Select your year of study.')).toBeVisible();
  await expect(win.getByText('Tell us why you want to join.')).toBeVisible();
});

test('tabs switch between applying and checking status', async ({ page }) => {
  await page.goto('/recruit');
  await passLogonIfShown(page);

  const win = page.getByRole('region', { name: 'Join NSDC' });
  const applyTab = win.getByRole('tab', { name: 'Apply' });
  const statusTab = win.getByRole('tab', { name: 'Check status' });

  await expect(applyTab).toHaveAttribute('aria-selected', 'true');
  await expect(win.getByLabel('Full name')).toBeVisible();

  await statusTab.click();

  await expect(statusTab).toHaveAttribute('aria-selected', 'true');
  await expect(win.getByRole('tabpanel', { name: 'Check status' })).toBeVisible();
  await expect(win.getByText('Look up your application')).toBeVisible();
  await expect(win.getByLabel('Full name')).toHaveCount(0);

  await applyTab.click();

  await expect(applyTab).toHaveAttribute('aria-selected', 'true');
  await expect(win.getByLabel('Full name')).toBeVisible();
});
