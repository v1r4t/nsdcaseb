import { useEffect, useMemo, useRef, useState } from 'react'
import { formatEventTimeRange, listEvents } from '../../lib/events'
import { istTodayKey, monthOfDayKey } from '../../lib/event-filters'
import { Button } from './ui'
import {
  WEEKDAY_FULL,
  WEEKDAY_SHORT,
  buildMonthGrid,
  formatDateTime,
  formatDayLabel,
  groupEventsByDay,
  shiftMonth,
  summarizeDayEvents,
} from './calendar'

export default function CalendarFlyout({ now, onClose }) {
  const dialogRef = useRef(null)
  const todayButtonRef = useRef(null)
  const requestRef = useRef(null)
  const todayKey = istTodayKey(now)
  const todayMonth = monthOfDayKey(todayKey) ?? { year: 1970, month: 1 }
  const [view, setView] = useState(() => todayMonth)
  const [selectedDay, setSelectedDay] = useState(() => todayKey)
  const [events, setEvents] = useState([])
  const [eventsStatus, setEventsStatus] = useState('loading')

  const grid = useMemo(() => buildMonthGrid(view.year, view.month), [view.year, view.month])
  const eventsByDay = useMemo(() => groupEventsByDay(events), [events])
  const selectedDate = selectedDay
    ? grid.days.find((day) => day.key === selectedDay) ?? null
    : null
  const selectedEvents = selectedDay ? eventsByDay.get(selectedDay) ?? [] : []
  const { items, moreCount } = summarizeDayEvents(selectedEvents)

  useEffect(() => {
    todayButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    let active = true
    if (!requestRef.current) requestRef.current = listEvents()
    requestRef.current
      .then((data) => {
        if (!active) return
        setEvents(Array.isArray(data?.events) ? data.events : [])
        setEventsStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setEvents([])
        setEventsStatus('error')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onPointerDown = (event) => {
      if (event.target instanceof Element && event.target.closest('[data-clock-button]')) {
        return
      }
      if (!dialogRef.current?.contains(event.target)) onClose?.()
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const goToMonth = (delta) => {
    setView((current) => shiftMonth(current.year, current.month, delta))
    setSelectedDay(null)
  }

  const goToToday = () => {
    setView(todayMonth)
    setSelectedDay(todayKey)
  }

  return (
    <div
      className="calendar-flyout"
      id="calendar-flyout"
      role="dialog"
      aria-label="Calendar"
      ref={dialogRef}
    >
      <div className="calendar-flyout__header">
        <Button
          className="calendar-flyout__nav"
          aria-label="Previous month"
          onClick={() => goToMonth(-1)}
        >
          <span aria-hidden="true">‹</span>
        </Button>
        <h2 className="calendar-flyout__title" aria-live="polite">
          {grid.title}
        </h2>
        <Button
          className="calendar-flyout__nav"
          aria-label="Next month"
          onClick={() => goToMonth(1)}
        >
          <span aria-hidden="true">›</span>
        </Button>
        <Button
          ref={todayButtonRef}
          className="calendar-flyout__today"
          onClick={goToToday}
        >
          Today
        </Button>
      </div>

      <table
        className="calendar-flyout__grid"
        role="grid"
        aria-label={`${grid.title} calendar`}
      >
        <thead>
          <tr role="row">
            {WEEKDAY_SHORT.map((short, index) => (
              <th
                key={short}
                role="columnheader"
                scope="col"
                aria-label={WEEKDAY_FULL[index]}
              >
                <span aria-hidden="true">{short}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.weeks.map((week) => (
            <tr key={week[0].key} role="row">
              {week.map((day) => {
                const isToday = day.key === todayKey
                const isSelected = selectedDay === day.key
                const count = eventsByDay.get(day.key)?.length ?? 0
                const classes = ['calendar-flyout__day']
                if (!day.inMonth) classes.push('calendar-flyout__day--outside')
                if (isToday) classes.push('calendar-flyout__day--today')
                if (isSelected) classes.push('calendar-flyout__day--selected')
                return (
                  <td key={day.key} role="gridcell" className={classes.join(' ')}>
                    <button
                      type="button"
                      className="calendar-flyout__day-button"
                      aria-label={formatDayLabel(day, count)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      onClick={() => setSelectedDay(day.key)}
                    >
                      <span className="calendar-flyout__day-number" aria-hidden="true">
                        {day.day}
                      </span>
                      {count > 0 ? (
                        <span className="calendar-flyout__marker" aria-hidden="true" />
                      ) : null}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <section className="calendar-flyout__detail" aria-label="Day details" aria-live="polite">
        {selectedDate ? (
          <>
            <h3 className="calendar-flyout__detail-title">{formatDayLabel(selectedDate)}</h3>
            {eventsStatus === 'loading' ? (
              <p className="calendar-flyout__detail-note">Loading events…</p>
            ) : eventsStatus === 'error' ? (
              <p className="calendar-flyout__detail-note calendar-flyout__detail-note--error">
                {"Couldn't load events"}
              </p>
            ) : items.length === 0 ? (
              <p className="calendar-flyout__detail-note">No events on this date.</p>
            ) : (
              <>
                <ul className="calendar-flyout__events">
                  {items.map((event) => {
                    const time = formatEventTimeRange(event.starts_at, event.ends_at)
                    return (
                      <li key={event.id} className="calendar-flyout__event">
                        <span className="calendar-flyout__event-title">{event.title}</span>
                        {time ? (
                          <span className="calendar-flyout__event-time">{time}</span>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
                {moreCount > 0 ? (
                  <p className="calendar-flyout__more">+{moreCount} more</p>
                ) : null}
              </>
            )}
          </>
        ) : (
          <p className="calendar-flyout__detail-note">Select a date to see events.</p>
        )}
      </section>

      <footer className="calendar-flyout__footer">{formatDateTime(now)}</footer>
    </div>
  )
}
