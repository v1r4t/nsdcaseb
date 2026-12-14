import { useCallback, useRef, useState } from 'react'
import CalendarFlyout from './CalendarFlyout'
import { formatDateTime, formatLongDate, formatTime } from './calendar'
import { Icon } from './icons'
import { Button } from './ui'
import { useClock } from './useClock'
import { useWindows } from './WindowManager'
import { useWindowActions } from './useWindowActions'

export default function Taskbar({ startOpen, onToggleStart }) {
  const { windows, activeId } = useWindows()
  const { focusAndSync } = useWindowActions()
  const now = useClock()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const clockButtonRef = useRef(null)
  const items = windows.filter((win) => !win.dialog)
  const time = formatTime(now)

  const closeCalendar = useCallback(() => {
    setCalendarOpen(false)
    clockButtonRef.current?.focus()
    // An outside click moves focus to the page body after pointerdown; put it
    // back on the clock unless the user deliberately focused another control.
    window.setTimeout(() => {
      const active = document.activeElement
      if (
        !active ||
        active === document.body ||
        active === document.documentElement ||
        !active.isConnected
      ) {
        clockButtonRef.current?.focus()
      }
    }, 0)
  }, [])

  const toggleCalendar = () => {
    if (calendarOpen) closeCalendar()
    else setCalendarOpen(true)
  }

  return (
    <>
      <div className="taskbar" role="toolbar" aria-label="Taskbar">
        <Button
          className={`taskbar__start ${startOpen ? 'taskbar__start--open' : ''}`}
          data-start-button="true"
          aria-expanded={startOpen}
          aria-controls="start-menu"
          onClick={onToggleStart}
        >
          <Icon name="start" size={16} />
          <span>Start</span>
        </Button>

        <div className="taskbar__divider" aria-hidden="true" />

        <div className="taskbar__windows">
          {items.map((win) => (
            <Button
              key={win.id}
              className="taskbar__window"
              aria-pressed={activeId === win.id}
              title={win.title}
              onClick={() => focusAndSync(win.id)}
            >
              <Icon name={win.icon} size={16} />
              <span>{win.title}</span>
            </Button>
          ))}
        </div>

        <div className="taskbar__tray">
          <Icon name="speaker" size={16} />
          <Button
            ref={clockButtonRef}
            className="taskbar__clock"
            data-clock-button="true"
            aria-haspopup="dialog"
            aria-expanded={calendarOpen}
            aria-controls="calendar-flyout"
            aria-label={`Open calendar, ${formatDateTime(now)}`}
            title={formatLongDate(now)}
            onClick={toggleCalendar}
          >
            <span className="taskbar__clock-time">{time}</span>
            <span className="taskbar__clock-caret" aria-hidden="true">
              ▾
            </span>
          </Button>
        </div>
      </div>

      {calendarOpen && <CalendarFlyout now={now} onClose={closeCalendar} />}
    </>
  )
}
