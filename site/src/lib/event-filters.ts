/**
 * Pure search, range, sort and month-grid helpers for the desktop Events app.
 *
 * Event day assignment reuses the IST formatter from ./events so the calendar
 * and the list agree on which Bengaluru date an event falls on.
 */

import { eventDateParts } from './events';
import type { EventSummary } from './events';
import { fuzzyMatch } from './search';

export type EventRange = 'all' | 'upcoming' | 'past';
export type EventSort = 'date-asc' | 'date-desc';

export interface EventFilterOptions {
  /** Free text matched against title, description and venue. */
  query?: string;
  range?: EventRange;
  /** IST calendar day (`YYYY-MM-DD`) to restrict to. */
  day?: string | null;
  /** Reference instant for upcoming/past; defaults to now. */
  now?: Date;
}

export interface DayParts {
  year: number;
  month: number;
  day: number;
}

export interface MonthRef {
  year: number;
  /** 1-12 */
  month: number;
}

export interface CalendarDay extends DayParts {
  /** `YYYY-MM-DD` */
  key: string;
  inMonth: boolean;
}

export interface MonthGrid extends MonthRef {
  title: string;
  /** Full weeks (Monday first), each with 7 days. */
  weeks: CalendarDay[][];
  days: CalendarDay[];
}

const MONTH_NUMBERS: Record<string, string> = {
  JAN: '01',
  FEB: '02',
  MAR: '03',
  APR: '04',
  MAY: '05',
  JUN: '06',
  JUL: '07',
  AUG: '08',
  SEP: '09',
  OCT: '10',
  NOV: '11',
  DEC: '12',
};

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

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** IST calendar day (`YYYY-MM-DD`) for an event instant, or null when invalid. */
export function istDateKey(iso: string): string | null {
  const parts = eventDateParts(iso);
  if (!parts) return null;
  // Some Intl locales emit "Sept" for September; normalise to the first 3 letters.
  const month = MONTH_NUMBERS[parts.mon.slice(0, 3).toUpperCase()];
  if (!month) return null;
  return `${parts.year}-${month}-${parts.day}`;
}

/** IST calendar day (`YYYY-MM-DD`) for a reference instant. */
export function istTodayKey(now: Date): string | null {
  if (Number.isNaN(now.getTime())) return null;
  return istDateKey(now.toISOString());
}

function tokenize(query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  return trimmed.length === 0 ? [] : trimmed.split(/\s+/);
}

function matchesQuery(event: EventSummary, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = [event.title, event.description, event.venue ?? ''].join('\n');
  // Reuse the shared palette matcher rather than maintaining a second matcher.
  return tokens.every((token) => fuzzyMatch(token, haystack) !== null);
}

function endTimestamp(event: Pick<EventSummary, 'ends_at'>): number | null {
  const end = Date.parse(event.ends_at);
  return Number.isNaN(end) ? null : end;
}

/** True when the event's end instant is strictly before `now`. */
export function isEventPast(
  event: Pick<EventSummary, 'ends_at'>,
  now: Date = new Date(),
): boolean {
  const end = endTimestamp(event);
  return end !== null && end < now.getTime();
}

/** True when the event has not ended yet (`ends_at >= now`). */
export function isEventUpcoming(
  event: Pick<EventSummary, 'ends_at'>,
  now: Date = new Date(),
): boolean {
  const end = endTimestamp(event);
  return end !== null && end >= now.getTime();
}

function matchesRange(
  event: Pick<EventSummary, 'ends_at'>,
  range: EventRange,
  nowMs: number,
): boolean {
  if (range === 'all') return true;
  const end = endTimestamp(event);
  if (end === null) return false;
  return range === 'past' ? end < nowMs : end >= nowMs;
}

/** Filter events by query, upcoming/past range and optional IST day. */
export function filterEvents(
  events: readonly EventSummary[],
  options: EventFilterOptions = {},
): EventSummary[] {
  const tokens = tokenize(options.query ?? '');
  const range = options.range ?? 'all';
  const day = options.day ?? null;
  const nowMs = (options.now ?? new Date()).getTime();
  return events.filter((event) => {
    if (!matchesQuery(event, tokens)) return false;
    if (!matchesRange(event, range, nowMs)) return false;
    if (day && istDateKey(event.starts_at) !== day) return false;
    return true;
  });
}

function startTimestamp(event: Pick<EventSummary, 'starts_at'>): number | null {
  const start = Date.parse(event.starts_at);
  return Number.isNaN(start) ? null : start;
}

/**
 * Return a new array sorted by start date. Ties keep their input order and
 * unparseable dates sort last in both directions.
 */
export function sortEvents(
  events: readonly EventSummary[],
  sort: EventSort = 'date-asc',
): EventSummary[] {
  const decorated = events.map((event, index) => ({
    event,
    index,
    time: startTimestamp(event),
  }));
  decorated.sort((a, b) => {
    if (a.time === null || b.time === null) {
      if (a.time === b.time) return a.index - b.index;
      return a.time === null ? 1 : -1;
    }
    if (a.time !== b.time) {
      return sort === 'date-desc' ? b.time - a.time : a.time - b.time;
    }
    return a.index - b.index;
  });
  return decorated.map((item) => item.event);
}

export function parseDayKey(key: string | null | undefined): DayParts | null {
  if (!key) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function monthOfDayKey(key: string | null | undefined): MonthRef | null {
  const parts = parseDayKey(key);
  return parts ? { year: parts.year, month: parts.month } : null;
}

/** Add a signed month delta, rolling the year over as needed. */
export function shiftMonth(month: MonthRef, delta: number): MonthRef {
  const total = month.year * 12 + (month.month - 1) + delta;
  const year = Math.floor(total / 12);
  const monthIndex = total - year * 12;
  return { year, month: monthIndex + 1 };
}

export function formatDayLabel(day: DayParts): string {
  const name = MONTH_NAMES[day.month - 1] ?? String(day.month);
  return `${day.day} ${name} ${day.year}`;
}

export function formatDayKeyLabel(key: string): string | null {
  const parts = parseDayKey(key);
  return parts ? formatDayLabel(parts) : null;
}

/**
 * Build a Monday-first month grid padded with adjacent-month days to complete
 * weeks. Pure UTC date math so the result never depends on the viewer's zone.
 */
export function buildMonthGrid(year: number, month: number): MonthGrid {
  const firstUtc = Date.UTC(year, month - 1, 1);
  const firstWeekday = new Date(firstUtc).getUTCDay(); // 0 = Sunday ... 6 = Saturday
  const mondayOffset = (firstWeekday + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cellCount = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;
  const startUtc = Date.UTC(year, month - 1, 1 - mondayOffset);
  const days: CalendarDay[] = [];
  for (let i = 0; i < cellCount; i += 1) {
    const date = new Date(startUtc + i * MS_PER_DAY);
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const d = date.getUTCDate();
    days.push({
      key: `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`,
      year: y,
      month: m,
      day: d,
      inMonth: y === year && m === month,
    });
  }
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }
  return {
    year,
    month,
    title: `${MONTH_NAMES[month - 1] ?? String(month)} ${year}`,
    weeks,
    days,
  };
}
