import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Window from './Window'
import { SnapPreview } from './WindowLayer'
import {
  SNAP_THRESHOLD,
  WindowManagerProvider,
  getWorkArea,
  snapRect,
  snapZoneAt,
  useWindows,
} from './WindowManager'

const apps = {
  demo1: { title: 'One', icon: 'folder', width: 400, height: 300, minWidth: 380, minHeight: 260 },
  demo2: { title: 'Two', icon: 'folder', width: 400, height: 300, minWidth: 300, minHeight: 180 },
  demo3: { title: 'Three', icon: 'folder', width: 400, height: 300, minWidth: 300, minHeight: 180 },
  demo4: { title: 'Four', icon: 'folder', width: 400, height: 300, minWidth: 300, minHeight: 180 },
  demo5: { title: 'Five', icon: 'folder', width: 400, height: 300, minWidth: 300, minHeight: 180 },
  events: { title: 'Events', icon: 'folder', width: 860, height: 540, minWidth: 560, minHeight: 340 },
  demoDialog: {
    title: 'Dialog',
    icon: 'mail',
    width: 400,
    height: 300,
    minWidth: 320,
    minHeight: 220,
    dialog: true,
  },
}

const wrapper = ({ children }) => (
  <WindowManagerProvider apps={apps}>{children}</WindowManagerProvider>
)

const open = (result, appKey) => {
  act(() => result.current.openApp(appKey))
  return result.current.windows.find((win) => win.appKey === appKey)
}

// jsdom has no layout engine, so custom properties are empty by default.
// Mock only the root element's computed style to exercise the safe-area math.
const stubWorkAreaVars = (overrides = {}) => {
  const native = window.getComputedStyle.bind(window)
  const values = {
    '--w98-safe-top': '0px',
    '--w98-safe-right': '0px',
    '--w98-safe-bottom': '0px',
    '--w98-safe-left': '0px',
    '--w98-taskbar': '30px',
    ...overrides,
  }
  return vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (element === document.documentElement) {
      return {
        getPropertyValue: (name) => values[name] ?? '',
      }
    }
    return native(element, pseudo)
  })
}

function KeyboardResizeHarness() {
  const {
    windows,
    openApp,
    closeWindow,
    setWindowRect,
    commitWindowRect,
  } = useWindows()
  const win = windows.find((item) => item.appKey === 'demo1')

  return (
    <>
      <button
        type="button"
        onClick={() => (win ? closeWindow(win.id) : openApp('demo1'))}
      >
        {win ? 'Close harness' : 'Open harness'}
      </button>
      {win ? (
        <Window
          win={win}
          app={apps.demo1}
          active
          onClose={() => closeWindow(win.id)}
          onResize={setWindowRect}
          onCommitRect={commitWindowRect}
        >
          body
        </Window>
      ) : null}
    </>
  )
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('WindowManager', () => {
  it('opens, focuses, minimizes and closes windows', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })

    act(() => result.current.openApp('demo1'))
    expect(result.current.windows).toHaveLength(1)
    const id = result.current.windows[0].id
    expect(result.current.activeId).toBe(id)

    act(() => result.current.minimizeWindow(id))
    expect(result.current.windows[0].minimized).toBe(true)
    expect(result.current.activeId).toBeNull()

    act(() => result.current.restoreWindow(id))
    expect(result.current.windows[0].minimized).toBe(false)
    expect(result.current.activeId).toBe(id)

    act(() => result.current.closeWindow(id))
    expect(result.current.windows).toHaveLength(0)
  })

  it('shows the memory message at the fifth window', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })

    for (const key of ['demo1', 'demo2', 'demo3', 'demo4']) {
      act(() => result.current.openApp(key))
    }
    act(() => result.current.openApp('demo5'))

    expect(result.current.windows).toHaveLength(4)
    expect(result.current.messages[0].title).toMatch(/memory/i)
  })

  it('sets a rect and clamps it to the app minimum size', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() =>
      result.current.setWindowRect(win.id, { x: 24, y: 32, width: 500, height: 360 }),
    )
    expect(result.current.windows[0]).toMatchObject({
      x: 24,
      y: 32,
      width: 500,
      height: 360,
    })

    act(() =>
      result.current.setWindowRect(win.id, { x: 24, y: 32, width: 100, height: 100 }),
    )
    expect(result.current.windows[0]).toMatchObject({
      x: 24,
      y: 32,
      width: 380,
      height: 260,
    })
  })

  it('moves a window without changing its size', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() => result.current.moveWindow(win.id, 60, 70))

    expect(result.current.windows[0]).toMatchObject({
      x: 60,
      y: 70,
      width: 400,
      height: 300,
    })

    act(() => result.current.moveWindow(win.id, -40, -10))

    expect(result.current.windows[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    })
  })

  it('saves a rect on commit and restores it when the app reopens', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() =>
      result.current.setWindowRect(win.id, { x: 64, y: 72, width: 520, height: 380 }),
    )
    act(() => result.current.commitWindowRect(win.id))

    expect(JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))).toEqual({
      demo1: { x: 64, y: 72, width: 520, height: 380, snap: null },
    })

    act(() => result.current.closeWindow(win.id))
    const reopened = open(result, 'demo1')

    expect(reopened).toMatchObject({ x: 64, y: 72, width: 520, height: 380 })
  })

  it('stores the clamped rect on commit', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() =>
      result.current.setWindowRect(win.id, { x: 10, y: 10, width: 100, height: 100 }),
    )
    act(() =>
      result.current.commitWindowRect(win.id, { x: 10, y: 10, width: 100, height: 100 }),
    )

    expect(result.current.windows[0]).toMatchObject({
      x: 10,
      y: 10,
      width: 380,
      height: 260,
    })
    expect(JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))).toEqual({
      demo1: { x: 10, y: 10, width: 380, height: 260, snap: null },
    })
  })

  it('stores whole-pixel, full-height rects on a fill commit', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() =>
      result.current.commitWindowRect(
        win.id,
        { x: 10.4, y: 10.6, width: 512.5, height: 738 },
        { fill: true },
      ),
    )

    expect(JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))).toEqual({
      demo1: { x: 10, y: 11, width: 513, height: 738, snap: null },
    })
  })

  it('clamps a restored rect to a smaller viewport', () => {
    window.localStorage.setItem(
      'nsdc.windowRects.v1',
      JSON.stringify({ demo1: { x: 900, y: 600, width: 700, height: 500 } }),
    )
    vi.stubGlobal('innerWidth', 800)
    vi.stubGlobal('innerHeight', 480)

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    expect(win).toMatchObject({ x: 92, y: 8, width: 700, height: 434 })
  })

  it('does not restore saved geometry for dialogs', () => {
    window.localStorage.setItem(
      'nsdc.windowRects.v1',
      JSON.stringify({ demoDialog: { x: 10, y: 10, width: 420, height: 320 } }),
    )

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demoDialog')

    expect(win).toMatchObject({ dialog: true, x: 312, y: 219, width: 400, height: 300 })
  })

  it('does not save dialog geometry on commit', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demoDialog')

    act(() =>
      result.current.setWindowRect(win.id, { x: 20, y: 20, width: 400, height: 300 }),
    )
    act(() =>
      result.current.commitWindowRect(win.id, { x: 20, y: 20, width: 400, height: 300 }),
    )

    expect(window.localStorage.getItem('nsdc.windowRects.v1')).toBeNull()
  })

  it('ignores malformed saved geometry', () => {
    window.localStorage.setItem('nsdc.windowRects.v1', '{oops')

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    expect(result.current.windows).toHaveLength(1)
    expect(win).toMatchObject({ x: 116, y: 40, width: 400, height: 300 })
  })

  it('still opens windows when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    expect(result.current.windows).toHaveLength(1)
    act(() =>
      result.current.setWindowRect(win.id, { x: 10, y: 10, width: 400, height: 300 }),
    )
    expect(() => {
      act(() => result.current.commitWindowRect(win.id))
    }).not.toThrow()
  })

  it('closes a window without a guard immediately', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    let closed = false
    act(() => {
      closed = result.current.closeWindow(win.id)
    })

    expect(closed).toBe(true)
    expect(result.current.windows).toHaveLength(0)
    expect(result.current.messages).toHaveLength(0)
  })

  it('closes immediately when a close guard returns true', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const guard = vi.fn(() => true)

    act(() => {
      result.current.registerCloseGuard(win.id, guard)
    })
    let closed = false
    act(() => {
      closed = result.current.closeWindow(win.id)
    })

    expect(guard).toHaveBeenCalledTimes(1)
    expect(closed).toBe(true)
    expect(result.current.windows).toHaveLength(0)
    expect(result.current.messages).toHaveLength(0)
  })

  it('blocks close when a guard returns false until Discard is confirmed', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const onDiscard = vi.fn()

    act(() => {
      result.current.registerCloseGuard(win.id, () => false, { onDiscard })
    })
    let closed = true
    act(() => {
      closed = result.current.closeWindow(win.id)
    })

    expect(closed).toBe(false)
    expect(result.current.windows).toHaveLength(1)
    const message = result.current.messages[0]
    expect(message.text).toBe('Discard your draft?')
    expect(message.buttons).toEqual([
      { label: 'Keep editing', value: 'keep' },
      { label: 'Discard', value: 'discard' },
    ])

    // Keep editing, or dismissing the confirm (Escape/close), leaves the window open.
    act(() => {
      message.onAction?.('keep')
      result.current.closeMessage(message.id)
    })
    expect(result.current.windows).toHaveLength(1)
    expect(onDiscard).not.toHaveBeenCalled()

    const onClosed = vi.fn()
    act(() => {
      closed = result.current.closeWindow(win.id, onClosed)
    })
    expect(closed).toBe(false)
    const confirm = result.current.messages[0]
    act(() => {
      confirm.onAction?.('discard')
      result.current.closeMessage(confirm.id)
    })

    expect(onDiscard).toHaveBeenCalledTimes(1)
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(result.current.windows).toHaveLength(0)
  })

  it('keeps the window open when the pending confirm is dismissed without Discard', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const onDiscard = vi.fn()
    const onClosed = vi.fn()

    act(() => {
      result.current.registerCloseGuard(win.id, () => false, { onDiscard })
    })
    act(() => {
      result.current.closeWindow(win.id, onClosed)
    })
    const confirm = result.current.messages[0]
    act(() => result.current.closeMessage(confirm.id))

    expect(result.current.windows).toHaveLength(1)
    expect(result.current.messages).toHaveLength(0)
    expect(onDiscard).not.toHaveBeenCalled()
    expect(onClosed).not.toHaveBeenCalled()
  })

  it('stops guarding a window after the unregister cleanup runs', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    let unregister

    act(() => {
      unregister = result.current.registerCloseGuard(win.id, () => false)
    })
    act(() => unregister())
    let closed = false
    act(() => {
      closed = result.current.closeWindow(win.id)
    })

    expect(closed).toBe(true)
    expect(result.current.windows).toHaveLength(0)
    expect(result.current.messages).toHaveLength(0)
  })

  it('still closes when the onDiscard callback throws', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() => {
      result.current.registerCloseGuard(win.id, () => false, {
        onDiscard: () => {
          throw new Error('discard cleanup failed')
        },
      })
    })
    act(() => {
      result.current.closeWindow(win.id)
    })
    const confirm = result.current.messages[0]

    expect(() => {
      act(() => {
        confirm.onAction?.('discard')
        result.current.closeMessage(confirm.id)
      })
    }).not.toThrow()
    expect(result.current.windows).toHaveLength(0)
    expect(result.current.messages).toHaveLength(0)
  })
})

describe('snapRect', () => {
  const areas = [
    { label: '1024x738', width: 1024, height: 738 },
    { label: '1440x900', width: 1440, height: 900 },
  ]

  for (const area of areas) {
    it(`maps every zone on ${area.label}`, () => {
      const workArea = { width: area.width, height: area.height }
      const halfWidth = area.width / 2
      const halfHeight = area.height / 2

      expect(snapRect('left', workArea)).toEqual({
        x: 0,
        y: 0,
        width: halfWidth,
        height: area.height,
      })
      expect(snapRect('right', workArea)).toEqual({
        x: halfWidth,
        y: 0,
        width: halfWidth,
        height: area.height,
      })
      expect(snapRect('top', workArea)).toEqual({
        x: 0,
        y: 0,
        width: area.width,
        height: area.height,
      })
      expect(snapRect('top-left', workArea)).toEqual({
        x: 0,
        y: 0,
        width: halfWidth,
        height: halfHeight,
      })
      expect(snapRect('top-right', workArea)).toEqual({
        x: halfWidth,
        y: 0,
        width: halfWidth,
        height: halfHeight,
      })
      expect(snapRect('bottom-left', workArea)).toEqual({
        x: 0,
        y: halfHeight,
        width: halfWidth,
        height: halfHeight,
      })
      expect(snapRect('bottom-right', workArea)).toEqual({
        x: halfWidth,
        y: halfHeight,
        width: halfWidth,
        height: halfHeight,
      })
    })
  }

  it('returns null for restore and unusable work areas', () => {
    expect(snapRect('restore', { width: 1024, height: 738 })).toBeNull()
    expect(snapRect('left', { width: 0, height: 738 })).toBeNull()
    expect(snapRect('left', {})).toBeNull()
  })

  it('raises a half to minWidth and anchors the right edge', () => {
    expect(
      snapRect('right', { width: 1024, height: 738 }, { minWidth: 560, minHeight: 340 }),
    ).toEqual({ x: 464, y: 0, width: 560, height: 738 })
  })

  it('raises a bottom quarter to minHeight and anchors the bottom edge', () => {
    const rect = snapRect(
      'bottom-left',
      { width: 1024, height: 738 },
      { minWidth: 300, minHeight: 400 },
    )

    expect(rect).toEqual({ x: 0, y: 338, width: 512, height: 400 })
    expect(rect.y + rect.height).toBe(738)
  })
})

describe('snapZoneAt', () => {
  const area = { width: 1024, height: 738 }

  it('detects the left, right and top edges within the 12px threshold', () => {
    expect(snapZoneAt(SNAP_THRESHOLD, 300, area)).toBe('left')
    expect(snapZoneAt(SNAP_THRESHOLD + 1, 300, area)).toBeNull()
    expect(snapZoneAt(1024 - SNAP_THRESHOLD, 300, area)).toBe('right')
    expect(snapZoneAt(1024 - SNAP_THRESHOLD - 1, 300, area)).toBeNull()
    expect(snapZoneAt(500, SNAP_THRESHOLD, area)).toBe('top')
    expect(snapZoneAt(500, SNAP_THRESHOLD + 1, area)).toBeNull()
    expect(snapZoneAt(500, 300, area)).toBeNull()
  })

  it('prefers corners to edges and ignores the bottom edge alone', () => {
    expect(snapZoneAt(4, 4, area)).toBe('top-left')
    expect(snapZoneAt(1020, 4, area)).toBe('top-right')
    expect(snapZoneAt(4, 734, area)).toBe('bottom-left')
    expect(snapZoneAt(1020, 734, area)).toBe('bottom-right')
    expect(snapZoneAt(500, 734, area)).toBeNull()
  })

  it('honours a custom threshold', () => {
    expect(snapZoneAt(20, 300, { ...area, threshold: 24 })).toBe('left')
    expect(snapZoneAt(20, 300, { ...area, threshold: 8 })).toBeNull()
  })
})

describe('safe-area work area', () => {
  it('falls back to zero insets and a 30px taskbar when CSS vars are absent', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)

    expect(getWorkArea()).toEqual({ x: 0, y: 0, width: 1024, height: 738 })
  })

  it('reads safe-area insets and taskbar height from root CSS variables', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    stubWorkAreaVars({
      '--w98-safe-top': '20px',
      '--w98-safe-right': '10px',
      '--w98-safe-bottom': '8px',
      '--w98-safe-left': '12px',
      '--w98-taskbar': '34px',
    })

    expect(getWorkArea()).toEqual({ x: 12, y: 20, width: 1002, height: 706 })
  })

  it('renders the snap preview with the same inset work area as the drop', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    stubWorkAreaVars({
      '--w98-safe-top': '20px',
      '--w98-safe-left': '10px',
    })

    // The left snap is 560px wide (Events' minimum), full work-area height.
    const { container } = render(
      <SnapPreview preview={{ zone: 'left', minWidth: 560, minHeight: 340 }} />,
    )
    const element = container.querySelector('.snap-preview')
    const previewRect = {
      x: Number.parseFloat(element.style.left),
      y: Number.parseFloat(element.style.top),
      width: Number.parseFloat(element.style.width),
      height: Number.parseFloat(element.style.height),
    }
    expect(previewRect).toEqual({ x: 10, y: 20, width: 560, height: 718 })

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')
    act(() => result.current.snapWindow(win.id, 'left'))
    const dropped = result.current.windows.find((item) => item.id === win.id)

    expect(previewRect).toEqual({
      x: dropped.x,
      y: dropped.y,
      width: dropped.width,
      height: dropped.height,
    })
  })

  it('snaps, centers dialogs, and clamps inside the inset work area', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    stubWorkAreaVars({
      '--w98-safe-top': '20px',
      '--w98-safe-right': '10px',
      '--w98-safe-bottom': '8px',
      '--w98-safe-left': '12px',
    })

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')

    act(() => result.current.snapWindow(win.id, 'right'))
    expect(result.current.windows.find((item) => item.id === win.id)).toMatchObject({
      x: 454,
      y: 20,
      width: 560,
      height: 710,
      snap: 'right',
    })

    const dialog = open(result, 'demoDialog')
    expect(dialog).toMatchObject({ x: 313, y: 225, width: 400, height: 300 })

    act(() => result.current.moveWindow(win.id, -100, -100))
    expect(result.current.windows.find((item) => item.id === win.id)).toMatchObject({
      x: 12,
      y: 20,
    })

    act(() =>
      result.current.setWindowRect(win.id, {
        x: -50,
        y: -50,
        width: 5000,
        height: 5000,
      }),
    )
    expect(result.current.windows.find((item) => item.id === win.id)).toMatchObject({
      x: 12,
      y: 20,
      width: 1002,
      height: 710,
    })
  })
})

describe('window restore geometry', () => {
  const savedRects = () => JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))

  it('persists the maximize Restore button rect and never maximize', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const original = { x: 116, y: 40, width: 400, height: 300 }

    act(() => result.current.toggleMaximize(win.id))
    expect(window.localStorage.getItem('nsdc.windowRects.v1')).toBeNull()

    act(() => result.current.toggleMaximize(win.id))
    expect(savedRects()).toEqual({ demo1: { ...original, snap: null } })

    act(() => result.current.closeWindow(win.id))
    const reopened = open(result, 'demo1')
    expect(reopened).toMatchObject(original)
  })

  it('clears a stored snap when the maximize Restore button restores', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo3')

    act(() => result.current.snapWindow(win.id, 'right'))
    expect(savedRects()).toEqual({
      demo3: { x: 512, y: 0, width: 512, height: 738, snap: 'right' },
    })

    act(() => result.current.toggleMaximize(win.id))
    // Maximize itself must not touch storage.
    expect(savedRects().demo3.snap).toBe('right')

    act(() => result.current.toggleMaximize(win.id))
    expect(savedRects()).toEqual({
      demo3: { x: 512, y: 0, width: 512, height: 738, snap: null },
    })
  })

  it('reopens a saved full-height normal window without keepInView slack', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    window.localStorage.setItem(
      'nsdc.windowRects.v1',
      JSON.stringify({ events: { x: 40, y: 0, width: 700, height: 738 } }),
    )

    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')

    expect(win).toMatchObject({ x: 40, y: 0, width: 700, height: 738 })
  })

  it('allows setWindowRect to reach the full work area', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() =>
      result.current.setWindowRect(win.id, { x: 0, y: 0, width: 1024, height: 738 }),
    )

    expect(result.current.windows[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 1024,
      height: 738,
    })
  })
})

describe('WindowManager snapping', () => {
  const savedRects = () => JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))

  const pressSnapKey = (key, options = {}) => {
    const { target = document, ...init } = options
    const event = new KeyboardEvent('keydown', {
      key,
      ctrlKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
      ...init,
    })
    act(() => {
      target.dispatchEvent(event)
    })
    return event
  }

  it('snaps halves and quarters and keeps the pre-snap rect', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const original = { x: win.x, y: win.y, width: win.width, height: win.height }

    act(() => result.current.snapWindow(win.id, 'left'))
    expect(result.current.windows[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 512,
      height: 738,
      snap: 'left',
      maximized: false,
    })
    expect(result.current.windows[0].prevRect).toEqual(original)

    act(() => result.current.snapWindow(win.id, 'bottom-right'))
    expect(result.current.windows[0]).toMatchObject({
      x: 512,
      y: 369,
      width: 512,
      height: 369,
      snap: 'bottom-right',
    })
    // Moving between zones keeps the first pre-snap rect.
    expect(result.current.windows[0].prevRect).toEqual(original)
  })

  it('persists a snapped rect, does not persist maximize, and restores', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo3')

    act(() => result.current.snapWindow(win.id, 'right'))
    expect(savedRects()).toEqual({
      demo3: { x: 512, y: 0, width: 512, height: 738, snap: 'right' },
    })

    act(() => result.current.snapWindow(win.id, 'top'))
    expect(result.current.windows[0]).toMatchObject({ maximized: true, snap: null })
    // Maximized geometry never reaches storage.
    expect(savedRects()).toEqual({
      demo3: { x: 512, y: 0, width: 512, height: 738, snap: 'right' },
    })

    act(() => result.current.restoreWindowRect(win.id))
    expect(result.current.windows[0]).toMatchObject({
      x: 512,
      y: 0,
      width: 512,
      height: 738,
      maximized: false,
      prevRect: null,
    })
    expect(savedRects()).toEqual({
      demo3: { x: 512, y: 0, width: 512, height: 738, snap: null },
    })
  })

  it('restores the previous size when a snapped window is dragged away', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const original = { x: win.x, y: win.y, width: win.width, height: win.height }

    act(() => result.current.snapWindow(win.id, 'top-left'))
    expect(result.current.windows[0]).toMatchObject({ width: 512, height: 369 })

    act(() => result.current.restoreWindowRect(win.id))
    expect(result.current.windows[0]).toMatchObject(original)
    expect(result.current.windows[0].snap).toBeNull()
    expect(result.current.windows[0].prevRect).toBeNull()
  })

  it('keeps maximize and restore working alongside snapping', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')
    const original = { x: win.x, y: win.y, width: win.width, height: win.height }

    act(() => result.current.toggleMaximize(win.id))
    expect(result.current.windows[0]).toMatchObject({ maximized: true })
    expect(result.current.windows[0].prevRect).toEqual(original)

    act(() => result.current.toggleMaximize(win.id))
    expect(result.current.windows[0]).toMatchObject(original)
    expect(result.current.windows[0].maximized).toBe(false)
    expect(result.current.windows[0].prevRect).toBeNull()
  })

  it('fits the maximize Restore button path into a shrunken work area', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() => result.current.moveWindow(win.id, 900, 400))
    act(() => result.current.toggleMaximize(win.id))

    vi.stubGlobal('innerWidth', 800)
    vi.stubGlobal('innerHeight', 480)
    act(() => result.current.toggleMaximize(win.id))

    expect(result.current.windows[0]).toMatchObject({
      x: 400,
      y: 150,
      width: 400,
      height: 300,
      maximized: false,
    })
  })

  it('maps Ctrl+Alt+arrows to snap and restore', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo2')
    const original = { x: win.x, y: win.y, width: win.width, height: win.height }

    const left = pressSnapKey('ArrowLeft')
    expect(left.defaultPrevented).toBe(true)
    expect(result.current.windows[0]).toMatchObject({ x: 0, width: 512, snap: 'left' })

    pressSnapKey('ArrowDown')
    expect(result.current.windows[0]).toMatchObject(original)
    expect(result.current.windows[0].snap).toBeNull()

    pressSnapKey('ArrowRight')
    expect(result.current.windows[0]).toMatchObject({ x: 512, width: 512, snap: 'right' })
    pressSnapKey('ArrowDown')
    expect(result.current.windows[0]).toMatchObject(original)

    pressSnapKey('ArrowUp')
    expect(result.current.windows[0]).toMatchObject({ maximized: true })
    pressSnapKey('ArrowDown')
    expect(result.current.windows[0]).toMatchObject(original)
    expect(result.current.windows[0].maximized).toBe(false)
  })

  it('ignores the shortcut without Ctrl+Alt', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    open(result, 'demo2')

    const event = pressSnapKey('ArrowLeft', { ctrlKey: false })

    expect(event.defaultPrevented).toBe(false)
    expect(result.current.windows[0]).toMatchObject({ x: 116, width: 400 })
    expect(result.current.windows[0].snap).toBeNull()
  })

  it('ignores the shortcut for dialogs', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demoDialog')

    pressSnapKey('ArrowLeft')
    act(() => result.current.snapWindow(win.id, 'left'))

    expect(result.current.windows[0]).toMatchObject({
      x: 312,
      y: 219,
      width: 400,
      height: 300,
      maximized: false,
      snap: null,
    })
  })

  it('ignores the shortcut in text fields', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    open(result, 'demo2')
    const input = document.createElement('input')
    document.body.appendChild(input)

    try {
      const event = pressSnapKey('ArrowLeft', { target: input })
      expect(event.defaultPrevented).toBe(false)
      expect(result.current.windows[0]).toMatchObject({ x: 116, width: 400 })
    } finally {
      input.remove()
    }
  })

  it('ignores the shortcut in compact mode', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    const { result } = renderHook(() => useWindows(), { wrapper })
    open(result, 'demo2')

    expect(result.current.compact).toBe(true)
    pressSnapKey('ArrowLeft')
    act(() => result.current.snapWindow(result.current.windows[0].id, 'left'))

    expect(result.current.windows[0]).toMatchObject({ x: 116, width: 400 })
    expect(result.current.windows[0].snap).toBeNull()
  })

  it('previews and drops the same min-sized right-half rect', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')
    const area = { width: 1024, height: 738 }

    // The preview and the drop both call snapRect with the same app minima.
    const preview = snapRect('right', area, apps.events)
    expect(preview).toEqual({ x: 464, y: 0, width: 560, height: 738 })

    act(() => result.current.snapWindow(win.id, 'right'))

    expect(result.current.windows[0]).toMatchObject(preview)
    expect(preview.x + preview.width).toBe(area.width)
    expect(savedRects()).toEqual({ events: { ...preview, snap: 'right' } })
  })

  it('reopens a snapped window flush with its zone and the current viewport', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')

    act(() => result.current.snapWindow(win.id, 'right'))
    act(() => result.current.closeWindow(win.id))

    // Reopen on a wider viewport: the zone is re-applied by the helper, not
    // the old pixels from the narrower screen.
    vi.stubGlobal('innerWidth', 1440)
    vi.stubGlobal('innerHeight', 900)
    const reopened = open(result, 'events')

    expect(reopened).toMatchObject({
      x: 720,
      y: 0,
      width: 720,
      height: 870,
      snap: 'right',
      maximized: false,
    })
    // No pre-snap rect survived the reload: the centered app default is used.
    expect(reopened.prevRect).toEqual({ x: 290, y: 165, width: 860, height: 540 })

    act(() => result.current.restoreWindowRect(reopened.id))
    expect(result.current.windows[0]).toMatchObject({
      x: 290,
      y: 165,
      width: 860,
      height: 540,
      snap: null,
      prevRect: null,
    })
  })

  it('prevents the default only when the shortcut changes state', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo2')

    // Ctrl+Alt+Down on a normal window is a no-op.
    const down = pressSnapKey('ArrowDown')
    expect(down.defaultPrevented).toBe(false)
    expect(result.current.windows[0].snap).toBeNull()

    // A repeat snap to the same zone is also a no-op.
    expect(pressSnapKey('ArrowLeft').defaultPrevented).toBe(true)
    expect(pressSnapKey('ArrowLeft').defaultPrevented).toBe(false)

    act(() => result.current.toggleMaximize(win.id))
    const up = pressSnapKey('ArrowUp')
    expect(up.defaultPrevented).toBe(false)
    expect(result.current.windows[0].maximized).toBe(true)
  })

  it('ignores the shortcut while a modal dialog is open', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    open(result, 'demo2')
    const modal = document.createElement('div')
    modal.setAttribute('aria-modal', 'true')
    document.body.appendChild(modal)

    try {
      const event = pressSnapKey('ArrowLeft')
      expect(event.defaultPrevented).toBe(false)
      expect(result.current.windows[0]).toMatchObject({ x: 116, width: 400 })
      expect(result.current.windows[0].snap).toBeNull()
    } finally {
      modal.remove()
    }
  })

  it('clamps a restore rect into a shrunken work area', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'demo1')

    act(() => result.current.moveWindow(win.id, 900, 400))
    act(() => result.current.toggleMaximize(win.id))

    vi.stubGlobal('innerWidth', 800)
    vi.stubGlobal('innerHeight', 480)
    act(() => result.current.restoreWindowRect(win.id))

    expect(result.current.windows[0]).toMatchObject({
      x: 400,
      y: 150,
      width: 400,
      height: 300,
    })
  })

  it('refits open windows when the viewport rotates', () => {
    const { result } = renderHook(() => useWindows(), { wrapper })
    const win = open(result, 'events')

    act(() => result.current.moveWindow(win.id, 100, 300))
    vi.stubGlobal('innerWidth', 390)
    vi.stubGlobal('innerHeight', 844)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    expect(result.current.windows[0]).toMatchObject({
      x: 0,
      y: 274,
      width: 390,
      height: 540,
    })
  })

  it('persists a keyboard resize across close and reopen', () => {
    vi.stubGlobal('innerWidth', 1024)
    vi.stubGlobal('innerHeight', 768)

    render(
      <WindowManagerProvider apps={apps}>
        <KeyboardResizeHarness />
      </WindowManagerProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Open harness' }))
    const titlebar = screen.getByRole('heading', { level: 2, name: 'One' }).closest(
      '.window__titlebar',
    )
    titlebar.focus()
    fireEvent.keyDown(titlebar, { key: 'ArrowRight', shiftKey: true })

    expect(JSON.parse(window.localStorage.getItem('nsdc.windowRects.v1'))).toMatchObject({
      demo1: { width: 416 },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Close One' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open harness' }))

    expect(screen.getByRole('region', { name: 'One' })).toHaveStyle({
      width: '416px',
    })
  })
})
