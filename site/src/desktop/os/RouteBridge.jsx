import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { routeForPath } from './apps'
import { decideRouteSync } from './routeHistory'
import { useMediaQuery } from './useMediaQuery'
import { useWindows } from './WindowManager'

export default function RouteBridge() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const { openApp, closeWindow, windows } = useWindows()
  const openRef = useRef(openApp)
  const closeRef = useRef(closeWindow)
  const windowsRef = useRef(windows)
  const previousPathnameRef = useRef(pathname)
  const welcomed = useRef(false)
  const compact = useMediaQuery('(max-width: 720px)')
  const navigate = useNavigate()

  openRef.current = openApp
  closeRef.current = closeWindow
  windowsRef.current = windows

  useEffect(() => {
    const previousPathname = previousPathnameRef.current
    previousPathnameRef.current = pathname

    if (pathname === '/' && !welcomed.current) {
      welcomed.current = true
      if (!compact) {
        const width = typeof window !== 'undefined' ? window.innerWidth : 0
        openRef.current('welcome', { x: 116, y: 40, silent: true })
        if (width >= 1000) {
          openRef.current('mail', { x: width - 416, y: 84, silent: true })
        }
      }
    }

    const decision = decideRouteSync({
      pathname,
      navigationType,
      previousPathname,
      windows: windowsRef.current,
      resolveRoute: routeForPath,
    })
    if (decision.action === 'redirect') {
      navigate(decision.to, { replace: true })
      return
    }
    if (decision.action === 'open' || decision.action === 'focus') {
      openRef.current(
        decision.appKey,
        decision.params ? { params: decision.params } : undefined,
      )
      return
    }
    if (decision.action === 'close') {
      const targetPathname = pathname
      decision.ids.forEach((id) => {
        const win = windowsRef.current.find((item) => item.id === id)
        // A guarded window keeps its own route while the discard prompt is
        // open, so the address bar must not claim we already reached `/`.
        const restoreRoute =
          win?.route && win.route !== targetPathname
            ? win.route
            : previousPathname !== targetPathname
              ? previousPathname
              : null
        let blocked = false
        const closed = closeRef.current(id, () => {
          // The unguarded close already completed at the POP target. A close
          // deferred by a veto resumes from the restored route once discarded.
          if (blocked && restoreRoute) {
            navigate(targetPathname, { replace: true })
          }
        })
        if (!closed) {
          blocked = true
          if (restoreRoute) navigate(restoreRoute, { replace: true })
        }
      })
    }
  }, [pathname, compact, navigate, navigationType])

  return null
}
