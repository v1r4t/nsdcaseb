import { useEffect, useRef } from 'react'
import { Icon } from './icons'
import MenuBar from './MenuBar'

const TASKBAR = 30
const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export default function Window({
  win,
  app,
  active,
  compact,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  onResize,
  onMenuAction,
  children,
}) {
  const sectionRef = useRef(null)
  const dragRef = useRef(null)
  const resizeRef = useRef(null)
  const titleId = `window-title-${win.id}`

  useEffect(() => {
    if (active) sectionRef.current?.focus({ preventScroll: true })
  }, [active])

  const fromWindowButtons = (event) =>
    event.target instanceof Element && event.target.closest('.window__buttons')

  const startDrag = (event) => {
    if (event.button !== 0) return
    onFocus?.()
    // A press that starts on minimize/maximize/close must keep its own click
    // target. Capturing the pointer on the title bar here retargets pointerup
    // and click to the title bar, so the button handlers never fire.
    if (fromWindowButtons(event)) return
    if (compact || win.maximized) return
    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: win.x,
      y: win.y,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const moveDrag = (event) => {
    const drag = dragRef.current
    if (!drag) return
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight - TASKBAR
    const nextX = clamp(
      drag.x + event.clientX - drag.pointerX,
      -win.width + 96,
      viewportWidth - 96,
    )
    const nextY = clamp(drag.y + event.clientY - drag.pointerY, 0, viewportHeight - 24)
    onMove?.(win.id, nextX, nextY)
  }

  const endDrag = () => {
    dragRef.current = null
  }

  const startResize = (event) => {
    if (event.button !== 0) return
    onFocus?.()
    resizeRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      width: win.width,
      height: win.height,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const moveResize = (event) => {
    const resize = resizeRef.current
    if (!resize) return
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight - TASKBAR
    const minWidth = app?.minWidth ?? 300
    const minHeight = app?.minHeight ?? 180
    const nextWidth = clamp(
      resize.width + event.clientX - resize.pointerX,
      minWidth,
      Math.max(minWidth, viewportWidth - win.x - 8),
    )
    const nextHeight = clamp(
      resize.height + event.clientY - resize.pointerY,
      minHeight,
      Math.max(minHeight, viewportHeight - win.y - 8),
    )
    onResize?.(win.id, nextWidth, nextHeight)
  }

  const endResize = () => {
    resizeRef.current = null
  }

  const className = [
    'window',
    active ? 'window--active' : 'window--inactive',
    win.maximized ? 'window--maximized' : '',
    win.dialog ? 'window--dialog' : '',
    compact ? 'window--compact' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const style =
    win.maximized || compact
      ? { zIndex: win.z }
      : { left: win.x, top: win.y, width: win.width, height: win.height, zIndex: win.z }

  return (
    <section
      className={className}
      style={style}
      role={win.dialog ? 'dialog' : 'region'}
      aria-labelledby={titleId}
      tabIndex={-1}
      ref={sectionRef}
      onPointerDown={() => onFocus?.()}
      onFocusCapture={() => {
        if (!active) onFocus?.()
      }}
    >
      <div
        className="window__titlebar"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(event) => {
          if (fromWindowButtons(event)) return
          if (!win.dialog) onToggleMaximize?.(win.id)
        }}
      >
        <Icon name={win.icon} size={16} />
        <h2 className="window__title" id={titleId}>
          {win.title}
        </h2>
        <div className="window__buttons">
          {!win.dialog && (
            <button
              type="button"
              className="window__btn"
              aria-label={`Minimize ${win.title}`}
              onClick={() => onMinimize?.(win.id)}
            >
              _
            </button>
          )}
          {!win.dialog && (
            <button
              type="button"
              className="window__btn window__btn--max"
              aria-label={`${win.maximized ? 'Restore' : 'Maximize'} ${win.title}`}
              onClick={() => onToggleMaximize?.(win.id)}
            >
              {win.maximized ? '❐' : '□'}
            </button>
          )}
          <button
            type="button"
            className="window__btn window__btn--close"
            aria-label={`Close ${win.title}`}
            onClick={() => onClose?.(win.id)}
          >
            ×
          </button>
        </div>
      </div>

      {app?.menus?.length ? (
        <MenuBar menus={app.menus} onAction={(action, item) => onMenuAction?.(win.id, action, item)} />
      ) : null}

      <div className="window__body" inert={!active}>
        {children}
      </div>

      {!win.dialog && !win.maximized && !compact && (
        <div
          className="window__grip"
          aria-hidden="true"
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        />
      )}
    </section>
  )
}
