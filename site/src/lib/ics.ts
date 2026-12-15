/**
 * Pure builders for adding an event to a calendar.
 *
 * `buildIcs` produces an RFC 5545 VCALENDAR/VEVENT document and
 * `googleCalendarUrl` produces the equivalent Google Calendar template link.
 * Both consume the same event shape (the API's UTC ISO instants) and convert
 * them to UTC (`Z`) so calendar apps localise them for the viewer.
 */

/** The subset of an event needed to build a timed calendar entry. */
export interface IcsEvent {
  id: string;
  title: string;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  venue?: string | null;
  /** Public event page; defaults to the canonical NSDC registration URL. */
  url?: string | null;
}

/**
 * Explicit all-day shape. `endDate` is exclusive per RFC 5545: a single-day
 * event on 26 March 2026 uses startDate 2026-03-26 and endDate 2026-03-27.
 */
export interface AllDayIcsEvent {
  id: string;
  title: string;
  description?: string | null;
  venue?: string | null;
  url?: string | null;
  allDay: true;
  /** First day in `YYYY-MM-DD` (inclusive). */
  startDate: string;
  /** Day after the last day in `YYYY-MM-DD` (exclusive). */
  endDate: string;
}

const DEFAULT_SITE_ORIGIN = 'https://nsdcaseb.xyz';

/** RFC 5545 TEXT escaping: backslash, newlines, semicolons and commas. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** `2026-03-26T18:00:00.000Z` -> `20260326T180000Z`. */
function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function parseDate(iso: string): Date {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(
      iso,
    );
  if (!match) throw new RangeError(`Invalid event date: ${iso}`);
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const y = Number(year);
  const mo = Number(month);
  const d = Number(day);
  const h = Number(hour);
  const mi = Number(minute);
  const s = Number(second);
  const ms = fraction ? Number(fraction.padEnd(3, '0')) : 0;
  const check = new Date(Date.UTC(y, mo - 1, d, h, mi, s, ms));
  if (
    h > 23 ||
    mi > 59 ||
    s > 59 ||
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== mo - 1 ||
    check.getUTCDate() !== d ||
    check.getUTCHours() !== h ||
    check.getUTCMinutes() !== mi ||
    check.getUTCSeconds() !== s ||
    check.getUTCMilliseconds() !== ms
  ) {
    throw new RangeError(`Invalid event date: ${iso}`);
  }
  let offsetMs = 0;
  if (zone !== 'Z') {
    const offsetHours = Number(zone.slice(1, 3));
    const offsetMinutes = Number(zone.slice(4, 6));
    if (offsetHours > 23 || offsetMinutes > 59) {
      throw new RangeError(`Invalid event date: ${iso}`);
    }
    const sign = zone.startsWith('+') ? 1 : -1;
    offsetMs = sign * (offsetHours * 60 + offsetMinutes) * 60_000;
  }
  const date = new Date(check.getTime() - offsetMs);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid event date: ${iso}`);
  return date;
}

/** True when both instants parse strictly and end is after start. */
export function isValidIcsRange(startsAt: string, endsAt: string): boolean {
  try {
    const starts = parseDate(startsAt);
    const ends = parseDate(endsAt);
    return ends.getTime() > starts.getTime();
  } catch {
    return false;
  }
}

/** Fold at 75 UTF-8 octets, continuing lines with a single leading space. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // Continuations spend one octet on the leading space, so the total line
    // (space + content) still stays within 75 octets.
    if (octets + size > 75) {
      parts.push(current);
      current = ' ';
      octets = 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join('\r\n');
}

/** `hack-night-2026-03-26.ics`; safe across filesystems. */
export function icsFilename(title: string, startsAt: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const day = /^\d{4}-\d{2}-\d{2}/.test(startsAt) ? startsAt.slice(0, 10) : 'event';
  return `${slug || 'event'}-${day}.ics`;
}

function eventUrl(event: { id: string; url?: string | null }): string {
  const explicit = event.url?.trim();
  if (explicit) return explicit.replace(/[\r\n]+/g, '');
  return `${DEFAULT_SITE_ORIGIN}/registrations/${encodeURIComponent(event.id)}`;
}

function validDateOnly(value: string, label: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Invalid ${label}: ${value}`);
  const [, year, month, day] = match;
  const check = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    check.getUTCFullYear() !== Number(year) ||
    check.getUTCMonth() !== Number(month) - 1 ||
    check.getUTCDate() !== Number(day)
  ) {
    throw new RangeError(`Invalid ${label}: ${value}`);
  }
  return `${year}${month}${day}`;
}

function buildDocument(lines: string[]): string {
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

function icsHeader(uid: string, now: Date): string[] {
  if (Number.isNaN(now.getTime())) throw new RangeError('Invalid DTSTAMP date');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NSDC//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toIcsUtc(now)}`,
  ];
}

function eventTail(event: { title: string; description?: string | null; venue?: string | null }, url: string): string[] {
  const lines = [`SUMMARY:${escapeIcsText(event.title)}`];
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.venue) lines.push(`LOCATION:${escapeIcsText(event.venue)}`);
  lines.push(`URL:${url}`, 'END:VEVENT', 'END:VCALENDAR');
  return lines;
}

function uidFor(id: string): string {
  return `${escapeIcsText(id.replace(/[\r\n]+/g, ''))}@nsdcaseb.xyz`;
}

/** Build a timed single-event VCALENDAR with UTC DTSTART/DTEND. */
export function buildIcs(event: IcsEvent, now: Date = new Date()): string {
  const starts = parseDate(event.starts_at);
  const ends = parseDate(event.ends_at);
  if (ends.getTime() <= starts.getTime()) {
    throw new RangeError('Event end must be after start');
  }
  return buildDocument([
    ...icsHeader(uidFor(event.id), now),
    `DTSTART:${toIcsUtc(starts)}`,
    `DTEND:${toIcsUtc(ends)}`,
    ...eventTail(event, eventUrl(event)),
  ]);
}

/** Build an all-day single-event VCALENDAR using RFC 5545 DATE values. */
export function buildAllDayIcs(event: AllDayIcsEvent, now: Date = new Date()): string {
  const start = validDateOnly(event.startDate, 'startDate');
  const end = validDateOnly(event.endDate, 'endDate');
  if (end <= start) {
    throw new RangeError('All-day endDate must be after startDate');
  }
  return buildDocument([
    ...icsHeader(uidFor(event.id), now),
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    ...eventTail(event, eventUrl(event)),
  ]);
}

function googleDateRange(event: IcsEvent | AllDayIcsEvent): string {
  if ('allDay' in event && event.allDay) {
    const start = validDateOnly(event.startDate, 'startDate');
    const end = validDateOnly(event.endDate, 'endDate');
    if (end <= start) throw new RangeError('All-day endDate must be after startDate');
    return `${start}/${end}`;
  }
  const timed = event as IcsEvent;
  const starts = parseDate(timed.starts_at);
  const ends = parseDate(timed.ends_at);
  if (ends.getTime() <= starts.getTime()) {
    throw new RangeError('Event end must be after start');
  }
  return `${toIcsUtc(starts)}/${toIcsUtc(ends)}`;
}

/** Google Calendar "Add event" template link with encoded parameters. */
export function googleCalendarUrl(event: IcsEvent | AllDayIcsEvent): string {
  const params: Array<[string, string]> = [
    ['action', 'TEMPLATE'],
    ['text', event.title],
    ['dates', googleDateRange(event)],
  ];
  if (event.description) params.push(['details', event.description]);
  if (event.venue) params.push(['location', event.venue]);
  const query = params
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  return `https://calendar.google.com/calendar/render?${query}`;
}
