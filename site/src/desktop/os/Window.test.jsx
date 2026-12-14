import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Window from './Window'

const windowRecord = {
  id: 'w1',
  appKey: 'demo',
  title: 'Demo - Notepad',
  icon: 'notepad',
  x: 40,
  y: 40,
  width: 420,
  height: 300,
  z: 10,
  minimized: false,
  maximized: false,
  dialog: false,
}

const app = { title: 'Demo', minWidth: 380, minHeight: 260 }

const renderWindow = (props = {}) =>
  render(
    <Window win={windowRecord} app={app} active onClose={() => {}} {...props}>
      hello window
    </Window>,
  )

const getHandle = (container, edge) => container.querySelector(`[data-edge="${edge}"]`)

describe('Window', () => {
  it('renders the title and calls close', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    renderWindow({ onClose })

    expect(screen.getByText('Demo - Notepad')).toBeInTheDocument()
    expect(screen.getByText('hello window')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalledWith('w1')
  })

  it('does not start a title-bar drag from a window button', () => {
    const onMove = vi.fn()

    renderWindow({ onMove })

    const close = screen.getByRole('button', { name: /close/i })
    const titlebar = close.closest('.window__titlebar')

    fireEvent.pointerDown(close, { button: 0, pointerId: 1, clientX: 40, clientY: 40 })
    fireEvent.pointerMove(titlebar, { pointerId: 1, clientX: 80, clientY: 80 })

    expect(onMove).not.toHaveBeenCalled()
  })

  it('still drags from the title bar and commits on release', () => {
    const onMove = vi.fn()
    const onCommitRect = vi.fn()

    renderWindow({ onMove, onCommitRect })

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 2, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 2, clientX: 140, clientY: 120 })

    expect(onMove).toHaveBeenCalledWith('w1', 80, 60)

    fireEvent.pointerUp(titlebar, { pointerId: 2 })
    expect(onCommitRect).toHaveBeenCalledWith(
      'w1',
      {
        x: 80,
        y: 60,
        width: 420,
        height: 300,
      },
      { fill: true },
    )
  })

  it('resizes from the left edge by moving x and width', () => {
    const onResize = vi.fn()
    const { container } = renderWindow({ onResize })
    const west = getHandle(container, 'w')

    fireEvent.pointerDown(west, { button: 0, pointerId: 3, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(west, { pointerId: 3, clientX: 80, clientY: 100 })

    expect(onResize).toHaveBeenCalledWith('w1', {
      x: 20,
      y: 40,
      width: 440,
      height: 300,
    })
  })

  it('resizes from the top edge by moving y and height', () => {
    const onResize = vi.fn()
    const { container } = renderWindow({ onResize })
    const north = getHandle(container, 'n')

    fireEvent.pointerDown(north, { button: 0, pointerId: 4, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(north, { pointerId: 4, clientX: 100, clientY: 85 })

    expect(onResize).toHaveBeenCalledWith('w1', {
      x: 40,
      y: 25,
      width: 420,
      height: 315,
    })
  })

  it('clamps resizing to the app minimum size', () => {
    const onResize = vi.fn()
    const { container } = renderWindow({ onResize })
    const southEast = getHandle(container, 'se')

    fireEvent.pointerDown(southEast, {
      button: 0,
      pointerId: 5,
      clientX: 100,
      clientY: 100,
    })
    fireEvent.pointerMove(southEast, {
      pointerId: 5,
      clientX: -500,
      clientY: -500,
    })

    expect(onResize).toHaveBeenCalledWith('w1', {
      x: 40,
      y: 40,
      width: 380,
      height: 260,
    })
  })

  it('keeps a flush top edge fixed when resizing outward', () => {
    const onResize = vi.fn()
    const { container } = render(
      <Window win={{ ...windowRecord, y: 0 }} app={app} active onResize={onResize}>
        hello window
      </Window>,
    )
    const north = getHandle(container, 'n')

    fireEvent.pointerDown(north, { button: 0, pointerId: 7, clientX: 100, clientY: 0 })
    fireEvent.pointerMove(north, { pointerId: 7, clientX: 100, clientY: -40 })

    expect(onResize).toHaveBeenCalledWith('w1', {
      x: 40,
      y: 0,
      width: 420,
      height: 300,
    })
  })

  it('bounds an outward resize at the viewport edge', () => {
    const onResize = vi.fn()
    const { container } = renderWindow({ onResize })
    const east = getHandle(container, 'e')

    fireEvent.pointerDown(east, { button: 0, pointerId: 8, clientX: 460, clientY: 100 })
    fireEvent.pointerMove(east, { pointerId: 8, clientX: 2000, clientY: 100 })

    expect(onResize).toHaveBeenCalledWith('w1', {
      x: 40,
      y: 40,
      width: 984,
      height: 300,
    })
  })

  it('commits the rect once a resize ends', () => {
    const onResize = vi.fn()
    const onCommitRect = vi.fn()
    const { container } = renderWindow({ onResize, onCommitRect })
    const west = getHandle(container, 'w')

    fireEvent.pointerDown(west, { button: 0, pointerId: 6, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(west, { pointerId: 6, clientX: 80, clientY: 100 })
    fireEvent.pointerUp(west, { pointerId: 6 })

    expect(onCommitRect).toHaveBeenCalledWith(
      'w1',
      {
        x: 20,
        y: 40,
        width: 440,
        height: 300,
      },
      { fill: true },
    )
  })

  it('renders eight resize handles only when resizing is allowed', () => {
    const { container, rerender } = renderWindow()

    expect(container.querySelectorAll('[data-edge]')).toHaveLength(8)
    expect(getHandle(container, 'w')).toHaveAttribute('aria-hidden', 'true')

    rerender(
      <Window win={{ ...windowRecord, maximized: true }} app={app} active>
        hello window
      </Window>,
    )
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(0)

    rerender(
      <Window win={{ ...windowRecord, snap: 'left' }} app={app} active>
        hello window
      </Window>,
    )
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(0)

    rerender(
      <Window win={{ ...windowRecord, dialog: true }} app={app} active>
        hello window
      </Window>,
    )
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(0)

    rerender(
      <Window win={windowRecord} app={app} active compact>
        hello window
      </Window>,
    )
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(0)
  })

  it('previews a snap zone during a drag and applies it on release', () => {
    const onSnapPreview = vi.fn()
    const onSnap = vi.fn()
    const onCommitRect = vi.fn()

    renderWindow({ onSnapPreview, onSnap, onCommitRect })

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 11, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 11, clientX: 4, clientY: 300 })
    expect(onSnapPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({ zone: 'left', minWidth: 380, minHeight: 260 }),
    )

    fireEvent.pointerMove(titlebar, { pointerId: 11, clientX: 4, clientY: 4 })
    expect(onSnapPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({ zone: 'top-left', minWidth: 380, minHeight: 260 }),
    )

    fireEvent.pointerUp(titlebar, { pointerId: 11 })
    expect(onSnap).toHaveBeenCalledWith('w1', 'top-left')
    expect(onCommitRect).not.toHaveBeenCalled()
    expect(onSnapPreview).toHaveBeenLastCalledWith(null)
  })

  it('drops the preview without snapping on pointercancel', () => {
    const onSnapPreview = vi.fn()
    const onSnap = vi.fn()

    renderWindow({ onSnapPreview, onSnap })

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 12, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 12, clientX: 4, clientY: 300 })
    expect(onSnapPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({ zone: 'left' }),
    )

    fireEvent.pointerCancel(titlebar, { pointerId: 12 })
    expect(onSnap).not.toHaveBeenCalled()
    expect(onSnapPreview).toHaveBeenLastCalledWith(null)
  })

  it('does not snap or preview from a dialog', () => {
    const onSnapPreview = vi.fn()
    const onSnap = vi.fn()

    render(
      <Window
        win={{ ...windowRecord, dialog: true }}
        app={app}
        active
        onSnapPreview={onSnapPreview}
        onSnap={onSnap}
      >
        hello window
      </Window>,
    )

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 13, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 13, clientX: 4, clientY: 4 })
    fireEvent.pointerUp(titlebar, { pointerId: 13 })

    expect(onSnapPreview).not.toHaveBeenCalled()
    expect(onSnap).not.toHaveBeenCalled()
  })

  it('does not drag or preview in compact mode', () => {
    const onMove = vi.fn()
    const onSnapPreview = vi.fn()
    const onSnap = vi.fn()

    renderWindow({ compact: true, onMove, onSnapPreview, onSnap })

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 14, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 14, clientX: 4, clientY: 300 })
    fireEvent.pointerUp(titlebar, { pointerId: 14 })

    expect(onMove).not.toHaveBeenCalled()
    expect(onSnapPreview).not.toHaveBeenCalled()
    expect(onSnap).not.toHaveBeenCalled()
  })

  it('does not clear a preview when only the callback identity changes', () => {
    const first = vi.fn()
    const second = vi.fn()
    const view = (onSnapPreview) => (
      <Window
        win={windowRecord}
        app={app}
        active
        onClose={() => {}}
        onSnapPreview={onSnapPreview}
      >
        hello window
      </Window>
    )
    const { rerender } = render(view(first))
    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 17, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 17, clientX: 4, clientY: 300 })
    expect(first).toHaveBeenCalled()

    first.mockClear()
    rerender(view(second))

    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
  })

  it('restores a snapped window on drag and keeps the restored size', () => {
    const onMove = vi.fn()
    const onRestoreRect = vi.fn()
    const onCommitRect = vi.fn()

    render(
      <Window
        win={{
          ...windowRecord,
          x: 0,
          y: 0,
          width: 512,
          height: 738,
          snap: 'left',
          prevRect: { x: 40, y: 40, width: 420, height: 300 },
        }}
        app={app}
        active
        onMove={onMove}
        onCommitRect={onCommitRect}
        onRestoreRect={onRestoreRect}
      >
        hello window
      </Window>,
    )

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')
    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 15, clientX: 700, clientY: 100 })

    // A click alone must not restore the window.
    expect(onRestoreRect).not.toHaveBeenCalled()
    expect(onMove).not.toHaveBeenCalled()

    fireEvent.pointerMove(titlebar, { pointerId: 15, clientX: 740, clientY: 120 })
    expect(onRestoreRect).toHaveBeenCalledWith('w1')
    // The pointer keeps the restored title bar: 740 - width/2, 120 - 10.
    expect(onMove).toHaveBeenLastCalledWith('w1', 530, 110)

    fireEvent.pointerMove(titlebar, { pointerId: 15, clientX: 780, clientY: 140 })
    expect(onMove).toHaveBeenLastCalledWith('w1', 570, 130)

    fireEvent.pointerUp(titlebar, { pointerId: 15 })
    expect(onCommitRect).toHaveBeenCalledWith(
      'w1',
      {
        x: 570,
        y: 130,
        width: 420,
        height: 300,
      },
      { fill: true },
    )
  })

  it('restores a maximized window when its title bar is dragged', () => {
    const onMove = vi.fn()
    const onRestoreRect = vi.fn()

    render(
      <Window
        win={{
          ...windowRecord,
          maximized: true,
          prevRect: { x: 40, y: 40, width: 420, height: 300 },
        }}
        app={app}
        active
        onMove={onMove}
        onRestoreRect={onRestoreRect}
      >
        hello window
      </Window>,
    )

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')
    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 16, clientX: 900, clientY: 50 })
    expect(onRestoreRect).not.toHaveBeenCalled()

    fireEvent.pointerMove(titlebar, { pointerId: 16, clientX: 920, clientY: 60 })
    expect(onRestoreRect).toHaveBeenCalledWith('w1')
    expect(onMove).toHaveBeenLastCalledWith('w1', 710, 50)
  })
})
