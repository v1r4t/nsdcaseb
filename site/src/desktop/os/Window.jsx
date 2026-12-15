import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import MenuBar from './MenuBar'
import { SWIPE_CLOSE_DURATION, swipeDismissal } from './swipe'
import { useMediaQuery } from './useMediaQuery'
import { MIN_HEIGHT, MIN_WIDTH, getWorkArea, snapZoneAt } from './WindowManager'

const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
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
  onCommitRect,
  onSnap,
  onRestoreRect,
  onSnapPreview,
  onMenuAction,
  children,
}) {
  const sectionRef = useRef(null)
  const dragRef = useRef(null)
  const resizeRef = useRef(null)
  const swipeRef = useRef(null)
  const dismissTimerRef = useRef(null)
  const previewRef = useRef(onSnapPreview)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const reducedMotionRef = useRef(reducedMotion)
  const [swipeOffset, setSwipeOffset] = useState(0)
  const [dismissing, setDismissing] = useState(false)
  const titleId = `window-title-${win.id}`

  useEffect(() => {
    if (active) sectionRef.current?.focus({ preventScroll: true })
  }, [active])

  useEffect(() => {
    previewRef.current = onSnapPreview
  }, [onSnapPreview])

  useEffect(() => {
    reducedMotionRef.current = reducedMotion
  }, [reducedMotion])

  useEffect(
    () => () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current)
    },
    [],
  )

  useEffect(() => {
    if (compact) return
    swipeRef.current = null
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current)
      dismissTimerRef.current = null
    }
    setSwipeOffset(0)
    setDismissing(false)
  }, [compact])

  // A window can disappear mid-drag (menu close, route change); clear only a
  // preview that this window owns, and only when it actually unmounts. Parent
  // re-renders hand us a new callback identity, so the unmount effect must not
  // depend on it.
  useEffect(() => () => previewRef.current?.(null), [])

  const fromWindowButtons = (event) =>
    event.target instanceof Element && event.target.closest('.window__buttons')

  // The preview and the drop both consume the same helper, so the payload has
  // to carry the app minima as well as the zone.
  const previewFor = (zone) =>
    zone
      ? { zone, minWidth: app?.minWidth, minHeight: app?.minHeight }
      : null

  const startDrag = (event) => {
    const touchLike =
      event.pointerType === 'touch' ||
      event.pointerType === 'pen' ||
      !event.pointerType
    if (!touchLike && event.button !== 0) return
    onFocus?.()
    // A press that starts on minimize/maximize/close must keep its own click
    // target. Capturing the pointer on the title bar here retargets pointerup
    // and click to the title bar, so the button handlers never fire.
    if (fromWindowButtons(event)) return
    // Compact windows fill the screen and have no geometry to drag or snap,
    // but a downward title-bar swipe dismisses them on touch devices.
    if (compact) {
      if (event.pointerType === 'mouse') return
      swipeRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        currentX: event.clientX,
        currentY: event.clientY,
      }
      event.currentTarget.setPointerCapture?.(event.pointerId)
      return
    }

    const restoreRect = (win.maximized || win.snap) && win.prevRect ? win.prevRect : null
    const base = { x: win.x, y: win.y, width: win.width, height: win.height }

    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: base.x,
      y: base.y,
      width: base.width,
      height: base.height,
      moved: false,
      latest: null,
      zone: null,
      // The restore is deferred until the first pointer move so a plain click
      // on a maximized or snapped title bar still just focuses the window.
      restoreRect,
    }
    if (!win.dialog) onSnapPreview?.(null)
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const moveDrag = (event) => {
    const swipe = swipeRef.current
    if (
      swipe &&
      (event.pointerId === undefined || event.pointerId === swipe.pointerId)
    ) {
      swipe.currentX = event.clientX
      swipe.currentY = event.clientY
      const { offset } = swipeDismissal({
        deltaX: swipe.currentX - swipe.startX,
        deltaY: swipe.currentY - swipe.startY,
      })
      setSwipeOffset(offset)
      return
    }
    const drag = dragRef.current
    if (!drag) return
    const area = getWorkArea()
    const areaRight = area.x + area.width
    const areaBottom = area.y + area.height
    const maxX = areaRight - 96
    const minY = area.y
    const maxY = areaBottom - 24
    let dx = event.clientX - drag.pointerX
    let dy = event.clientY - drag.pointerY

    if (drag.restoreRect) {
      // Bring back the pre-snap size and anchor the restored title bar under
      // the pointer, then continue the drag from here.
      const restored = drag.restoreRect
      drag.restoreRect = null
      drag.pointerX = event.clientX
      drag.pointerY = event.clientY
      drag.x = clamp(
        event.clientX - restored.width / 2,
        area.x - restored.width + 96,
        maxX,
      )
      drag.y = clamp(event.clientY - 10, minY, maxY)
      drag.width = restored.width
      drag.height = restored.height
      drag.moved = true
      dx = 0
      dy = 0
      onRestoreRect?.(win.id)
    }

    // Use the width after a possible restore so a wider prevRect is not
    // clamped against the snapped width on the first move.
    const minX = area.x - drag.width + 96
    if (dx !== 0 || dy !== 0) drag.moved = true
    const nextX = clamp(drag.x + dx, minX, maxX)
    const nextY = clamp(drag.y + dy, minY, maxY)
    drag.latest = { x: nextX, y: nextY, width: drag.width, height: drag.height }

    // Dialogs do not snap; their centered geometry is their contract.
    const zone = win.dialog
      ? null
      : snapZoneAt(event.clientX - area.x, event.clientY - area.y, {
          width: area.width,
          height: area.height,
        })
    if (zone !== drag.zone) {
      drag.zone = zone
      onSnapPreview?.(previewFor(zone))
    }

    onMove?.(win.id, nextX, nextY)
  }

  const finishDrag = (applySnap) => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    if (!win.dialog) onSnapPreview?.(null)
    if (!drag.moved) return
    if (applySnap && drag.zone) {
      onSnap?.(win.id, drag.zone)
      return
    }
    // Fill keeps a full-height (snapped) window from being stored 16px short.
    onCommitRect?.(win.id, drag.latest, { fill: true })
  }

  const endTitlePointer = (event) => {
    const swipe = swipeRef.current
    if (
      swipe &&
      (event.pointerId === undefined || event.pointerId === swipe.pointerId)
    ) {
      swipeRef.current = null
      // The final pointer position can be newer than the last pointermove.
      // jsdom reports missing coordinates as 0/0, so only that pair uses the
      // stored position; a real edge-of-screen x=0 or y=0 stays authoritative.
      const hasPointerUpCoords =
        Number.isFinite(event.clientX) &&
        Number.isFinite(event.clientY) &&
        (event.clientX !== 0 || event.clientY !== 0)
      const endX = hasPointerUpCoords ? event.clientX : swipe.currentX
      const endY = hasPointerUpCoords ? event.clientY : swipe.currentY
      const { shouldClose } = swipeDismissal({
        deltaX: endX - swipe.startX,
        deltaY: endY - swipe.startY,
      })
      if (!shouldClose) {
        setSwipeOffset(0)
        return
      }
      const finish = () => {
        dismissTimerRef.current = null
        setSwipeOffset(0)
        setDismissing(false)
        onClose?.(win.id)
      }
      if (reducedMotionRef.current) {
        finish()
        return
      }
      setDismissing(true)
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current)
      dismissTimerRef.current = setTimeout(finish, SWIPE_CLOSE_DURATION)
      return
    }
    finishDrag(true)
  }

  const cancelTitlePointer = (event) => {
    const swipe = swipeRef.current
    if (
      swipe &&
      (event.pointerId === undefined || event.pointerId === swipe.pointerId)
    ) {
      swipeRef.current = null
      setSwipeOffset(0)
      return
    }
    finishDrag(false)
  }

  const handleTitlebarKeyDown = (event) => {
    if (event.target !== event.currentTarget) return
    if (compact || win.dialog || win.maximized || win.snap) return
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const step = 16
    if (event.shiftKey) {
      const minWidth = app?.minWidth ?? MIN_WIDTH
      const minHeight = app?.minHeight ?? MIN_HEIGHT
      const area = getWorkArea()
      const maxWidth = Math.max(minWidth, area.x + area.width - win.x)
      const maxHeight = Math.max(minHeight, area.y + area.height - win.y)
      const next = { x: win.x, y: win.y, width: win.width, height: win.height }
      if (event.key === 'ArrowLeft') {
        next.width = clamp(next.width - step, minWidth, maxWidth)
      }
      if (event.key === 'ArrowRight') {
        next.width = clamp(next.width + step, minWidth, maxWidth)
      }
      if (event.key === 'ArrowUp') {
        next.height = clamp(next.height - step, minHeight, maxHeight)
      }
      if (event.key === 'ArrowDown') {
        next.height = clamp(next.height + step, minHeight, maxHeight)
      }
      onResize?.(win.id, next)
      onCommitRect?.(win.id, next, { fill: true })
      return
    }
    const dx =
      event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    onMove?.(win.id, win.x + dx, win.y + dy)
  }

  const startResize = (event, edge) => {
    if (event.button !== 0) return
    onFocus?.()
    resizeRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      edge,
      rect: { x: win.x, y: win.y, width: win.width, height: win.height },
      moved: false,
      latest: null,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const moveResize = (event) => {
    const resize = resizeRef.current
    if (!resize) return
    const dx = event.clientX - resize.pointerX
    const dy = event.clientY - resize.pointerY
    if (dx === 0 && dy === 0) return
    resize.moved = true

    const { edge, rect } = resize
    const minWidth = app?.minWidth ?? MIN_WIDTH
    const minHeight = app?.minHeight ?? MIN_HEIGHT
    const area = getWorkArea()
    const areaRight = area.x + area.width
    const areaBottom = area.y + area.height
    const maxWidth = Math.max(minWidth, area.width)
    const maxHeight = Math.max(minHeight, area.height)
    let { x, y, width, height } = rect

    if (edge.includes('e')) {
      width = clamp(
        rect.width + dx,
        minWidth,
        Math.max(minWidth, Math.min(maxWidth, areaRight - rect.x)),
      )
    } else if (edge.includes('w')) {
      const right = rect.x + rect.width
      width = clamp(
        rect.width - dx,
        minWidth,
        Math.max(minWidth, Math.min(maxWidth, right - area.x)),
      )
      x = right - width
    }

    if (edge.includes('s')) {
      height = clamp(
        rect.height + dy,
        minHeight,
        Math.max(minHeight, Math.min(maxHeight, areaBottom - rect.y)),
      )
    } else if (edge.includes('n')) {
      const bottom = rect.y + rect.height
      height = clamp(
        rect.height - dy,
        minHeight,
        Math.max(minHeight, Math.min(maxHeight, bottom - area.y)),
      )
      y = bottom - height
    }

    const next = { x, y, width, height }
    resize.latest = next
    onResize?.(win.id, next)
  }

  const endResize = () => {
    const resize = resizeRef.current
    resizeRef.current = null
    if (resize?.moved) onCommitRect?.(win.id, resize.latest, { fill: true })
  }

  const className = [
    'window',
    active ? 'window--active' : 'window--inactive',
    win.maximized ? 'window--maximized' : '',
    win.dialog ? 'window--dialog' : '',
    compact ? 'window--compact' : '',
    dismissing ? 'window--dismissing' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const swipeStyle =
    compact && swipeOffset > 0
      ? {
          transform: `translateY(${swipeOffset}px)`,
          '--window-swipe-offset': `${swipeOffset}px`,
        }
      : null
  const style =
    win.maximized || compact
      ? { zIndex: win.z, ...swipeStyle }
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
        tabIndex={win.dialog || compact ? undefined : 0}
        aria-label={`${win.title} window title bar`}
        onKeyDown={handleTitlebarKeyDown}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endTitlePointer}
        onPointerCancel={cancelTitlePointer}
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

      {!win.dialog && !win.maximized && !win.snap && !compact && (
        <>
          {HANDLES.map((edge) => (
            <div
              key={edge}
              className={`window__handle window__handle--${edge}`}
              data-edge={edge}
              aria-hidden="true"
              onPointerDown={(event) => startResize(event, edge)}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={endResize}
            />
          ))}
        </>
      )}
    </section>
  )
}
