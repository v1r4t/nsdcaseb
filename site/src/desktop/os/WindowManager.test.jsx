import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { WindowManagerProvider, useWindows } from './WindowManager'

const apps = {
  demo1: { title: 'One', icon: 'folder', width: 400, height: 300 },
  demo2: { title: 'Two', icon: 'folder', width: 400, height: 300 },
  demo3: { title: 'Three', icon: 'folder', width: 400, height: 300 },
  demo4: { title: 'Four', icon: 'folder', width: 400, height: 300 },
  demo5: { title: 'Five', icon: 'folder', width: 400, height: 300 },
}

const wrapper = ({ children }) => (
  <WindowManagerProvider apps={apps}>{children}</WindowManagerProvider>
)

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
})
