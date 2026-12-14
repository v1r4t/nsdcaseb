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

describe('Window', () => {
  it('renders the title and calls close', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()

    render(
      <Window win={windowRecord} active onFocus={() => {}} onClose={onClose}>
        hello window
      </Window>,
    )

    expect(screen.getByText('Demo - Notepad')).toBeInTheDocument()
    expect(screen.getByText('hello window')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close/i }))
    expect(onClose).toHaveBeenCalledWith('w1')
  })

  it('does not start a title-bar drag from a window button', () => {
    const onMove = vi.fn()

    render(
      <Window win={windowRecord} active onMove={onMove} onClose={() => {}}>
        hello window
      </Window>,
    )

    const close = screen.getByRole('button', { name: /close/i })
    const titlebar = close.closest('.window__titlebar')

    fireEvent.pointerDown(close, { button: 0, pointerId: 1, clientX: 40, clientY: 40 })
    fireEvent.pointerMove(titlebar, { pointerId: 1, clientX: 80, clientY: 80 })

    expect(onMove).not.toHaveBeenCalled()
  })

  it('still drags from the title bar', () => {
    const onMove = vi.fn()

    render(
      <Window win={windowRecord} active onMove={onMove} onClose={() => {}}>
        hello window
      </Window>,
    )

    const titlebar = screen.getByText('Demo - Notepad').closest('.window__titlebar')

    fireEvent.pointerDown(titlebar, { button: 0, pointerId: 2, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(titlebar, { pointerId: 2, clientX: 140, clientY: 120 })

    expect(onMove).toHaveBeenCalledWith('w1', expect.any(Number), expect.any(Number))
  })
})
