import { describe, expect, it } from 'vitest';
import {
  buildAllDayIcs,
  buildIcs,
  escapeIcsText,
  foldIcsLine,
  googleCalendarUrl,
  icsFilename,
  isValidIcsRange,
} from './ics';
import type { AllDayIcsEvent, IcsEvent } from './ics';

const NOW = new Date('2026-03-01T00:00:00.000Z');

function timedEvent(overrides: Partial<IcsEvent> = {}): IcsEvent {
  return {
    id: 'evt-1',
    title: 'Hack night',
    description: 'Build something in an evening.',
    starts_at: '2026-03-26T18:00:00+05:30',
    ends_at: '2026-03-26T20:00:00+05:30',
    venue: 'Amrita Vishwa Vidyapeetham, Bengaluru',
    url: 'https://nsdcaseb.xyz/registrations/evt-1',
    ...overrides,
  };
}

function physicalLines(ics: string): string[] {
  return ics.split('\r\n').filter((line) => line.length > 0);
}

function unfold(ics: string): string {
  return ics.replace(/\r\n[ \t]/g, '');
}

describe('buildIcs', () => {
  it('converts an IST event to the correct UTC instants', () => {
    const ics = buildIcs(timedEvent(), NOW);
    // 18:00 IST = 12:30Z, 20:00 IST = 14:30Z.
    expect(ics).toContain('DTSTART:20260326T123000Z');
    expect(ics).toContain('DTEND:20260326T143000Z');
    expect(ics).toContain('DTSTAMP:20260301T000000Z');
    expect(ics).toContain('UID:evt-1@nsdcaseb.xyz');
    expect(ics).toContain('SUMMARY:Hack night');
    expect(ics).toContain('DESCRIPTION:Build something in an evening.');
    expect(ics).toContain('LOCATION:Amrita Vishwa Vidyapeetham\\, Bengaluru');
    expect(ics).toContain('URL:https://nsdcaseb.xyz/registrations/evt-1');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('keeps the UID stable across calls', () => {
    const first = buildIcs(timedEvent(), NOW);
    const second = buildIcs(timedEvent(), new Date('2026-04-01T12:00:00Z'));
    expect(first).toContain('UID:evt-1@nsdcaseb.xyz');
    expect(second).toContain('UID:evt-1@nsdcaseb.xyz');
  });

  it('escapes special characters in the UID and keeps the domain', () => {
    const ics = buildIcs(timedEvent({ id: 'a,b;c\\d' }), NOW);
    expect(ics).toContain('UID:a\\,b\\;c\\\\d@nsdcaseb.xyz');
  });

  it('rejects overflow dates such as 30 February', () => {
    expect(() =>
      buildIcs(timedEvent({ starts_at: '2026-02-30T10:00:00Z', ends_at: '2026-03-02T12:00:00Z' }), NOW),
    ).toThrow();
    expect(() =>
      buildIcs(timedEvent({ starts_at: '2026-02-30T10:00:00+05:30' }), NOW),
    ).toThrow();
  });

  it('rejects equal or reversed start and end times', () => {
    expect(() =>
      buildIcs(
        timedEvent({ starts_at: '2026-03-26T12:30:00Z', ends_at: '2026-03-26T12:30:00Z' }),
        NOW,
      ),
    ).toThrow();
    expect(() =>
      buildIcs(
        timedEvent({ starts_at: '2026-03-26T14:30:00Z', ends_at: '2026-03-26T12:30:00Z' }),
        NOW,
      ),
    ).toThrow();
  });

  it('escapes backslashes, semicolons, commas and newlines', () => {
    expect(escapeIcsText('a\\b; c, d\r\ne\nf')).toBe('a\\\\b\\; c\\, d\\ne\\nf');
    const ics = buildIcs(
      timedEvent({
        title: 'Talk: AI, ML; C\\C++',
        description: 'Line one, with comma;\nLine two\\end',
        venue: 'Room 1, Block B; floor 2',
      }),
      NOW,
    );
    expect(ics).toContain('SUMMARY:Talk: AI\\, ML\\; C\\\\C++');
    expect(ics).toContain('DESCRIPTION:Line one\\, with comma\\;\\nLine two\\\\end');
    expect(ics).toContain('LOCATION:Room 1\\, Block B\\; floor 2');
  });

  it('folds lines at 75 UTF-8 octets and unfolds cleanly', () => {
    const long = `${'A'.repeat(70)} ${'é'.repeat(80)}`;
    const ics = buildIcs(timedEvent({ description: long, venue: null }), NOW);
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    const continuation = physicalLines(ics).filter((line) => line.startsWith(' '));
    expect(continuation.length).toBeGreaterThan(0);
    expect(unfold(ics)).toContain(`DESCRIPTION:${long}`);
  });

  it('foldIcsLine leaves short lines untouched', () => {
    expect(foldIcsLine('SUMMARY:short')).toBe('SUMMARY:short');
  });
});

describe('isValidIcsRange', () => {
  it('accepts strictly parseable and increasing ranges', () => {
    expect(isValidIcsRange('2026-03-26T12:30:00Z', '2026-03-26T14:30:00Z')).toBe(true);
    expect(isValidIcsRange('2026-03-26T18:00:00+05:30', '2026-03-26T20:00:00+05:30')).toBe(true);
  });

  it('rejects malformed, overflow, equal and reversed ranges', () => {
    expect(isValidIcsRange('2030-06-01T10:00Z', '2030-06-01T12:00:00Z')).toBe(false);
    expect(isValidIcsRange('2026-02-30T10:00:00Z', '2026-03-02T12:00:00Z')).toBe(false);
    expect(isValidIcsRange('2026-03-26T12:30:00Z', '2026-03-26T12:30:00Z')).toBe(false);
    expect(isValidIcsRange('2026-03-26T14:30:00Z', '2026-03-26T12:30:00Z')).toBe(false);
  });
});

describe('icsFilename', () => {
  it('slugifies the title and uses the event date prefix', () => {
    expect(icsFilename('Hack night', '2026-03-26T18:00:00+05:30')).toBe(
      'hack-night-2026-03-26.ics',
    );
  });

  it('strips unsafe characters, trims dashes and caps the slug at 60 chars', () => {
    expect(icsFilename('  AI, ML & C++ / Talk!  ', '2026-03-26T10:00:00Z')).toBe(
      'ai-ml-c-talk-2026-03-26.ics',
    );
    expect(icsFilename('A'.repeat(80), '2026-03-26T10:00:00Z')).toBe(
      `${'a'.repeat(60)}-2026-03-26.ics`,
    );
  });

  it('falls back to event for an empty slug or invalid date', () => {
    expect(icsFilename('!!!', '2026-03-26')).toBe('event-2026-03-26.ics');
    expect(icsFilename('Hack night', 'not-a-date')).toBe('hack-night-event.ics');
  });
});

describe('buildAllDayIcs', () => {
  it('emits DATE values with an exclusive DTEND', () => {
    const event: AllDayIcsEvent = {
      id: 'evt-allday',
      title: 'Data workshop',
      description: 'Bring a laptop.',
      venue: 'Bengaluru',
      allDay: true,
      startDate: '2026-03-26',
      endDate: '2026-03-27',
    };
    const ics = buildAllDayIcs(event, NOW);
    expect(ics).toContain('DTSTART;VALUE=DATE:20260326');
    expect(ics).toContain('DTEND;VALUE=DATE:20260327');
    expect(ics).not.toContain('DTSTART:20260326T');
    expect(ics).toContain('UID:evt-allday@nsdcaseb.xyz');
    expect(ics).toContain('URL:https://nsdcaseb.xyz/registrations/evt-allday');
  });

  it('rejects malformed or non-increasing all-day dates', () => {
    const base: AllDayIcsEvent = {
      id: 'evt-allday',
      title: 'Workshop',
      allDay: true,
      startDate: '2026-03-26',
      endDate: '2026-03-27',
    };
    expect(() => buildAllDayIcs({ ...base, startDate: '2026-02-30' }, NOW)).toThrow();
    expect(() => buildAllDayIcs({ ...base, endDate: '2026-03-26' }, NOW)).toThrow();
  });
});

describe('googleCalendarUrl', () => {
  it('encodes title, UTC dates, location and description', () => {
    const url = googleCalendarUrl(timedEvent());
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      'https://calendar.google.com/calendar/render',
    );
    expect(parsed.searchParams.get('action')).toBe('TEMPLATE');
    expect(parsed.searchParams.get('text')).toBe('Hack night');
    expect(parsed.searchParams.get('dates')).toBe('20260326T123000Z/20260326T143000Z');
    expect(parsed.searchParams.get('location')).toBe('Amrita Vishwa Vidyapeetham, Bengaluru');
    expect(parsed.searchParams.get('details')).toBe('Build something in an evening.');
    // Percent-encoded query, not raw spaces or commas.
    expect(url).toContain('text=Hack%20night');
  });

  it('rejects overflow dates and equal or reversed times', () => {
    expect(() =>
      googleCalendarUrl(
        timedEvent({ starts_at: '2026-02-30T10:00:00Z', ends_at: '2026-03-02T12:00:00Z' }),
      ),
    ).toThrow();
    expect(() =>
      googleCalendarUrl(
        timedEvent({ starts_at: '2026-03-26T12:30:00Z', ends_at: '2026-03-26T12:30:00Z' }),
      ),
    ).toThrow();
    expect(() =>
      googleCalendarUrl(
        timedEvent({ starts_at: '2026-03-26T14:30:00Z', ends_at: '2026-03-26T12:30:00Z' }),
      ),
    ).toThrow();
  });

  it('supports the explicit all-day shape', () => {
    const url = googleCalendarUrl({
      id: 'evt-allday',
      title: 'Data workshop',
      allDay: true,
      startDate: '2026-03-26',
      endDate: '2026-03-27',
    });
    expect(new URL(url).searchParams.get('dates')).toBe('20260326/20260327');
  });
});
