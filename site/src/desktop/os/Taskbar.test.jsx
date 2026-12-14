import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Taskbar from './Taskbar'
import { formatTime } from './calendar'

const { clockState } = vi.hoisted(() => ({
  clockState: { now: new Date(2026, 11, 14, 22, 30) },
}))

vi.mock('./useClock', () => ({
  useClock: () => clockState.now,
}))
vi.mock('./WindowManager', () => ({
  useWindows: () => ({ windows: [], activeId: null }),
}))
vi.mock('./useWindowActions', () => ({
  useWindowActions: () => ({ focusAndSync: vi.fn() }),
}))

beforeEach(() => {
  clockState.now = new Date(2026, 11, 14, 22, 30)
})

const clockButton = () => screen.getByRole('button', { name: /^Open calendar,/ })

const renderTaskbar = () => {
  const user = userEvent.setup()
  const onToggleStart = vi.fn()
  const view = render(<Taskbar startOpen={false} onToggleStart={onToggleStart} />)
  return { user, onToggleStart, ...view }
}

describe('Taskbar calendar', () => {
  it('renders the clock as a labelled dialog trigger while keeping the visible time', () => {
    renderTaskbar()
    const clock = clockButton()
    const time = formatTime(clockState.now)

    expect(clock).toHaveAttribute('aria-haspopup', 'dialog')
    expect(clock).toHaveAttribute('aria-expanded', 'false')
    expect(clock).toHaveAttribute('aria-controls', 'calendar-flyout')
    expect(clock).toHaveAttribute(
      'aria-label',
      expect.stringContaining('Monday, 14 December 2026'),
    )
    expect(clock).toHaveAttribute('aria-label', expect.stringContaining(time))
    expect(clock).toHaveTextContent(time)
    expect(document.querySelector('.taskbar__tray .icon98')).not.toBeNull()
  })

  it('keeps the clock text and label in sync when the time advances', () => {
    const { rerender } = renderTaskbar()
    clockState.now = new Date(2026, 11, 14, 22, 31)
    rerender(<Taskbar startOpen={false} onToggleStart={vi.fn()} />)

    const clock = clockButton()
    const time = formatTime(clockState.now)
    expect(clock).toHaveTextContent(time)
    expect(clock).toHaveAttribute('aria-label', expect.stringContaining(time))
  })

  it('opens the dialog focused on Today with an accessible month grid', async () => {
    const { user } = renderTaskbar()
    const clock = clockButton()
    await user.click(clock)

    expect(clock).toHaveAttribute('aria-expanded', 'true')
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })
    expect(dialog).toBeVisible()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'December 2026' }),
    ).toBeInTheDocument()
    const today = within(dialog).getByRole('button', { name: 'Today' })
    expect(today).toHaveFocus()
    expect(
      within(dialog).getByRole('button', { name: 'Previous month' }),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Next month' }),
    ).toBeInTheDocument()

    const headers = within(dialog).getAllByRole('columnheader')
    expect(headers.map((header) => header.getAttribute('aria-label'))).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])

    const grid = within(dialog).getByRole('grid', { name: 'December 2026 calendar' })
    const cells = within(grid).getAllByRole('gridcell')
    expect(cells).toHaveLength(35)
    const todayCell = within(grid).getByRole('gridcell', {
      name: 'Monday, 14 December 2026',
    })
    expect(todayCell).toHaveAttribute('aria-current', 'date')
    expect(
      within(grid).getByRole('gridcell', { name: 'Tuesday, 1 December 2026' }),
    ).not.toHaveAttribute('aria-current')
    expect(
      within(grid).getByRole('gridcell', { name: 'Monday, 30 November 2026' }),
    ).toHaveClass('calendar-flyout__day--outside')

    expect(dialog).toHaveTextContent('Monday, 14 December 2026')
    expect(dialog).toHaveTextContent(formatTime(clockState.now))
  })

  it('navigates months with Previous/Next and returns with Today', async () => {
    const { user } = renderTaskbar()
    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })

    await within(dialog).getByRole('button', { name: 'Next month' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'January 2027' }),
    ).toBeInTheDocument()
    expect(dialog.querySelectorAll('[aria-current="date"]')).toHaveLength(0)

    await within(dialog).getByRole('button', { name: 'Today' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'December 2026' }),
    ).toBeInTheDocument()
    expect(dialog.querySelectorAll('[aria-current="date"]')).toHaveLength(1)

    await within(dialog).getByRole('button', { name: 'Previous month' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'November 2026' }),
    ).toBeInTheDocument()

    await within(dialog).getByRole('button', { name: 'Today' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'December 2026' }),
    ).toBeInTheDocument()
  })

  it('closes on Escape and returns focus to the clock button', async () => {
    const { user } = renderTaskbar()
    const clock = clockButton()
    await user.click(clock)
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })
    const next = within(dialog).getByRole('button', { name: 'Next month' })
    await user.click(next)
    expect(next).toHaveFocus()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument()
    expect(clock).toHaveAttribute('aria-expanded', 'false')
    expect(clock).toHaveFocus()
  })

  it('toggles on the clock button and closes on outside pointerdown', async () => {
    const { user } = renderTaskbar()
    const clock = clockButton()

    await user.click(clock)
    expect(screen.getByRole('dialog', { name: 'Calendar' })).toBeInTheDocument()
    await user.click(clock)
    expect(screen.queryByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument()
    expect(clock).toHaveFocus()

    await user.click(clock)
    expect(screen.getByRole('dialog', { name: 'Calendar' })).toBeInTheDocument()
    await user.pointer({ keys: '[MouseLeft]', target: document.body })
    expect(screen.queryByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument()
    await vi.waitFor(() => expect(clock).toHaveFocus())
  })
})
