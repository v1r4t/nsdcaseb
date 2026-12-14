import { Icon } from './icons'
import { Button } from './ui'
import { useClock } from './useClock'
import { useWindows } from './WindowManager'
import { useWindowActions } from './useWindowActions'

export default function Taskbar({ startOpen, onToggleStart }) {
  const { windows, activeId } = useWindows()
  const { focusAndSync } = useWindowActions()
  const now = useClock()
  const items = windows.filter((win) => !win.dialog)
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  return (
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
        <span className="taskbar__clock" title={now.toDateString()}>
          {time}
        </span>
      </div>
    </div>
  )
}
