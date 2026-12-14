import { useNavigate } from 'react-router-dom'
import { apps } from './apps'
import MessageBox from './MessageBox'
import Window from './Window'
import { useWindows } from './WindowManager'
import { useWindowActions } from './useWindowActions'

export default function WindowLayer() {
  const {
    windows,
    messages,
    activeId,
    compact,
    focusWindow,
    toggleMaximize,
    moveWindow,
    resizeWindow,
    alertUser,
    closeMessage,
  } = useWindows()
  const { focusAndSync, closeAndSync, minimizeAndSync } = useWindowActions()
  const navigate = useNavigate()
  const modalOpen = messages.length > 0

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
        title: 'About NSDC 96',
        text: 'NSDC 96 — the National Student Data Corps chapter at Amrita Vishwa Vidyapeetham, Bengaluru. Every window is backed by the club site.',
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
        title: item?.label ?? 'NSDC 96',
        text: 'That command is not available in this window.',
        icon: 'help',
      })
    }
  }

  return (
    <>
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
              onResize={resizeWindow}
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
