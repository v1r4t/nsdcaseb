import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventSummary } from '../../lib/events';
import { WindowManagerProvider } from '../os/WindowManager';
import EventsApp from './EventsApp';

const { listEvents } = vi.hoisted(() => ({ listEvents: vi.fn() }));

vi.mock('../../lib/events', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/events')>();
  return { ...actual, listEvents };
});

function eventFixture(
  id: string,
  title: string,
  overrides: Partial<EventSummary> = {},
): EventSummary {
  return {
    id,
    title,
    description: `${title} description`,
    starts_at: '2026-10-17T09:00:00Z',
    ends_at: '2026-10-17T11:00:00Z',
    reg_opens_at: '2026-10-01T00:00:00Z',
    reg_closes_at: '2026-10-16T23:59:59Z',
    capacity: 20,
    spots_left: 10,
    registration_open: true,
    venue: 'Bengaluru',
    poster_url: null,
    poster_variants: null,
    mine: null,
    ...overrides,
  };
}

function renderEvents(now?: Date) {
  return render(
    <MemoryRouter>
      <WindowManagerProvider apps={{}}>
        <EventsApp windowId="w1" now={now} />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

async function eventRow(name: RegExp): Promise<HTMLElement> {
  const cell = await screen.findByRole('cell', { name });
  const row = cell.closest('tr');
  if (!row) throw new Error(`No event row for ${name}`);
  return row;
}

describe('EventsApp filtering and views', () => {
  beforeEach(() => {
    listEvents.mockReset();
    listEvents.mockResolvedValue({
      events: [
        eventFixture('evt-1', 'First event'),
        eventFixture('evt-2', 'Second event', {
          starts_at: '2026-10-20T09:00:00Z',
          ends_at: '2026-10-20T11:00:00Z',
        }),
      ],
    });
  });

  it('shows the empty state when a search matches nothing', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    expect(await screen.findByRole('cell', { name: /First event/ })).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Search events' });
    await user.type(search, 'zzzz-no-match');

    expect(screen.getByText('No events match')).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /First event/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /Second event/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByRole('cell', { name: /First event/ })).toBeInTheDocument();
    expect(search).toHaveFocus();
  });

  it('keeps the selected event when switching between list and calendar', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    const second = await eventRow(/Second event/);
    await user.click(second);
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Second event' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(await screen.findByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Second event' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(await eventRow(/Second event/)).toHaveAttribute('aria-selected', 'true');
  });

  it('filters the list to a clicked calendar day and falls back when selection is hidden', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    await user.click(await eventRow(/Second event/));
    await user.click(screen.getByRole('button', { name: 'Calendar' }));

    const day = await screen.findByRole('button', { name: /17 October 2026, 1 event/ });
    expect(screen.getByRole('button', { name: /20 October 2026, 1 event/ })).toBeInTheDocument();
    await user.click(day);

    const first = await eventRow(/First event/);
    expect(first).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('cell', { name: /Second event/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'First event' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByText(/Day: 17 October 2026/)).toBeInTheDocument();
    expect(await eventRow(/First event/)).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('cell', { name: /Second event/ })).not.toBeInTheDocument();

    const search = screen.getByRole('searchbox', { name: 'Search events' });
    await user.click(screen.getByRole('button', { name: 'Clear day' }));
    expect(search).toHaveFocus();
    expect(await eventRow(/Second event/)).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(/Day: 17 October 2026/)).not.toBeInTheDocument();
  });

  it('shows the month empty state and navigates months', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    await screen.findByRole('cell', { name: /First event/ });
    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(await screen.findByRole('heading', { name: 'October 2026' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Nothing scheduled this month')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
  });

  it('clears a selected day when navigating to another month', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    await screen.findByRole('cell', { name: /First event/ });
    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    await user.click(await screen.findByRole('button', { name: /17 October 2026, 1 event/ }));
    expect(screen.getByRole('region', { name: 'Events on selected day' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Nothing scheduled this month')).toBeInTheDocument();
    expect(screen.queryByText('No events match')).not.toBeInTheDocument();
    expect(screen.queryByText(/Day: 17 October 2026/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Events on selected day' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /First event/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'October 2026' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /17 October 2026, 1 event/ }));
    expect(screen.getByRole('region', { name: 'Events on selected day' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'September 2026' })).toBeInTheDocument();
    expect(screen.getByText('Nothing scheduled this month')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Events on selected day' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /First event/ })).not.toBeInTheDocument();
  });

  it('sorts the list by date descending', async () => {
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T08:00:00Z'));

    await screen.findByRole('cell', { name: /First event/ });
    const rowTitles = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('td')?.textContent?.trim() ?? '');

    expect(rowTitles()).toEqual([
      expect.stringContaining('First event'),
      expect.stringContaining('Second event'),
    ]);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by date' }), 'date-desc');
    expect(rowTitles()).toEqual([
      expect.stringContaining('Second event'),
      expect.stringContaining('First event'),
    ]);
  });

  it('opens the calendar on September when today is in September', async () => {
    listEvents.mockResolvedValue({
      events: [
        eventFixture('sept-1', 'September event', {
          starts_at: '2026-09-17T09:00:00Z',
          ends_at: '2026-09-17T11:00:00Z',
        }),
      ],
    });
    const user = userEvent.setup();
    renderEvents(new Date('2026-09-15T08:00:00Z'));

    await screen.findByRole('cell', { name: /September event/ });
    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(await screen.findByRole('heading', { name: 'September 2026' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'January 1970' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /15 September 2026/ })).toHaveAttribute(
      'aria-current',
      'date',
    );
    expect(screen.getByRole('button', { name: /17 September 2026, 1 event/ })).toBeInTheDocument();
  });

  it('filters by upcoming and past using end times', async () => {
    listEvents.mockResolvedValue({
      events: [
        eventFixture('past-1', 'Past event', {
          starts_at: '2026-10-10T09:00:00Z',
          ends_at: '2026-10-10T11:00:00Z',
        }),
        eventFixture('upcoming-1', 'Upcoming event', {
          starts_at: '2026-10-17T10:00:00Z',
          ends_at: '2026-10-17T13:00:00Z',
        }),
      ],
    });
    const user = userEvent.setup();
    renderEvents(new Date('2026-10-17T12:00:00Z'));

    await screen.findByRole('cell', { name: /Past event/ });
    await user.click(screen.getByRole('button', { name: 'Upcoming' }));
    expect(screen.getByRole('cell', { name: /Upcoming event/ })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /Past event/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Past' }));
    expect(screen.getByRole('cell', { name: /Past event/ })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: /Upcoming event/ })).not.toBeInTheDocument();
  });
});
