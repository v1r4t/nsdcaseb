import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { apps } from './apps'
import BootScreen from './BootScreen'
import Desktop from './Desktop'
import LogonScreen from './LogonScreen'
import ShutdownScreen from './ShutdownScreen'
import { WindowManagerProvider } from './WindowManager'

const LOGON_KEY = 'nsdc.logonSeen'
const BOOT_KEY = 'nsdc.booted.v1'

// Auth screens and emailed-token routes must not be hidden behind the logon.
const AUTH_PATHS = ['/login', '/register', '/verify-pending', '/verify-email', '/reset-password']

function logonSeen() {
  try {
    return window.sessionStorage.getItem(LOGON_KEY) === '1'
  } catch {
    return false
  }
}

function bootSeen() {
  try {
    return window.localStorage.getItem(BOOT_KEY) === '1'
  } catch {
    return false
  }
}

function markBooted() {
  try {
    window.localStorage.setItem(BOOT_KEY, '1')
  } catch {
    /* Private mode can refuse storage; the desktop still opens. */
  }
}

function needsLogon(pathname) {
  return !AUTH_PATHS.includes(pathname)
}

function markLogonSeen() {
  try {
    window.sessionStorage.setItem(LOGON_KEY, '1')
  } catch {
    /* Private mode can refuse storage; the desktop still opens. */
  }
}

function clearLogonSeen() {
  try {
    window.sessionStorage.removeItem(LOGON_KEY)
  } catch {
    /* Private mode can refuse storage; logon still shows for this load. */
  }
}

export default function OS({ boot = true }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [phase, setPhase] = useState(() => {
    if (!boot) return 'running'
    return bootSeen() ? 'resume' : 'booting'
  })

  // First visit boots once per browser profile. Later full-page loads resume
  // straight to the logon/desktop instead of replaying the boot screen.
  useEffect(() => {
    if (phase !== 'resume' || loading) return
    const wantsLogon = !user && !logonSeen() && needsLogon(pathname)
    setPhase(wantsLogon ? 'logon' : 'running')
  }, [phase, loading, user, pathname])

  // A session that resolves after boot closes the logon screen without asking
  // the visitor to dismiss it.
  useEffect(() => {
    if (phase === 'logon' && !loading && user) setPhase('running')
  }, [phase, user, loading])

  const finishBoot = () => {
    markBooted()
    const wantsLogon = !user && !logonSeen() && needsLogon(pathname)
    setPhase(wantsLogon ? 'logon' : 'running')
  }

  const enterDesktop = () => {
    markLogonSeen()
    setPhase('running')
  }

  const logoff = () => {
    // Forget the "already seen" mark so a reload still lands on logon, and
    // leave a deep-link URL: boot only asks for logon on the desktop route.
    clearLogonSeen()
    if (pathname !== '/') navigate('/', { replace: true })
    setPhase('logon')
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
            onLogoff={logoff}
          />
        </WindowManagerProvider>
      )}
      {phase === 'off' && <ShutdownScreen onRestart={() => setPhase('booting')} />}
    </div>
  )
}
