import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { routeForPath } from './apps'
import { useMediaQuery } from './useMediaQuery'
import { useWindows } from './WindowManager'

export default function RouteBridge() {
  const { pathname } = useLocation()
  const { openApp } = useWindows()
  const openRef = useRef(openApp)
  const welcomed = useRef(false)
  const compact = useMediaQuery('(max-width: 720px)')
  const navigate = useNavigate()

  useEffect(() => {
    openRef.current = openApp
  }, [openApp])

  useEffect(() => {
    if (pathname === '/media') {
      navigate('/archive', { replace: true })
      return
    }
    if (pathname === '/' && !welcomed.current) {
      welcomed.current = true
      if (!compact) {
        const width = typeof window !== 'undefined' ? window.innerWidth : 0
        openRef.current('welcome', { x: 116, y: 40 })
        if (width >= 1000) {
          openRef.current('mail', { x: width - 416, y: 84 })
        }
      }
    }
    const route = routeForPath(pathname)
    if (route) openRef.current(route.appKey, { params: route.params })
  }, [pathname, compact, navigate])

  return null
}
