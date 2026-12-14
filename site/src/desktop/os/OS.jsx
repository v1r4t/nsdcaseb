import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { apps } from './apps'
import BootScreen from './BootScreen'
import Desktop from './Desktop'
import LogonScreen from './LogonScreen'
import ShutdownScreen from './ShutdownScreen'
import { WindowManagerProvider } from './WindowManager'

const LOGON_KEY = 'nsdc96.logonSeen'

function logonSeen() {
  try {
    return window.sessionStorage.getItem(LOGON_KEY) === '1'
  } catch {
    return false
  }
}

function markLogonSeen() {
  try {
    window.sessionStorage.setItem(LOGON_KEY, '1')
  } catch {
    /* Private mode can refuse storage; the desktop still opens. */
  }
}

export default function OS({ boot = true }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const [phase, setPhase] = useState(boot ? 'booting' : 'running')

  // A session that resolves after boot closes the logon screen without asking
  // the visitor to dismiss it.
  useEffect(() => {
    if (phase === 'logon' && !loading && user) setPhase('running')
  }, [phase, user, loading])

  const finishBoot = () => {
    const wantsLogon = pathname === '/' && !user && !logonSeen()
    setPhase(wantsLogon ? 'logon' : 'running')
  }

  const enterDesktop = () => {
    markLogonSeen()
    setPhase('running')
  }

  return (
    <div className="os-root">
      {phase === 'booting' && <BootScreen onDone={finishBoot} />}
      {phase === 'logon' && <LogonScreen onDone={enterDesktop} onGuest={enterDesktop} />}
      {phase === 'running' && (
        <WindowManagerProvider apps={apps}>
          <Desktop
            onShutdown={() => setPhase('off')}
            onRestart={() => setPhase('booting')}
          />
        </WindowManagerProvider>
      )}
      {phase === 'off' && <ShutdownScreen onRestart={() => setPhase('booting')} />}
    </div>
  )
}
