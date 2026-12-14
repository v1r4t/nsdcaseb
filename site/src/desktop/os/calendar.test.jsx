import { describe, expect, it } from 'vitest'
import {
  buildMonthGrid,
  formatDateTime,
  formatDayLabel,
  formatLongDate,
  formatMonthTitle,
  groupEventsByDay,
  shiftMonth,
  summarizeDayEvents,
} from './calendar'

describe('shiftMonth', () => {
  it('rolls forward and backward across year boundaries', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 })
    expect(shiftMonth(2026, 6, -7)).toEqual({ year: 2025, month: 11 })
    expect(shiftMonth(2026, 6, 7)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth(2026, 6, 0)).toEqual({ year: 2026, month: 6 })
  })
})

describe('buildMonthGrid', () => {
  it('starts on Monday and pads adjacent-month days into full weeks', () => {
    const grid = buildMonthGrid(2026, 12)
    expect(grid.title).toBe('December 2026')
    expect(grid.weeks).toHaveLength(5)
    expect(grid.days).toHaveLength(35)
    expect(grid.weeks.flat()).toEqual(grid.days)
    expect(grid.days[0]).toMatchObject({ key: '2026-11-30', day: 30, inMonth: false })
    expect(grid.days[1]).toMatchObject({ key: '2026-12-01', day: 1, inMonth: true })
    expect(grid.days[34]).toMatchObject({ key: '2027-01-03', day: 3, inMonth: false })
    for (const week of grid.weeks) {
      expect(week).toHaveLength(7)
    }
    expect(grid.days.filter((day) => day.inMonth)).toHaveLength(31)
    expect(grid.days[0].key < grid.days[1].key).toBe(true)
  })

  it('handles leap February with the 29th inside the month', () => {
    const leap = buildMonthGrid(2024, 2)
    expect(leap.weeks).toHaveLength(5)
    expect(leap.days.find((day) => day.key === '2024-02-29')).toMatchObject({
      year: 2024,
      month: 2,
      day: 29,
      inMonth: true,
    })
    expect(leap.days.filter((day) => day.inMonth)).toHaveLength(29)
    expect(leap.days[0]).toMatchObject({ key: '2024-01-29', inMonth: false })
    expect(leap.days[leap.days.length - 1]).toMatchObject({
      key: '2024-03-03',
      inMonth: false,
    })

    const common = buildMonthGrid(2023, 2)
    expect(common.days.filter((day) => day.inMonth)).toHaveLength(28)
    expect(common.days.some((day) => day.month === 2 && day.day === 29)).toBe(false)
  })

  it('supports 4-, 5- and 6-week months including a 6-week year rollover', () => {
    // February 2021 starts on Monday and has 28 days: exactly four weeks.
    const fourWeeks = buildMonthGrid(2021, 2)
    expect(fourWeeks.weeks).toHaveLength(4)
    expect(fourWeeks.days).toHaveLength(28)
    expect(fourWeeks.days[0]).toMatchObject({ key: '2021-02-01', inMonth: true })
    expect(fourWeeks.days[27]).toMatchObject({ key: '2021-02-28', inMonth: true })

    // August 2026 starts on Saturday: six weeks spanning July and September.
    const sixWeeks = buildMonthGrid(2026, 8)
    expect(sixWeeks.weeks).toHaveLength(6)
    expect(sixWeeks.days).toHaveLength(42)
    expect(sixWeeks.days[0]).toMatchObject({ key: '2026-07-27', inMonth: false })
    expect(sixWeeks.days[41]).toMatchObject({ key: '2026-09-06', inMonth: false })

    expect(buildMonthGrid(2026, 12).weeks).toHaveLength(5)
  })
})

describe('calendar formatting', () => {
  it('formats month titles and full date labels deterministically', () => {
    expect(formatMonthTitle(2026, 12)).toBe('December 2026')
    expect(formatLongDate(new Date(2026, 11, 14, 22, 30))).toBe(
      'Monday, 14 December 2026',
    )
    expect(formatDayLabel({ year: 2024, month: 2, day: 29 })).toBe(
      'Thursday, 29 February 2024',
    )
    expect(formatDateTime(new Date(2026, 11, 14, 22, 30))).toContain(
      'Monday, 14 December 2026, ',
    )
  })

  it('appends the event count to day labels only when events exist', () => {
    const day = { year: 2026, month: 12, day: 14 }
    expect(formatDayLabel(day, 0)).toBe('Monday, 14 December 2026')
    expect(formatDayLabel(day, 1)).toBe('Monday, 14 December 2026, 1 event')
    expect(formatDayLabel(day, 2)).toBe('Monday, 14 December 2026, 2 events')
  })
})

describe('groupEventsByDay', () => {
  const event = (id, starts_at, ends_at, title = id) => ({ id, title, starts_at, ends_at })

  it('assigns events by IST calendar day even when the UTC date differs', () => {
    const grouped = groupEventsByDay([
      // 23:59 IST on 14 December.
      event('before-midnight', '2026-12-14T18:29:00.000Z', '2026-12-14T18:29:30.000Z'),
      // 00:00 IST on 15 December, still 14 December in UTC.
      event('at-midnight', '2026-12-14T18:30:00.000Z', '2026-12-14T19:30:00.000Z'),
    ])

    expect([...grouped.keys()].sort()).toEqual(['2026-12-14', '2026-12-15'])
    expect(grouped.get('2026-12-14').map((item) => item.id)).toEqual(['before-midnight'])
    expect(grouped.get('2026-12-15').map((item) => item.id)).toEqual(['at-midnight'])
  })

  it('places multi-day events on every IST day they span, including month boundaries', () => {
    const grouped = groupEventsByDay([
      event('summit', '2026-12-14T10:00:00.000Z', '2026-12-16T10:00:00.000Z'),
      event('new-year', '2026-12-31T10:00:00.000Z', '2027-01-02T10:00:00.000Z'),
    ])

    expect(grouped.get('2026-12-14').map((item) => item.id)).toEqual(['summit'])
    expect(grouped.get('2026-12-15').map((item) => item.id)).toEqual(['summit'])
    expect(grouped.get('2026-12-16').map((item) => item.id)).toEqual(['summit'])
    expect(grouped.has('2026-12-17')).toBe(false)
    expect([...grouped.keys()].filter((key) => key.startsWith('2027-01'))).toEqual([
      '2027-01-01',
      '2027-01-02',
    ])
    expect(grouped.get('2026-12-31').map((item) => item.id)).toEqual(['new-year'])
  })

  it('keeps events ending before they start on their start day and skips invalid starts', () => {
    const grouped = groupEventsByDay([
      event('backwards', '2026-12-14T10:00:00.000Z', '2026-12-13T10:00:00.000Z'),
      event('invalid', 'not-a-date', '2026-12-14T10:00:00.000Z'),
      null,
    ])

    expect([...grouped.keys()]).toEqual(['2026-12-14'])
    expect(grouped.get('2026-12-14').map((item) => item.id)).toEqual(['backwards'])
  })

  it('ignores non-string or empty starts and falls back to the start day for bad or missing ends', () => {
    const grouped = groupEventsByDay([
      event('null-start', null, '2026-12-14T10:00:00.000Z'),
      event('numeric-start', 0, '2026-12-14T10:00:00.000Z'),
      { id: 'empty-start', title: 'empty', starts_at: '', ends_at: '2026-12-14T10:00:00.000Z' },
      event('bad-end', '2026-12-14T04:00:00.000Z', 'not-a-date'),
      { id: 'missing-end', title: 'missing', starts_at: '2026-12-14T05:00:00.000Z' },
      event('null-end', '2026-12-14T06:00:00.000Z', null),
    ])

    expect([...grouped.keys()]).toEqual(['2026-12-14'])
    expect(grouped.get('2026-12-14').map((item) => item.id)).toEqual([
      'bad-end',
      'missing-end',
      'null-end',
    ])
  })

  it('sorts events within a day by IST start time and leaves empty days absent', () => {
    const grouped = groupEventsByDay([
      event('later', '2026-12-14T12:00:00.000Z', '2026-12-14T13:00:00.000Z'),
      event('earlier', '2026-12-14T04:00:00.000Z', '2026-12-14T05:00:00.000Z'),
    ])

    expect(grouped.get('2026-12-14').map((item) => item.id)).toEqual(['earlier', 'later'])
    expect(grouped.get('2026-12-15')).toBeUndefined()
  })
})

describe('summarizeDayEvents', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))

  it('returns an empty summary for a day with no events', () => {
    expect(summarizeDayEvents([])).toEqual({ items: [], moreCount: 0 })
  })

  it('caps the list at three events by default and counts the rest', () => {
    const result = summarizeDayEvents(items)
    expect(result.items.map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(result.moreCount).toBe(2)

    expect(summarizeDayEvents(items.slice(0, 3))).toEqual({
      items: items.slice(0, 3),
      moreCount: 0,
    })
    expect(summarizeDayEvents(items, 1)).toEqual({ items: [items[0]], moreCount: 4 })
  })
})
