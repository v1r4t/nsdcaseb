import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import wallpaper from '../assets/bliss.jpg'
import { apps, desktopIcons } from './apps'
import DesktopIcon from './DesktopIcon'
import MessageBox from './MessageBox'
import RouteBridge from './RouteBridge'
import StartMenu from './StartMenu'
import Taskbar from './Taskbar'
import WindowLayer from './WindowLayer'
import { useWindows } from './WindowManager'

export default function Desktop({ onShutdown, onRestart, onLogoff }) {
  const { openApp, alertUser, announcement } = useWindows()
  const navigate = useNavigate()
  const [selected, setSelected] = useState(null)
  const [startOpen, setStartOpen] = useState(false)
  const [shutdownOpen, setShutdownOpen] = useState(false)

  const launch = useCallback(
    (appKey) => {
      const app = apps[appKey]
      if (!app) return false
      const opened = openApp(appKey)
      if (!opened) return false
      if (app.route) navigate(app.route)
      return true
    },
    [navigate, openApp],
  )

  const openDesktopItem = (item) => {
    if (item.appKey) {
      launch(item.appKey)
      return
    }
    if (item.action === 'recycle') {
      alertUser({
        title: 'Recycle Bin',
        text: 'The Recycle Bin is empty. The old poster is gone, but it lives in git history.',
        icon: 'help',
      })
    }
  }

  return (
    <main
      className="desktop"
      aria-label="NSDC desktop"
      style={{ backgroundImage: `url("${wallpaper}")` }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) setSelected(null)
      }}
    >
      <h1 className="sr-only">NSDC — National Student Data Corps</h1>
      <RouteBridge />
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label="Window status"
      >
        {announcement}
      </div>

      <div className="desktop__icons" role="group" aria-label="Desktop icons">
        {desktopIcons.map((item) => (
          <DesktopIcon
            key={item.id}
            item={item}
            selected={selected === item.id}
            onSelect={setSelected}
            onOpen={openDesktopItem}
          />
        ))}
      </div>

      <WindowLayer />

      <Taskbar startOpen={startOpen} onToggleStart={() => setStartOpen((open) => !open)} />

      {startOpen && (
        <StartMenu
          onClose={() => setStartOpen(false)}
          onLaunch={(appKey) => {
            launch(appKey)
            setStartOpen(false)
          }}
          onShutdown={() => setShutdownOpen(true)}
          onLogoff={onLogoff}
          onMessage={(title, text) => alertUser({ title, text, icon: 'help' })}
        />
      )}

      {shutdownOpen && (
        <MessageBox
          title="Shut Down NSDC"
          text="Are you sure you want to shut down the computer?"
          icon="help"
          buttons={[
            { label: 'Shut down', value: 'shutdown' },
            { label: 'Restart', value: 'restart' },
            { label: 'Cancel', value: 'cancel' },
          ]}
          onAction={(value) => {
            setShutdownOpen(false)
            if (value === 'shutdown') onShutdown?.()
            if (value === 'restart') onRestart?.()
          }}
          onClose={() => setShutdownOpen(false)}
        />
      )}
    </main>
  )
}
