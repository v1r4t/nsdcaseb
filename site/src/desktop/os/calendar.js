import { istDateKey } from '../../lib/event-filters'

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

/** Maximum number of events listed in the calendar flyout day detail. */
const DAY_EVENT_LIMIT = 3

function pad2(value) {
  return String(value).padStart(2, '0')
}

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Next `YYYY-MM-DD` key using pure UTC date math, or null when malformed. */
function nextDayKey(key) {
  const match = DAY_KEY_RE.exec(key)
  if (!match) return null
  const next = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) + MS_PER_DAY,
  )
  return dateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate())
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

export function formatDayLabel({ year, month, day }, eventCount = 0) {
  const weekday = WEEKDAY_FULL[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7]
  const label = `${weekday}, ${day} ${MONTH_NAMES[month - 1]} ${year}`
  if (!(eventCount > 0)) return label
  return `${label}, ${eventCount} event${eventCount === 1 ? '' : 's'}`
}

function eventStartMs(event) {
  const value = Date.parse(event.starts_at)
  return Number.isNaN(value) ? 0 : value
}

/**
 * Group events by IST calendar day key (`YYYY-MM-DD`).
 *
 * Day keys come from `istDateKey` (Asia/Kolkata), never the browser timezone,
 * so a UTC instant that crosses IST midnight lands on the Bengaluru day.
 * Multi-day events are added to every IST day from their start day through
 * their end day inclusive (both endpoints in IST). An invalid or earlier end
 * date falls back to the start day only. Events with an unparseable start are
 * skipped. Each day's events are sorted by start time, preserving input order
 * on ties.
 */
export function groupEventsByDay(events) {
  const grouped = new Map()
  for (const event of events ?? []) {
    if (!event) continue
    if (typeof event.starts_at !== 'string' || !event.starts_at) continue
    const startKey = istDateKey(event.starts_at)
    if (!startKey) continue
    const endKey =
      typeof event.ends_at === 'string' && event.ends_at ? istDateKey(event.ends_at) : null
    const lastKey = endKey && endKey >= startKey ? endKey : startKey
    let cursor = startKey
    while (cursor && cursor <= lastKey) {
      const dayEvents = grouped.get(cursor)
      if (dayEvents) dayEvents.push(event)
      else grouped.set(cursor, [event])
      if (cursor === lastKey) break
      cursor = nextDayKey(cursor)
    }
  }
  for (const dayEvents of grouped.values()) {
    dayEvents.sort((a, b) => eventStartMs(a) - eventStartMs(b))
  }
  return grouped
}

/**
 * Cap a day's events for the detail panel: at most `limit` items plus the
 * count of hidden events for the "+N more" line.
 */
export function summarizeDayEvents(events, limit = DAY_EVENT_LIMIT) {
  const safeLimit = Math.max(0, limit)
  const items = (events ?? []).slice(0, safeLimit)
  return {
    items,
    moreCount: Math.max(0, (events?.length ?? 0) - items.length),
  }
}

export function formatTime(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(date) {
  return `${formatLongDate(date)}, ${formatTime(date)}`
}
