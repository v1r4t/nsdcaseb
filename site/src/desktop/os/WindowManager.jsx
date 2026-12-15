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
export const TASKBAR = 30
const STORAGE_KEY = 'nsdc.windowRects.v1'
export const MIN_WIDTH = 300
export const MIN_HEIGHT = 180
// A title-bar drag within this many pixels of a viewport edge (or corner) is a
// snap candidate. It matches the Win10 threshold and is forgiving on touchpads.
export const SNAP_THRESHOLD = 12
let counter = 0
const nextId = () => {
  counter += 1
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `win-${crypto.randomUUID()}`
  }
  return `win-${Date.now()}-${counter}`
}

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const parsePx = (value, fallback) => {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

// The work area is the viewport minus the safe-area insets and taskbar. The
// CSS variables live on :root (os.css / win96.css) so the geometry reads the
// same values the chrome uses. jsdom has no layout variables, so the defaults
// preserve the desktop numbers: 0 insets and a 30px taskbar.
export function getWorkArea() {
  const rootStyle =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(document.documentElement)
      : null
  const readPx = (name, fallback) =>
    rootStyle ? parsePx(rootStyle.getPropertyValue(name), fallback) : fallback
  const safeTop = Math.max(0, readPx('--w98-safe-top', 0))
  const safeRight = Math.max(0, readPx('--w98-safe-right', 0))
  const safeBottom = Math.max(0, readPx('--w98-safe-bottom', 0))
  const safeLeft = Math.max(0, readPx('--w98-safe-left', 0))
  const taskbar = Math.max(0, readPx('--w98-taskbar', TASKBAR))
  const viewportWidth = typeof window === 'undefined' ? 1024 : window.innerWidth
  const viewportHeight = typeof window === 'undefined' ? 768 : window.innerHeight
  return {
    x: safeLeft,
    y: safeTop,
    width: Math.max(0, viewportWidth - safeLeft - safeRight),
    height: Math.max(0, viewportHeight - safeTop - safeBottom - taskbar),
  }
}

const isRect = (value) =>
  Boolean(value) &&
  typeof value === 'object' &&
  ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(value[key]))

const readSavedRects = () => {
  if (typeof window === 'undefined') return {}
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const writeSavedRects = (rects) => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rects))
  } catch {
    // Remembering geometry is optional; private mode and quota errors are fine.
  }
}

const clampRect = (rect, app, { keepInView = false, fill = false } = {}) => {
  const area = getWorkArea()
  const minWidth = app?.minWidth ?? MIN_WIDTH
  const minHeight = app?.minHeight ?? MIN_HEIGHT
  // Normal windows keep a 16px breathing room from the far edges. Snap zones
  // are meant to sit flush, so they opt into the full work area.
  const widthSlack = fill ? 0 : 16
  const heightSlack = fill ? 0 : 16
  const width = clamp(
    rect.width,
    minWidth,
    Math.max(minWidth, area.width - widthSlack),
  )
  const height = clamp(
    rect.height,
    minHeight,
    Math.max(minHeight, area.height - heightSlack),
  )
  // The left/top edges may sit flush with the work area; the right edge keeps
  // 96px of title bar reachable so a mostly off-screen window can be recovered.
  // A rect that already fills an axis keeps its flush position at the origin.
  const insetX = keepInView && width <= area.width - 16 ? 8 : 0
  const insetY = keepInView && height <= area.height - 16 ? 8 : 0
  const minX = area.x + insetX
  const maxX = keepInView
    ? Math.max(minX, area.x + area.width - width - insetX)
    : Math.max(minX, area.x + area.width - 96)
  const minY = area.y + insetY
  const maxY = keepInView
    ? Math.max(minY, area.y + area.height - height - insetY)
    : Math.max(minY, area.y + area.height - 24)

  return {
    x: clamp(rect.x, minX, maxX),
    y: clamp(rect.y, minY, maxY),
    width,
    height,
  }
}

// Snap geometry is pure so it can be tested without a DOM or a rendered window.
// `area` is the work area: the viewport minus the taskbar and safe-area insets
// (x/y are its origin). The third argument carries the app minima;
// quarters/halves are raised to them and right/bottom zones are then anchored
// to the far edge so the preview and the drop agree. `top` returns the full
// work area because dropping there uses maximize, and restore is handled by
// restoreWindowRect() rather than by rect math.
export function snapRect(
  zone,
  { x: areaX = 0, y: areaY = 0, width, height } = {},
  { minWidth = MIN_WIDTH, minHeight = MIN_HEIGHT } = {},
) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null
  }

  const minW = Number.isFinite(minWidth) ? minWidth : MIN_WIDTH
  const minH = Number.isFinite(minHeight) ? minHeight : MIN_HEIGHT
  const originX = Number.isFinite(areaX) ? areaX : 0
  const originY = Number.isFinite(areaY) ? areaY : 0
  const halfWidth = Math.min(width, Math.max(Math.round(width / 2), minW))
  const halfHeight = Math.min(height, Math.max(Math.round(height / 2), minH))

  switch (zone) {
    case 'left':
      return { x: originX, y: originY, width: halfWidth, height }
    case 'right':
      return {
        x: originX + width - halfWidth,
        y: originY,
        width: halfWidth,
        height,
      }
    case 'top':
      return { x: originX, y: originY, width, height }
    case 'top-left':
      return { x: originX, y: originY, width: halfWidth, height: halfHeight }
    case 'top-right':
      return {
        x: originX + width - halfWidth,
        y: originY,
        width: halfWidth,
        height: halfHeight,
      }
    case 'bottom-left':
      return {
        x: originX,
        y: originY + height - halfHeight,
        width: halfWidth,
        height: halfHeight,
      }
    case 'bottom-right':
      return {
        x: originX + width - halfWidth,
        y: originY + height - halfHeight,
        width: halfWidth,
        height: halfHeight,
      }
    default:
      return null
  }
}

const PERSISTED_SNAP_ZONES = [
  'left',
  'right',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]

const isSnapZone = (zone) =>
  typeof zone === 'string' && PERSISTED_SNAP_ZONES.includes(zone)

// Restore targets (prevRect) may predate a viewport shrink. Fit them fully
// inside the current work area instead of trusting the old coordinates.
const fitRectToWorkArea = (rect, area, app) => {
  const minWidth = app?.minWidth ?? MIN_WIDTH
  const minHeight = app?.minHeight ?? MIN_HEIGHT
  const width = Math.min(area.width, Math.max(rect.width, minWidth))
  const height = Math.min(area.height, Math.max(rect.height, minHeight))
  return {
    x: clamp(rect.x, area.x, Math.max(area.x, area.x + area.width - width)),
    y: clamp(rect.y, area.y, Math.max(area.y, area.y + area.height - height)),
    width,
    height,
  }
}

// The centered app-default rect used when a snapped window is reopened without
// a stored pre-snap rect, and as the defensive restore fallback.
const defaultWindowRect = (app, area) => {
  const minWidth = app?.minWidth ?? MIN_WIDTH
  const minHeight = app?.minHeight ?? MIN_HEIGHT
  const width = Math.min(
    area.width,
    Math.max(minWidth, Math.min(app?.width ?? 480, Math.max(280, area.width - 24))),
  )
  const height = Math.min(
    area.height,
    Math.max(minHeight, Math.min(app?.height ?? 340, Math.max(180, area.height - 24))),
  )
  return {
    x: area.x + Math.max(0, Math.round((area.width - width) / 2)),
    y: area.y + Math.max(0, Math.round((area.height - height) / 2)),
    width,
    height,
  }
}

// Corners win over edges so a pointer in the top-left 12x12 square is a quarter,
// not a half. The bottom edge on its own is not a snap zone, which keeps the
// taskbar from turning every drag near it into a snap.
export function snapZoneAt(x, y, { width, height, threshold = SNAP_THRESHOLD } = {}) {
  if (![x, y, width, height, threshold].every(Number.isFinite)) return null

  const nearLeft = x <= threshold
  const nearRight = x >= width - threshold
  const nearTop = y <= threshold
  const nearBottom = y >= height - threshold

  if (nearTop && nearLeft) return 'top-left'
  if (nearTop && nearRight) return 'top-right'
  if (nearBottom && nearLeft) return 'bottom-left'
  if (nearBottom && nearRight) return 'bottom-right'
  if (nearLeft) return 'left'
  if (nearRight) return 'right'
  if (nearTop) return 'top'
  return null
}

const currentWorkArea = () => getWorkArea()

export function WindowManagerProvider({ apps, children }) {
  const [windows, setWindows] = useState([])
  const [messages, setMessages] = useState([])
  const [announcement, setAnnouncement] = useState('')
  const zRef = useRef(10)
  const windowsRef = useRef(windows)
  const openKeysRef = useRef(new Set())
  const closeGuardsRef = useRef(new Map())
  const compact = useMediaQuery('(max-width: 720px)')

  useEffect(() => {
    windowsRef.current = windows
  }, [windows])

  const announce = useCallback((text) => {
    if (text) setAnnouncement(text)
  }, [])

  const alertUser = useCallback(
    ({
      title = 'NSDC',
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
      if (target.minimized) announce(`${target.title} restored`)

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

      const workArea = currentWorkArea()
      const count = windowsRef.current.length
      const hasPosition = Number.isFinite(options.x) && Number.isFinite(options.y)
      const savedValue = readSavedRects()[appKey]
      const saved = !app.dialog && isRect(savedValue) ? savedValue : null
      // A persisted snap zone wins over the saved pixels: recompute it for the
      // current viewport and app minima. Maximize is never persisted.
      const savedZone = saved && isSnapZone(saved.snap) ? saved.snap : null
      const snappedRect = savedZone ? snapRect(savedZone, workArea, app) : null
      const savedSnap = snappedRect ? savedZone : null

      const width =
        snappedRect?.width ??
        saved?.width ??
        Math.min(app.width ?? 480, Math.max(280, workArea.width - 24))
      const height =
        snappedRect?.height ??
        saved?.height ??
        Math.min(app.height ?? 340, Math.max(180, workArea.height - 24))

      let x
      let y
      if (snappedRect) {
        x = snappedRect.x
        y = snappedRect.y
      } else if (saved) {
        x = saved.x
        y = saved.y
      } else if (hasPosition) {
        x = options.x
        y = options.y
      } else if (app.dialog) {
        x = Math.max(workArea.x + 8, workArea.x + Math.round((workArea.width - width) / 2))
        y = Math.max(workArea.y + 8, workArea.y + Math.round((workArea.height - height) / 2))
      } else {
        x = workArea.x + 116 + count * 26
        y = workArea.y + 40 + count * 24
      }
      // A snapped rect is already min-sized and flush; the keepInView inset
      // would shrink it by 16px and break the round trip. A saved rect that
      // already fills the work area on an axis keeps that flush geometry too.
      const savedFillsArea =
        saved !== null &&
        (Math.abs(saved.width - workArea.width) < 1 ||
          Math.abs(saved.height - workArea.height) < 1)
      const rect =
        snappedRect ??
        clampRect(
          { x, y, width, height },
          app,
          savedFillsArea ? { fill: true } : { keepInView: true },
        )

      openKeysRef.current.add(appKey)
      const record = {
        id: nextId(),
        appKey,
        title: app.title,
        icon: app.icon,
        route: app.route ?? null,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        z: ++zRef.current,
        minimized: false,
        maximized: false,
        dialog: Boolean(app.dialog),
        // Persisted snaps have no pre-snap rect; dragging away falls back to
        // the app default size, centered in the current work area.
        prevRect: savedSnap ? defaultWindowRect(app, workArea) : null,
        snap: savedSnap,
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
      // Auto-opened chrome (Welcome/Mail) is ambient: it must not flood the
      // live region before the visitor has done anything.
      if (!options.silent && options.announce !== false) {
        announce(`${app.title} opened`)
      }
      return true
    },
    [apps, alertUser, announce, compact, focusWindow],
  )

  const registerCloseGuard = useCallback((id, guard, options = {}) => {
    if (!id || typeof guard !== 'function') return () => {}
    const entry = {
      guard,
      onDiscard: typeof options?.onDiscard === 'function' ? options.onDiscard : null,
    }
    closeGuardsRef.current.set(id, entry)
    return () => {
      if (closeGuardsRef.current.get(id) === entry) closeGuardsRef.current.delete(id)
    }
  }, [])

  const performClose = useCallback(
    (id) => {
      const target = windowsRef.current.find((item) => item.id === id)
      if (!target) return false
      openKeysRef.current.delete(target.appKey)
      closeGuardsRef.current.delete(id)
      setWindows((current) => current.filter((item) => item.id !== id))
      announce(`${target.title} closed`)
      return true
    },
    [announce],
  )

  // A window's guard can veto a close once: false opens a 98-style confirm
  // (Keep editing / Discard) and only Discard removes the window. The optional
  // onClosed callback runs once the window really closes, so callers can sync
  // the route after a deferred confirmation too.
  const closeWindow = useCallback(
    (id, onClosed) => {
      const target = windowsRef.current.find((item) => item.id === id)
      if (!target) return false
      const entry = closeGuardsRef.current.get(id)
      if (entry) {
        let allowed = true
        try {
          allowed = entry.guard() !== false
        } catch {
          // A broken guard must never trap a window open.
          allowed = true
        }
        if (!allowed) {
          alertUser({
            title: 'NSDC',
            text: 'Discard your draft?',
            icon: 'help',
            buttons: [
              { label: 'Keep editing', value: 'keep' },
              { label: 'Discard', value: 'discard' },
            ],
            onAction: (value) => {
              if (value !== 'discard') return
              try {
                entry.onDiscard?.()
              } catch {
                // Best-effort cleanup must not strand the modal or block close.
              }
              if (performClose(id)) onClosed?.()
            },
          })
          return false
        }
      }
      const closed = performClose(id)
      if (closed) onClosed?.()
      return closed
    },
    [alertUser, performClose],
  )

  const minimizeWindow = useCallback(
    (id) => {
      const target = windowsRef.current.find((item) => item.id === id)
      setWindows((current) =>
        current.map((item) => (item.id === id ? { ...item, minimized: true } : item)),
      )
      if (target && !target.minimized) announce(`${target.title} minimized`)
    },
    [announce],
  )

  const restoreWindow = useCallback(
    (id) => {
      focusWindow(id)
    },
    [focusWindow],
  )

  const moveWindow = useCallback(
    (id, x, y) => {
      setWindows((current) =>
        current.map((item) => {
          if (item.id !== id) return item
          // Moving must never resize. `fill` keeps a full-height snapped
          // window at the work-area height while its title bar moves.
          const rect = clampRect({ ...item, x, y }, apps[item.appKey], { fill: true })
          return { ...item, x: rect.x, y: rect.y }
        }),
      )
    },
    [apps],
  )

  const setWindowRect = useCallback(
    (id, rect) => {
      if (!isRect(rect)) return
      setWindows((current) =>
        current.map((item) =>
          item.id === id
            ? { ...item, ...clampRect(rect, apps[item.appKey], { fill: true }) }
            : item,
        ),
      )
    },
    [apps],
  )

  const commitWindowRect = useCallback(
    (id, rect, options = {}) => {
      const target = windowsRef.current.find((item) => item.id === id)
      if (!target || target.dialog) return
      const next = clampRect(isRect(rect) ? rect : target, apps[target.appKey], {
        fill: options.fill,
      })
      const saved = readSavedRects()
      saved[target.appKey] = {
        x: Math.round(next.x),
        y: Math.round(next.y),
        width: Math.round(next.width),
        height: Math.round(next.height),
        // Persist the zone so a reopen can re-apply the shared helper to the
        // current viewport instead of trusting half-of-an-old-screen pixels.
        snap: options.snap === undefined ? (target.snap ?? null) : options.snap,
      }
      writeSavedRects(saved)
    },
    [apps],
  )

  const toggleMaximize = useCallback(
    (id) => {
      const target = windowsRef.current.find((item) => item.id === id)
      if (!target) return
      if (target.maximized) {
        // The viewport may have shrunk since maximize; fit the restore rect
        // into today's work area instead of trusting old pixels. Unlike
        // maximize itself, restoring is persisted so a reload keeps the rect.
        const area = currentWorkArea()
        const restored = fitRectToWorkArea(
          target.prevRect ?? {
            x: target.x,
            y: target.y,
            width: target.width,
            height: target.height,
          },
          area,
          apps[target.appKey],
        )
        setWindows((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...restored,
                  maximized: false,
                  prevRect: null,
                  snap: null,
                }
              : item,
          ),
        )
        commitWindowRect(id, restored, { fill: true, snap: null })
        announce(`${target.title} restored`)
        return
      }
      setWindows((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                maximized: true,
                snap: null,
                prevRect: { x: item.x, y: item.y, width: item.width, height: item.height },
              }
            : item,
        ),
      )
    },
    [announce, apps, commitWindowRect],
  )

  const snapWindow = useCallback(
    (id, zone) => {
      const target = windowsRef.current.find((item) => item.id === id)
      // Dialogs keep their centered geometry; compact windows fill the screen.
      if (!target || target.dialog || compact) return false

      if (zone === 'top') {
        // The top edge reuses maximize so the restore button and prevRect keep
        // working. Maximized geometry is never written to storage.
        if (target.maximized) return false
        setWindows((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  maximized: true,
                  snap: null,
                  prevRect: {
                    x: item.x,
                    y: item.y,
                    width: item.width,
                    height: item.height,
                  },
                }
              : item,
          ),
        )
        return true
      }

      // One helper feeds both the live preview and this drop.
      const rect = snapRect(zone, currentWorkArea(), apps[target.appKey])
      if (!rect) return false
      if (
        !target.maximized &&
        target.snap === zone &&
        target.x === rect.x &&
        target.y === rect.y &&
        target.width === rect.width &&
        target.height === rect.height
      ) {
        return false
      }

      // Keep the rect from before the window first snapped, and keep the
      // pre-maximize rect when a maximized window is snapped sideways.
      const currentRect = {
        x: target.x,
        y: target.y,
        width: target.width,
        height: target.height,
      }
      const restoreTo =
        (target.snap || target.maximized) && target.prevRect ? target.prevRect : currentRect

      setWindows((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                ...rect,
                maximized: false,
                snap: zone,
                prevRect: restoreTo,
              }
            : item,
        ),
      )
      // A snap is a geometry change like a resize, so remember it. Maximize is
      // deliberately not committed above.
      commitWindowRect(id, rect, { fill: true, snap: zone })
      return true
    },
    [apps, commitWindowRect, compact],
  )

  // Puts a snapped or maximized window back at the rect saved before that
  // state. Distinct from restoreWindow(), which un-minimizes.
  const restoreWindowRect = useCallback(
    (id) => {
      const target = windowsRef.current.find((item) => item.id === id)
      if (!target || target.dialog) return false
      if (!target.maximized && !target.snap && !target.prevRect) return false
      announce(`${target.title} restored`)

      const area = currentWorkArea()
      const app = apps[target.appKey]
      const fallback = defaultWindowRect(app, area)
      // Fit the old rect inside today's work area before it touches state or
      // storage, so a smaller viewport cannot restore a window off-screen.
      const restored = fitRectToWorkArea(target.prevRect ?? fallback, area, app)

      setWindows((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                ...restored,
                maximized: false,
                snap: null,
                prevRect: null,
              }
            : item,
        ),
      )
      commitWindowRect(id, restored, { fill: true, snap: null })
      return true
    },
    [announce, apps, commitWindowRect],
  )

  const activeId = useMemo(() => {
    const visible = windows.filter((item) => !item.minimized)
    if (visible.length === 0) return null
    return visible.reduce((top, item) => (item.z > top.z ? item : top)).id
  }, [windows])

  // Rotation or a viewport resize must never leave a window sized/placed off
  // screen with its title bar out of reach. Maximized windows reflow by CSS;
  // dialogs recenter, snaps recompute their zone, and normal windows fit.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onViewportChange = () => {
      setWindows((current) => {
        if (current.length === 0) return current
        const area = currentWorkArea()
        let changed = false
        const next = current.map((item) => {
          if (item.maximized) return item
          const app = apps[item.appKey]
          let rect
          if (item.dialog) {
            rect = defaultWindowRect(app, area)
          } else if (item.snap && isSnapZone(item.snap)) {
            rect = snapRect(item.snap, area, app)
          } else {
            rect = fitRectToWorkArea(
              { x: item.x, y: item.y, width: item.width, height: item.height },
              area,
              app,
            )
          }
          if (!rect) return item
          if (
            item.x === rect.x &&
            item.y === rect.y &&
            item.width === rect.width &&
            item.height === rect.height
          ) {
            return item
          }
          changed = true
          return { ...item, ...rect }
        })
        return changed ? next : current
      })
    }
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('orientationchange', onViewportChange)
    window.visualViewport?.addEventListener?.('resize', onViewportChange)
    return () => {
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('orientationchange', onViewportChange)
      window.visualViewport?.removeEventListener?.('resize', onViewportChange)
    }
  }, [apps])

  // Keyboard snap shortcuts, handled at desktop level so every app inherits
  // them: Ctrl+Alt+Left/Right/Up snaps the active window, Ctrl+Alt+Down restores
  // it. There is intentionally no visible hint; the roadmap documents them.
  // Text fields keep their caret/selection shortcuts, and modal messages win.
  useEffect(() => {
    if (typeof document === 'undefined') return

    const zoneByKey = {
      ArrowLeft: 'left',
      ArrowRight: 'right',
      ArrowUp: 'top',
      ArrowDown: 'restore',
    }

    const onKeyDown = (event) => {
      const zone = zoneByKey[event.key]
      if (!zone || !event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey) return
      if (compact || messages.length > 0) return
      // MessageBox (including the Shut Down confirmation) lives outside the
      // messages array, so treat any modal dialog as owning the keyboard.
      if (document.querySelector('[aria-modal="true"]')) return

      const target = event.target
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [contenteditable]')
      ) {
        return
      }

      const active = windowsRef.current.find((item) => item.id === activeId)
      if (!active || active.dialog || active.minimized) return

      // Only swallow the key when the window actually changes state.
      const changed =
        zone === 'restore' ? restoreWindowRect(active.id) : snapWindow(active.id, zone)
      if (changed) event.preventDefault()
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [activeId, compact, messages.length, restoreWindowRect, snapWindow])

  const value = useMemo(
    () => ({
      apps,
      windows,
      messages,
      announcement,
      activeId,
      compact,
      openApp,
      focusWindow,
      closeWindow,
      registerCloseGuard,
      minimizeWindow,
      restoreWindow,
      toggleMaximize,
      moveWindow,
      setWindowRect,
      commitWindowRect,
      snapWindow,
      restoreWindowRect,
      alertUser,
      closeMessage,
    }),
    [
      apps,
      windows,
      messages,
      announcement,
      activeId,
      compact,
      openApp,
      focusWindow,
      closeWindow,
      registerCloseGuard,
      minimizeWindow,
      restoreWindow,
      toggleMaximize,
      moveWindow,
      setWindowRect,
      commitWindowRect,
      snapWindow,
      restoreWindowRect,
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

// Apps that can also render standalone (tests, previews) use this optional
// form: no provider means no window API and no close guard registration.
export function useOptionalWindows() {
  return useContext(WindowManagerContext)
}
