import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useMediaQuery } from './useMediaQuery'

const WindowManagerContext = createContext(null)
const TASKBAR = 30
let counter = 0
const nextId = () => {
  counter += 1
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `win-${crypto.randomUUID()}`
  }
  return `win-${Date.now()}-${counter}`
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export function WindowManagerProvider({ apps, children }) {
  const [windows, setWindows] = useState([])
  const [messages, setMessages] = useState([])
  const zRef = useRef(10)
  const windowsRef = useRef(windows)
  const openKeysRef = useRef(new Set())
  const compact = useMediaQuery('(max-width: 720px)')

  useEffect(() => {
    windowsRef.current = windows
  }, [windows])

  const alertUser = useCallback(
    ({
      title = 'NSDC 96',
      text = '',
      icon = 'error',
      buttons = [{ label: 'OK', value: 'ok' }],
      onAction,
    } = {}) => {
      const message = { id: nextId(), title, text, icon, buttons, onAction }
      setMessages([message])
      return message.id
    },
    [],
  )

  const closeMessage = useCallback((id) => {
    setMessages((current) => current.filter((message) => message.id !== id))
  }, [])

  const focusWindow = useCallback(
    (id) => {
      const list = windowsRef.current
      const target = list.find((item) => item.id === id)
      if (!target) return
      const top = list
        .filter((item) => !item.minimized)
        .sort((a, b) => a.z - b.z)
        .at(-1)
      if (!target.minimized && top?.id === id) return

      const z = ++zRef.current
      setWindows((current) =>
        current.map((item) => {
          if (item.id === id) return { ...item, z, minimized: false }
          if (compact && !item.dialog) return { ...item, minimized: true }
          return item
        }),
      )
    },
    [compact],
  )

  const openApp = useCallback(
    (appKey, options = {}) => {
      const app = apps[appKey]
      if (!app) return false

      const existing = windowsRef.current.find((item) => item.appKey === appKey)
      if (existing) {
        if (options.params) {
          setWindows((current) =>
            current.map((item) =>
              item.id === existing.id ? { ...item, params: options.params } : item,
            ),
          )
        }
        focusWindow(existing.id)
        return true
      }
      if (openKeysRef.current.has(appKey)) {
        return true
      }

      const openCount = windowsRef.current.filter((item) => !item.dialog).length
      if (openCount >= 4 && !app.dialog) {
        alertUser({
          title: 'Not enough memory',
          text: 'Not enough memory to open another window. Close a window and try again.',
          icon: 'error',
        })
        return false
      }

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1024
      const vh = typeof window !== 'undefined' ? window.innerHeight : 768
      const width = Math.min(app.width ?? 480, Math.max(280, vw - 24))
      const height = Math.min(app.height ?? 340, Math.max(180, vh - TASKBAR - 24))
      const count = windowsRef.current.length

      let x
      let y
      if (Number.isFinite(options.x) && Number.isFinite(options.y)) {
        x = clamp(options.x, 8, Math.max(8, vw - width - 8))
        y = clamp(options.y, 8, Math.max(8, vh - TASKBAR - height - 8))
      } else if (app.dialog) {
        x = Math.max(8, Math.round((vw - width) / 2))
        y = Math.max(8, Math.round((vh - TASKBAR - height) / 2))
      } else {
        x = clamp(116 + count * 26, 8, Math.max(8, vw - width - 8))
        y = clamp(40 + count * 24, 8, Math.max(8, vh - TASKBAR - height - 8))
      }

      openKeysRef.current.add(appKey)
      const record = {
        id: nextId(),
        appKey,
        title: app.title,
        icon: app.icon,
        route: app.route ?? null,
        x,
        y,
        width,
        height,
        z: ++zRef.current,
        minimized: false,
        maximized: false,
        dialog: Boolean(app.dialog),
        prevRect: null,
        params: options.params ?? null,
      }

      setWindows((current) =>
        compact
          ? [
              ...current.map((item) =>
                item.dialog ? item : { ...item, minimized: true },
              ),
              record,
            ]
          : [...current, record],
      )
      return true
    },
    [apps, alertUser, compact, focusWindow],
  )

  const closeWindow = useCallback((id) => {
    const target = windowsRef.current.find((item) => item.id === id)
    if (target) openKeysRef.current.delete(target.appKey)
    setWindows((current) => current.filter((item) => item.id !== id))
  }, [])

  const minimizeWindow = useCallback((id) => {
    setWindows((current) =>
      current.map((item) => (item.id === id ? { ...item, minimized: true } : item)),
    )
  }, [])

  const restoreWindow = useCallback(
    (id) => {
      focusWindow(id)
    },
    [focusWindow],
  )

  const toggleMaximize = useCallback((id) => {
    setWindows((current) =>
      current.map((item) => {
        if (item.id !== id) return item
        if (item.maximized) {
          return {
            ...item,
            maximized: false,
            ...(item.prevRect ?? {}),
            prevRect: null,
          }
        }
        return {
          ...item,
          maximized: true,
          prevRect: { x: item.x, y: item.y, width: item.width, height: item.height },
        }
      }),
    )
  }, [])

  const moveWindow = useCallback((id, x, y) => {
    setWindows((current) =>
      current.map((item) => (item.id === id ? { ...item, x, y } : item)),
    )
  }, [])

  const resizeWindow = useCallback((id, width, height) => {
    setWindows((current) =>
      current.map((item) => (item.id === id ? { ...item, width, height } : item)),
    )
  }, [])

  const activeId = useMemo(() => {
    const visible = windows.filter((item) => !item.minimized)
    if (visible.length === 0) return null
    return visible.reduce((top, item) => (item.z > top.z ? item : top)).id
  }, [windows])

  const value = useMemo(
    () => ({
      apps,
      windows,
      messages,
      activeId,
      compact,
      openApp,
      focusWindow,
      closeWindow,
      minimizeWindow,
      restoreWindow,
      toggleMaximize,
      moveWindow,
      resizeWindow,
      alertUser,
      closeMessage,
    }),
    [
      apps,
      windows,
      messages,
      activeId,
      compact,
      openApp,
      focusWindow,
      closeWindow,
      minimizeWindow,
      restoreWindow,
      toggleMaximize,
      moveWindow,
      resizeWindow,
      alertUser,
      closeMessage,
    ],
  )

  return (
    <WindowManagerContext.Provider value={value}>
      {children}
    </WindowManagerContext.Provider>
  )
}

export function useWindows() {
  const context = useContext(WindowManagerContext)
  if (!context) {
    throw new Error('useWindows must be used inside WindowManagerProvider')
  }
  return context
}
