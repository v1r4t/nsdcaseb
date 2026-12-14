import { describe, expect, it } from 'vitest';
import type { EventSummary } from './events';
import {
  buildMonthGrid,
  filterEvents,
  formatDayKeyLabel,
  isEventPast,
  isEventUpcoming,
  istDateKey,
  istTodayKey,
  monthOfDayKey,
  shiftMonth,
  sortEvents,
} from './event-filters';

function makeEvent(id: string, overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    id,
    title: `Event ${id}`,
    description: '',
    starts_at: '2026-10-17T09:00:00Z',
    ends_at: '2026-10-17T11:00:00Z',
    reg_opens_at: '2026-10-01T00:00:00Z',
    reg_closes_at: '2026-10-16T23:59:59Z',
    capacity: 20,
    spots_left: 10,
    registration_open: true,
    venue: null,
    poster_url: null,
    poster_variants: null,
    mine: null,
    ...overrides,
  };
}

function weekdayOfKey(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

describe('event search and day filter', () => {
  const events = [
    makeEvent('title', { title: 'React Workshop', venue: 'Bengaluru' }),
    makeEvent('description', { title: 'Demo Day', description: 'Beginners welcome to build' }),
    makeEvent('venue', { title: 'Open House', venue: 'Ganga Hall' }),
  ];

  it('matches title, description and venue case-insensitively', () => {
    expect(filterEvents(events, { query: 'WORKSHOP' }).map((e) => e.id)).toEqual(['title']);
    expect(filterEvents(events, { query: 'beginners' }).map((e) => e.id)).toEqual(['description']);
    expect(filterEvents(events, { query: 'ganga HALL' }).map((e) => e.id)).toEqual(['venue']);
  });

  it('requires all query tokens to match and returns nothing for nonsense', () => {
    expect(filterEvents(events, { query: 'react bengaluru' }).map((e) => e.id)).toEqual(['title']);
    expect(filterEvents(events, { query: 'react zzzzz' })).toEqual([]);
    expect(filterEvents(events, { query: 'qqqqzzzzxxxx' })).toEqual([]);
    expect(filterEvents(events, { query: '   ' })).toHaveLength(3);
  });

  it('filters by IST calendar day rather than UTC day', () => {
    // 20:00Z on 16 Oct is 01:30 IST on 17 Oct.
    const lateEvent = makeEvent('late', { starts_at: '2025-10-16T20:00:00Z' });
    expect(filterEvents([lateEvent], { day: '2025-10-17' }).map((e) => e.id)).toEqual(['late']);
    expect(filterEvents([lateEvent], { day: '2025-10-16' })).toEqual([]);
  });

  it('filters by a September IST day', () => {
    const septEvent = makeEvent('sept', { starts_at: '2026-09-17T09:00:00Z' });
    expect(filterEvents([septEvent], { day: '2026-09-17' }).map((e) => e.id)).toEqual(['sept']);
    expect(filterEvents([septEvent], { day: '2026-09-18' })).toEqual([]);
  });
});

describe('upcoming and past ranges', () => {
  const now = new Date('2026-10-17T12:00:00Z');
  const events = [
    makeEvent('ended-before', { ends_at: '2026-10-17T11:59:59Z' }),
    makeEvent('ends-exactly-now', { ends_at: '2026-10-17T12:00:00Z' }),
    makeEvent('ends-after', { ends_at: '2026-10-17T12:00:01Z' }),
    makeEvent('ist-offset-past', { ends_at: '2026-10-17T17:29:59+05:30' }),
    makeEvent('ist-offset-boundary', { ends_at: '2026-10-17T17:30:00+05:30' }),
    makeEvent('still-running', {
      starts_at: '2026-10-17T10:00:00Z',
      ends_at: '2026-10-17T13:00:00Z',
    }),
  ];

  it('uses the end instant as the boundary', () => {
    expect(isEventPast(events[0], now)).toBe(true);
    expect(isEventUpcoming(events[0], now)).toBe(false);
    // The exact end instant is still upcoming; strictly before it is past.
    expect(isEventPast(events[1], now)).toBe(false);
    expect(isEventUpcoming(events[1], now)).toBe(true);
    expect(isEventUpcoming(events[2], now)).toBe(true);
    expect(isEventPast(events[3], now)).toBe(true);
    expect(isEventUpcoming(events[4], now)).toBe(true);
  });

  it('partitions valid events between upcoming and past for the end time', () => {
    const upcoming = filterEvents(events, { range: 'upcoming', now }).map((e) => e.id);
    const past = filterEvents(events, { range: 'past', now }).map((e) => e.id);
    expect(upcoming).toEqual([
      'ends-exactly-now',
      'ends-after',
      'ist-offset-boundary',
      'still-running',
    ]);
    expect(past).toEqual(['ended-before', 'ist-offset-past']);
    expect(upcoming.length + past.length).toBe(events.length);
    expect(filterEvents(events, { range: 'all', now })).toHaveLength(events.length);
  });

  it('leaves events with invalid end times only in the all range', () => {
    const broken = makeEvent('broken', { ends_at: 'not-a-date' });
    expect(filterEvents([broken], { range: 'all', now })).toHaveLength(1);
    expect(filterEvents([broken], { range: 'upcoming', now })).toEqual([]);
    expect(filterEvents([broken], { range: 'past', now })).toEqual([]);
  });
});

describe('sortEvents', () => {
  const events = [
    makeEvent('late', { starts_at: '2026-10-20T09:00:00Z' }),
    makeEvent('early-a', { starts_at: '2026-10-10T09:00:00Z' }),
    makeEvent('early-b', { starts_at: '2026-10-10T09:00:00Z' }),
    makeEvent('middle', { starts_at: '2026-10-17T09:00:00Z' }),
  ];

  it('sorts by start date ascending and descending', () => {
    expect(sortEvents(events, 'date-asc').map((e) => e.id)).toEqual([
      'early-a',
      'early-b',
      'middle',
      'late',
    ]);
    expect(sortEvents(events, 'date-desc').map((e) => e.id)).toEqual([
      'late',
      'middle',
      'early-a',
      'early-b',
    ]);
  });

  it('keeps the default ascending order and stable ties', () => {
    expect(sortEvents(events).map((e) => e.id)).toEqual(['early-a', 'early-b', 'middle', 'late']);
    expect(sortEvents(events, 'date-desc').filter((e) => e.id.startsWith('early')).map((e) => e.id))
      .toEqual(['early-a', 'early-b']);
  });
});

describe('month grid', () => {
  it('builds a Monday-first October 2026 grid with padded adjacent days', () => {
    const grid = buildMonthGrid(2026, 10);
    expect(grid.title).toBe('October 2026');
    expect(grid.weeks).toHaveLength(5);
    expect(grid.days).toHaveLength(35);
    expect(grid.weeks.every((week) => week.length === 7)).toBe(true);
    expect(grid.days[0]).toMatchObject({ key: '2026-09-28', inMonth: false });
    expect(grid.days[3]).toMatchObject({ key: '2026-10-01', inMonth: true });
    expect(grid.days[33]).toMatchObject({ key: '2026-10-31', inMonth: true });
    expect(grid.days[34]).toMatchObject({ key: '2026-11-01', inMonth: false });
    expect(grid.days.filter((day) => day.inMonth)).toHaveLength(31);
  });

  it('pads a month that spans six weeks (March 2026)', () => {
    const grid = buildMonthGrid(2026, 3);
    expect(grid.weeks).toHaveLength(6);
    expect(grid.days).toHaveLength(42);
    expect(grid.days[0].key).toBe('2026-02-23');
    expect(grid.days[6]).toMatchObject({ key: '2026-03-01', inMonth: true });
    expect(grid.days[41].key).toBe('2026-04-05');
    expect(grid.days.filter((day) => day.inMonth)).toHaveLength(31);
  });

  it('includes a leap day and starts on the right Monday (February 2024)', () => {
    const grid = buildMonthGrid(2024, 2);
    expect(grid.weeks).toHaveLength(5);
    expect(grid.days[0].key).toBe('2024-01-29');
    expect(grid.days[3]).toMatchObject({ key: '2024-02-01', inMonth: true });
    expect(grid.days[31]).toMatchObject({ key: '2024-02-29', inMonth: true });
    expect(grid.days[32]).toMatchObject({ key: '2024-03-01', inMonth: false });
    expect(grid.days.filter((day) => day.inMonth)).toHaveLength(29);
  });

  it('does not include 29 February in a non-leap year', () => {
    const grid = buildMonthGrid(2023, 2);
    expect(grid.days.some((day) => day.key === '2023-02-29')).toBe(false);
    expect(grid.days.filter((day) => day.inMonth)).toHaveLength(28);
  });

  it('starts every week on Monday and can produce a four-week grid', () => {
    const feb2027 = buildMonthGrid(2027, 2);
    expect(feb2027.weeks).toHaveLength(4);
    expect(feb2027.days[0].key).toBe('2027-02-01');
    for (const grid of [feb2027, buildMonthGrid(2026, 3), buildMonthGrid(2026, 10)]) {
      for (const week of grid.weeks) {
        expect(week).toHaveLength(7);
        expect(weekdayOfKey(week[0].key)).toBe(1);
        expect(weekdayOfKey(week[6].key)).toBe(0);
      }
    }
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthOfDayKey('2026-10-17')).toEqual({ year: 2026, month: 10 });
    expect(monthOfDayKey('not-a-day')).toBeNull();
    expect(formatDayKeyLabel('2024-02-29')).toBe('29 February 2024');
    expect(formatDayKeyLabel('bad')).toBeNull();
  });
});

describe('IST day keys', () => {
  it.each([
    ['01', '2026-01-15'],
    ['02', '2026-02-15'],
    ['03', '2026-03-15'],
    ['04', '2026-04-15'],
    ['05', '2026-05-15'],
    ['06', '2026-06-15'],
    ['07', '2026-07-15'],
    ['08', '2026-08-15'],
    ['09', '2026-09-15'],
    ['10', '2026-10-15'],
    ['11', '2026-11-15'],
    ['12', '2026-12-15'],
  ])('maps month %s to its IST day key', (month, expected) => {
    expect(istDateKey(`2026-${month}-15T09:00:00Z`)).toBe(expected);
  });

  it('reuses the IST formatter and handles midnight rollover', () => {
    expect(istDateKey('2025-10-16T20:00:00Z')).toBe('2025-10-17');
    expect(istDateKey('2025-10-16T18:29:59Z')).toBe('2025-10-16');
    expect(istDateKey('not-a-date')).toBeNull();
    expect(istTodayKey(new Date('2025-10-16T20:00:00Z'))).toBe('2025-10-17');
    expect(istTodayKey(new Date('invalid'))).toBeNull();
  });

  it('handles September as a valid IST day and month', () => {
    expect(istTodayKey(new Date('2026-09-15T08:00:00Z'))).toBe('2026-09-15');
    expect(monthOfDayKey(istTodayKey(new Date('2026-09-15T08:00:00Z')))).toEqual({
      year: 2026,
      month: 9,
    });
  });
});
