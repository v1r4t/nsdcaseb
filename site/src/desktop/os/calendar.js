export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const WEEKDAY_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]
export const MONTH_NAMES = [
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
]

const MS_PER_DAY = 24 * 60 * 60 * 1000

function pad2(value) {
  return String(value).padStart(2, '0')
}

export function dateKey(year, month, day) {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`
}

export function formatMonthTitle(year, month) {
  return `${MONTH_NAMES[month - 1] ?? String(month)} ${year}`
}

/** Add a signed month delta, rolling the year over as needed. */
export function shiftMonth(year, month, delta) {
  const total = year * 12 + (month - 1) + delta
  const nextYear = Math.floor(total / 12)
  return { year: nextYear, month: total - nextYear * 12 + 1 }
}

/** True when both dates are valid and fall on the same local calendar day. */
export function sameDay(a, b) {
  if (!(a instanceof Date) || !(b instanceof Date)) return false
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return false
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/**
 * Build a Monday-first month grid padded with adjacent-month days so every
 * week is complete. Uses UTC date math so the grid never shifts with the zone.
 */
export function buildMonthGrid(year, month) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const leading = (firstWeekday + 6) % 7
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const trailing = (7 - ((leading + daysInMonth) % 7)) % 7
  const startUtc = Date.UTC(year, month - 1, 1 - leading)
  const days = []

  for (let index = 0; index < leading + daysInMonth + trailing; index += 1) {
    const date = new Date(startUtc + index * MS_PER_DAY)
    const y = date.getUTCFullYear()
    const m = date.getUTCMonth() + 1
    const d = date.getUTCDate()
    days.push({
      key: dateKey(y, m, d),
      year: y,
      month: m,
      day: d,
      inMonth: y === year && m === month,
    })
  }

  const weeks = []
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7))
  }

  return {
    title: formatMonthTitle(year, month),
    weeks,
    days,
  }
}

export function formatLongDate(date) {
  const weekday = WEEKDAY_FULL[(date.getDay() + 6) % 7]
  return `${weekday}, ${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`
}

export function formatDayLabel({ year, month, day }) {
  const weekday = WEEKDAY_FULL[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7]
  return `${weekday}, ${day} ${MONTH_NAMES[month - 1]} ${year}`
}

export function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(date) {
  return `${formatLongDate(date)}, ${formatTime(date)}`
}
