import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apps } from './apps'
import MessageBox from './MessageBox'
import Window from './Window'
import { snapRect, TASKBAR, useWindows } from './WindowManager'
import { useWindowActions } from './useWindowActions'

// Rendered at desktop level so it sits behind every window: a translucent 98
// fill with a bright border, removed the moment the drag ends or cancels.
// The rect comes from the same helper the drop uses, including app minima.
function SnapPreview({ preview }) {
  const rect = snapRect(
    preview.zone,
    {
      width: typeof window === 'undefined' ? 0 : window.innerWidth,
      height: typeof window === 'undefined' ? 0 : window.innerHeight - TASKBAR,
    },
    { minWidth: preview.minWidth, minHeight: preview.minHeight },
  )
  if (!rect) return null

  return (
    <div
      className="snap-preview"
      data-snap-zone={preview.zone}
      aria-hidden="true"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    />
  )
}

export default function WindowLayer() {
  const {
    windows,
    messages,
    activeId,
    compact,
    focusWindow,
    toggleMaximize,
    moveWindow,
    setWindowRect,
    commitWindowRect,
    snapWindow,
    restoreWindowRect,
    alertUser,
    closeMessage,
  } = useWindows()
  const [snapPreview, setSnapPreview] = useState(null)
  const { focusAndSync, closeAndSync, minimizeAndSync } = useWindowActions()
  const navigate = useNavigate()
  const modalOpen = messages.length > 0

  // Alt+F4 closes the active window through the same guarded closeAndSync path
  // as the title-bar button. Open confirm/alert dialogs keep the keyboard.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!event.altKey || event.key !== 'F4' || event.repeat) return
      event.preventDefault()
      if (messages.length > 0 || document.querySelector('[aria-modal="true"]')) return
      if (activeId) closeAndSync(activeId)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [activeId, closeAndSync, messages.length])

  // The preview is owned by the window that started the drag: an unrelated
  // window unmounting must not clear someone else's active preview.
  const updateSnapPreview = useCallback((ownerId, preview) => {
    setSnapPreview((current) => {
      if (!preview) return current?.ownerId === ownerId ? null : current
      return { ...preview, ownerId }
    })
  }, [])

  const handleMenu = (id, action, item) => {
    if (action === 'close') {
      closeAndSync(id)
      return
    }
    if (action === 'minimize') {
      minimizeAndSync(id)
      return
    }
    if (action === 'maximize') {
      focusWindow(id)
      toggleMaximize(id)
      return
    }
    if (action === 'home') {
      minimizeAndSync(id)
      navigate('/')
      return
    }
    if (action === 'about') {
      alertUser({
        title: 'About NSDC',
        text: 'NSDC — the National Student Data Corps chapter at Amrita Vishwa Vidyapeetham, Bengaluru. Every window is backed by the club site.',
        icon: 'help',
      })
      return
    }
    if (typeof action === 'string' && action.startsWith('navigate:')) {
      navigate(action.slice('navigate:'.length))
      return
    }
    if (action) {
      alertUser({
        title: item?.label ?? 'NSDC',
        text: 'That command is not available in this window.',
        icon: 'help',
      })
    }
  }

  return (
    <>
      {snapPreview ? <SnapPreview preview={snapPreview} /> : null}

      {windows
        .filter((win) => !win.minimized)
        .map((win) => {
          const app = apps[win.appKey]
          const App = app?.Component

          return (
            <Window
              key={win.id}
              win={win}
              app={app}
              active={!modalOpen && activeId === win.id}
              compact={compact}
              onFocus={() => focusAndSync(win.id)}
              onClose={closeAndSync}
              onMinimize={minimizeAndSync}
              onToggleMaximize={(id) => {
                focusWindow(id)
                toggleMaximize(id)
              }}
              onMove={moveWindow}
              onResize={setWindowRect}
              onCommitRect={commitWindowRect}
              onSnap={snapWindow}
              onRestoreRect={restoreWindowRect}
              onSnapPreview={(preview) => updateSnapPreview(win.id, preview)}
              onMenuAction={handleMenu}
            >
              {App ? (
                <App
                  key={win.params?.photoId ?? win.id}
                  app={app}
                  windowId={win.id}
                  params={win.params}
                />
              ) : null}
            </Window>
          )
        })}

      {messages.map((message) => (
        <MessageBox
          key={message.id}
          title={message.title}
          text={message.text}
          icon={message.icon}
          buttons={message.buttons}
          onAction={(value) => message.onAction?.(value)}
          onClose={() => closeMessage(message.id)}
        />
      ))}
    </>
  )
}
