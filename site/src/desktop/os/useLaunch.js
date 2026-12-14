import { useLocation, useNavigate } from 'react-router-dom'
import { apps } from './apps'
import { useWindows } from './WindowManager'

export function useLaunch() {
  const { openApp } = useWindows()
  const navigate = useNavigate()
  const location = useLocation()

  return (appKey) => {
    const app = apps[appKey]
    if (!app) return false
    const opened = openApp(appKey)
    if (!opened) return false
    if (app.route && location.pathname !== app.route) {
      navigate(app.route)
    }
    return true
  }
}
