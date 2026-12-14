import { useLocation, useNavigate } from 'react-router-dom'
import { useWindows } from './WindowManager'

export function useWindowActions() {
  const { windows, activeId, focusWindow, restoreWindow, closeWindow, minimizeWindow } =
    useWindows()
  const navigate = useNavigate()
  const location = useLocation()

  const syncRoute = (route) => {
    if (route && location.pathname !== route) {
      navigate(route, { replace: true })
    }
  }

  const focusAndSync = (id) => {
    const win = windows.find((item) => item.id === id)
    if (!win) return
    if (win.minimized) restoreWindow(id)
    else focusWindow(id)
    syncRoute(win.route)
  }

  const nextRoute = (excludedId) => {
    const remaining = windows
      .filter((item) => item.id !== excludedId && !item.minimized)
      .sort((a, b) => a.z - b.z)
    return remaining.at(-1)?.route ?? '/'
  }

  const closeAndSync = (id) => {
    const wasActive = activeId === id
    const next = nextRoute(id)
    closeWindow(id)
    if (wasActive) navigate(next, { replace: true })
  }

  const minimizeAndSync = (id) => {
    const wasActive = activeId === id
    const next = nextRoute(id)
    minimizeWindow(id)
    if (wasActive) navigate(next, { replace: true })
  }

  return { focusAndSync, closeAndSync, minimizeAndSync }
}
