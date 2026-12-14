import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from './ui'
import {
  WEEKDAY_FULL,
  WEEKDAY_SHORT,
  buildMonthGrid,
  formatDateTime,
  formatDayLabel,
  sameDay,
  shiftMonth,
} from './calendar'

export default function CalendarFlyout({ now, onClose }) {
  const dialogRef = useRef(null)
  const todayButtonRef = useRef(null)
  const [view, setView] = useState(() => ({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  }))

  const grid = useMemo(() => buildMonthGrid(view.year, view.month), [view.year, view.month])

  useEffect(() => {
    todayButtonRef.current?.focus()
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
  }

  const goToToday = () => {
    setView({ year: now.getFullYear(), month: now.getMonth() + 1 })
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
                const isToday = sameDay(new Date(day.year, day.month - 1, day.day), now)
                const classes = ['calendar-flyout__day']
                if (!day.inMonth) classes.push('calendar-flyout__day--outside')
                if (isToday) classes.push('calendar-flyout__day--today')
                return (
                  <td
                    key={day.key}
                    role="gridcell"
                    className={classes.join(' ')}
                    aria-label={formatDayLabel(day)}
                    aria-current={isToday ? 'date' : undefined}
                  >
                    <span aria-hidden="true">{day.day}</span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="calendar-flyout__footer">{formatDateTime(now)}</footer>
    </div>
  )
}
