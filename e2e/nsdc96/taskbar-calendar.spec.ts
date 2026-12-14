import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { passLogonIfShown } from './helpers';

// The taskbar clock opens a traditional month calendar above the tray. These
// specs cover opening, month navigation, Today and Escape focus restoration.

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAY_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

function istMonth(date: Date = new Date()): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return { year: Number(get('year')), month: Number(get('month')) };
}

function dayLabel(year: number, month: number, day: number, count = 0): string {
  const weekday =
    WEEKDAY_FULL[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7];
  const base = `${weekday}, ${day} ${MONTH_NAMES[month - 1]} ${year}`;
  if (count === 0) return base;
  return `${base}, ${count} event${count === 1 ? '' : 's'}`;
}

async function openCalendar(page: Page) {
  await page.goto('/');
  await passLogonIfShown(page);
  await expect(page.getByRole('main', { name: 'NSDC desktop' })).toBeVisible();

  const clock = page.getByRole('button', { name: /^Open calendar,/ });
  await clock.click();
  const dialog = page.getByRole('dialog', { name: 'Calendar' });
  await expect(dialog).toBeVisible();
  return { clock, dialog };
}

test('taskbar clock opens a month calendar and navigates months', async ({ page }) => {
  const { clock, dialog } = await openCalendar(page);

  await expect(clock).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  await expect(clock).toHaveAttribute('aria-controls', 'calendar-flyout');

  const heading = dialog.getByRole('heading', { level: 2 });
  await expect(heading).toBeVisible();
  const currentMonth = ((await heading.textContent()) ?? '').trim();
  expect(currentMonth).toMatch(/^[A-Z][a-z]+ \d{4}$/);

  await dialog.getByRole('button', { name: 'Next month' }).click();
  await expect(heading).not.toHaveText(currentMonth);

  await dialog.getByRole('button', { name: 'Today' }).click();
  await expect(heading).toHaveText(currentMonth);
});

test('calendar marks event days and shows the selected day details', async ({ page }) => {
  const { year, month } = istMonth();
  const eventDay = 15;
  const emptyDay = 16;
  // 10:00–11:00 IST on the 15th of the current IST month.
  const startsAt = new Date(Date.UTC(year, month - 1, eventDay, 4, 30)).toISOString();
  const endsAt = new Date(Date.UTC(year, month - 1, eventDay, 5, 30)).toISOString();
  const istMonthTitle = `${MONTH_NAMES[month - 1]} ${year}`;

  await page.route('**/api/events', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        events: [
          {
            id: 'e2e-calendar-event',
            title: 'E2E Calendar Event',
            description: '',
            starts_at: startsAt,
            ends_at: endsAt,
            reg_opens_at: startsAt,
            reg_closes_at: startsAt,
            capacity: null,
            spots_left: null,
            registration_open: false,
            venue: null,
            poster_url: null,
            mine: null,
          },
        ],
      }),
    });
  });

  const { dialog } = await openCalendar(page);
  // The calendar opens on the current IST month regardless of browser timezone.
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(istMonthTitle);

  const eventButton = dialog.getByRole('button', {
    name: dayLabel(year, month, eventDay, 1),
    exact: true,
  });
  await expect(eventButton).toBeVisible();
  await eventButton.click();
  await expect(eventButton).toHaveAttribute('aria-pressed', 'true');

  const detail = dialog.getByRole('region', { name: 'Day details' });
  await expect(detail.getByText('E2E Calendar Event')).toBeVisible();

  const emptyButton = dialog.getByRole('button', {
    name: dayLabel(year, month, emptyDay),
    exact: true,
  });
  await emptyButton.click();
  await expect(emptyButton).toHaveAttribute('aria-pressed', 'true');
  await expect(detail.getByText('No events on this date.')).toBeVisible();
});

test('Escape closes the calendar and returns focus to the clock button', async ({ page }) => {
  const { clock, dialog } = await openCalendar(page);

  await dialog.getByRole('button', { name: 'Next month' }).click();
  await page.keyboard.press('Escape');

  await expect(dialog).toHaveCount(0);
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await expect(clock).toBeFocused();
});
