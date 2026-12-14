import { describe, expect, it } from 'vitest'
import {
  buildMonthGrid,
  formatDateTime,
  formatDayLabel,
  formatLongDate,
  formatMonthTitle,
  sameDay,
  shiftMonth,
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

describe('sameDay', () => {
  it('compares local calendar days and rejects invalid or missing dates', () => {
    expect(
      sameDay(new Date(2026, 11, 14, 0, 1), new Date(2026, 11, 14, 23, 59)),
    ).toBe(true)
    expect(sameDay(new Date(2026, 11, 14), new Date(2026, 11, 15))).toBe(false)
    expect(sameDay(new Date(2026, 11, 14), null)).toBe(false)
    expect(sameDay(new Date('invalid'), new Date(2026, 11, 14))).toBe(false)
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
})
