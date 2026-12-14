import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// Phase 2/3 desktop interactions: Events filtering and its calendar view,
// the Archive lightbox keyboard loop, the debounced recruitment draft, browser
// history restoring windows, and the compact title-bar swipe. Guest flows and
// accessible roles/names only.

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=';

async function openWindow(page: Page, path: string, title: string) {
  await page.goto(path);
  await passLogonIfShown(page);
  const win = page.getByRole('region', { name: title });
  await expect(win).toBeVisible();
  return win;
}

test('Events search empty state, clear filters and Today keep the calendar populated', async ({
  page,
}) => {
  const win = await openWindow(page, '/registrations', 'Events');
  const search = win.getByRole('searchbox', { name: 'Search events' });
  await expect(search).toBeVisible();

  await search.fill('zzzz-no-such-event');
  await expect(win.getByText('No events match')).toBeVisible();
  await expect(win.getByRole('table')).toHaveCount(0);

  await win.getByRole('button', { name: 'Clear filters' }).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(win.getByRole('table')).toBeVisible();

  await win.getByRole('button', { name: 'Calendar' }).click();
  const calendar = win.getByRole('region', { name: 'Events calendar' });
  const grid = calendar.getByRole('group', { name: /calendar days$/ });
  const dayButtons = grid.getByRole('button');
  await expect(calendar).toBeVisible();
  await expect(grid).toBeVisible();
  expect(await dayButtons.count()).toBeGreaterThanOrEqual(28);

  const monthTitle = calendar.getByRole('heading', { level: 2 });
  const initialMonth = await monthTitle.innerText();

  // Move away first so Today actually has a month to restore.
  await calendar.getByRole('button', { name: 'Next month' }).click();
  await expect(monthTitle).not.toHaveText(initialMonth);

  await calendar.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(monthTitle).toHaveText(initialMonth);
  await expect(grid).toBeVisible();
  await expect(grid.locator('[aria-current="date"]')).toBeVisible();
  expect(await dayButtons.count()).toBeGreaterThanOrEqual(28);
  await expect.poll(async () => (await grid.boundingBox())?.height ?? 0).toBeGreaterThan(0);
  await expect(win.getByText('No events match')).toHaveCount(0);
});

test('Archive opens the viewer, ArrowRight changes the caption, Escape restores focus', async ({
  page,
}) => {
  // A deterministic two-photo album: the seeded sample album repeats one
  // caption for every photo, so the caption-change assertion needs fixtures
  // with distinct captions.
  await page.route('**/api/media', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        albums: [
          {
            id: 'e2e-archive-album',
            title: 'E2E Archive Album',
            description: '',
            cover_url: null,
            event_id: null,
            sort_order: 0,
            items: [
              {
                id: 'e2e-photo-1',
                type: 'image',
                url: TINY_PNG,
                title: 'First photo',
                caption: 'First archive caption',
                sort_order: 0,
                variants: null,
              },
              {
                id: 'e2e-photo-2',
                type: 'image',
                url: TINY_PNG,
                title: 'Second photo',
                caption: 'Second archive caption',
                sort_order: 1,
                variants: null,
              },
            ],
          },
        ],
      }),
    }),
  );

  const win = await openWindow(page, '/archive', 'Archive');
  const filter = win.getByLabel('Filter photos by album');
  await expect(filter).toBeVisible();

  const firstTile = win.getByRole('button', { name: 'Open photo: First archive caption' });
  const secondTile = win.getByRole('button', { name: 'Open photo: Second archive caption' });
  await expect(firstTile).toBeVisible();
  await expect(secondTile).toBeVisible();

  await firstTile.click();
  const viewer = page.getByRole('dialog', { name: 'Picture and Fax Viewer' });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('img', { name: 'First archive caption', exact: true })).toBeVisible();
  await expect(viewer.getByText('First archive caption', { exact: true })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(
    viewer.getByRole('img', { name: 'Second archive caption', exact: true }),
  ).toBeVisible();
  await expect(viewer.getByText('Second archive caption', { exact: true })).toBeVisible();
  await expect(viewer.getByText('First archive caption', { exact: true })).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);

  // The tile is still mounted; keep the documented fallback for a remount that
  // filtered it away anyway.
  if ((await firstTile.count()) > 0) {
    await expect(firstTile).toBeFocused();
  } else {
    await expect(filter).toBeFocused();
  }
});

test('Recruit restores the debounced draft and Discard clears it', async ({ page }) => {
  const win = await openWindow(page, '/recruit', 'Join NSDC');
  const name = win.getByLabel('Full name');
  await expect(name).toBeVisible();

  const fullName = 'E2E Draft Candidate';
  await name.fill(fullName);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = window.localStorage.getItem('nsdc.recruitDraft.v1');
        if (!raw) return null;
        try {
          return (JSON.parse(raw) as { form?: { name?: string } }).form?.name ?? null;
        } catch {
          return null;
        }
      }),
    )
    .toBe(fullName);

  await page.reload();
  await passLogonIfShown(page);

  const reopened = page.getByRole('region', { name: 'Join NSDC' });
  await expect(reopened.getByText('Continue your draft?')).toBeVisible();
  await expect(reopened.getByLabel('Full name')).toHaveValue(fullName);

  await reopened.getByRole('button', { name: 'Discard' }).click();
  await expect(reopened.getByText('Continue your draft?')).toHaveCount(0);
  await expect(reopened.getByLabel('Full name')).toHaveValue('');
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem('nsdc.recruitDraft.v1')))
    .toBeNull();
});

test('Back returns to the desktop and Forward reopens Projects', async ({ page }) => {
  // Start on the desktop so '/' and '/projects' are both in-app history
  // entries, like a real launch. A direct /projects load would push about:blank
  // behind it and Back would leave the app entirely.
  await page.goto('/');
  await passLogonIfShown(page);
  const desktop = page.getByRole('main', { name: 'NSDC desktop' });
  await expect(desktop).toBeVisible();

  await page.getByRole('button', { name: 'Projects', exact: true }).dblclick();
  await expect(page).toHaveURL(/\/projects$/);
  const projects = page.getByRole('region', { name: 'Projects' });
  await expect(projects).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(desktop).toBeVisible();
  await expect(page.getByRole('toolbar', { name: 'Taskbar' })).toBeVisible();
  await expect(projects).toHaveCount(0);

  await page.goForward();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('region', { name: 'Projects' })).toBeVisible();
});

test.describe('compact window swipe', () => {
  test.use({ viewport: { width: 390, height: 667 }, hasTouch: true });

  test('390x667: swiping the title bar down closes the Events window', async ({
    page,
    browserName,
  }) => {
    // Playwright has no portable swipe API. CDP touch input is Chromium-only;
    // mouse input is ignored by compact windows, so other browsers skip.
    test.skip(browserName !== 'chromium', 'CDP touch input is Chromium-only');

    const win = await openWindow(page, '/registrations', 'Events');
    const titlebar = win.locator('.window__titlebar');
    const box = await titlebar.boundingBox();
    if (!box) throw new Error('title bar is not laid out');

    const startX = box.x + Math.min(box.width * 0.35, 140);
    const startY = box.y + box.height / 2;
    const client = await page.context().newCDPSession(page);

    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: startX, y: startY, id: 1 }],
    });
    for (const deltaY of [30, 60, 90, 120]) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: startX + 4, y: startY + deltaY, id: 1 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    await expect(win).toHaveCount(0);
    await expect(page).toHaveURL(/\/$/);
  });
});
