import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { apps } from './apps'
import BootScreen from './BootScreen'
import Desktop from './Desktop'
import EnterScreen from './EnterScreen'
import LogonScreen from './LogonScreen'
import ShutdownScreen from './ShutdownScreen'
import { WindowManagerProvider } from './WindowManager'

const LOGON_KEY = 'nsdc.logonSeen'
const ENTERED_KEY = 'nsdc.entered'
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

function enteredSeen() {
  try {
    return window.sessionStorage.getItem(ENTERED_KEY) === '1'
  } catch {
    return false
  }
}

function markEntered() {
  try {
    window.sessionStorage.setItem(ENTERED_KEY, '1')
  } catch {
    /* Private mode can refuse storage; the desktop still opens. */
  }
}

function clearEntered() {
  try {
    window.sessionStorage.removeItem(ENTERED_KEY)
  } catch {
    /* Private mode can refuse storage; the gate still shows for this load. */
  }
}

export default function OS({ boot = true }) {
  const { user, loading, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [phase, setPhase] = useState(() => {
    if (!boot) return 'running'
    return bootSeen() ? 'resume' : 'booting'
  })

  // First visit boots once per browser profile. Later full-page loads resume
  // instead of replaying the boot screen; a remembered session on a fresh tab
  // stops at the "Open environment" screen before the desktop.
  useEffect(() => {
    if (phase !== 'resume' || loading) return
    if (needsLogon(pathname) && user && !enteredSeen()) {
      setPhase('enter')
      return
    }
    const wantsLogon = !user && !logonSeen() && needsLogon(pathname)
    setPhase(wantsLogon ? 'logon' : 'running')
  }, [phase, loading, user, pathname])

  // A session that resolves after boot closes the logon screen; remembered
  // sessions land on the enter gate unless they already entered this tab.
  useEffect(() => {
    if (phase === 'logon' && !loading && user) {
      setPhase(enteredSeen() ? 'running' : 'enter')
    }
  }, [phase, user, loading])

  // If the remembered session disappears while on the enter gate, fall back
  // to the logon screen instead of rendering a blank page.
  useEffect(() => {
    if (phase === 'enter' && !loading && !user) setPhase('logon')
  }, [phase, user, loading])

  const finishBoot = () => {
    markBooted()
    if (needsLogon(pathname) && user && !enteredSeen()) {
      setPhase('enter')
      return
    }
    const wantsLogon = !user && !logonSeen() && needsLogon(pathname)
    setPhase(wantsLogon ? 'logon' : 'running')
  }

  const enterDesktop = () => {
    markLogonSeen()
    markEntered()
    setPhase('running')
  }

  const logoff = () => {
    // Forget the "already seen" and "entered" marks so a reload still lands on
    // logon, and leave a deep-link URL: boot only asks for logon on the
    // desktop route.
    clearLogonSeen()
    clearEntered()
    if (pathname !== '/') navigate('/', { replace: true })
    setPhase('logon')
  }

  const leaveRememberedSession = async () => {
    try {
      await logout()
    } catch {
      // Local session is cleared even when the API call fails.
    }
    logoff()
  }

  return (
    <div className="os-root">
      {phase === 'booting' && <BootScreen onDone={finishBoot} />}
      {phase === 'logon' && <LogonScreen onDone={enterDesktop} onGuest={enterDesktop} />}
      {phase === 'enter' && user && (
        <EnterScreen user={user} onEnter={enterDesktop} onLogoff={leaveRememberedSession} />
      )}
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
