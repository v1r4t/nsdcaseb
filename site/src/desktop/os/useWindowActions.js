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

  // Close/minimize changes the current route as a real history entry so the
  // browser Back button can reopen the window that was just dismissed.
  const pushRoute = (route) => {
    if (route && location.pathname !== route) {
      navigate(route)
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
    closeWindow(id, () => {
      if (wasActive) pushRoute(next)
    })
  }

  const minimizeAndSync = (id) => {
    const wasActive = activeId === id
    const next = nextRoute(id)
    minimizeWindow(id)
    if (wasActive) pushRoute(next)
  }

  return { focusAndSync, closeAndSync, minimizeAndSync }
}
