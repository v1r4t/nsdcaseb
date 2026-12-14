import { StrictMode } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatEventTimeRange, listEvents } from '../../lib/events'
import Taskbar from './Taskbar'
import { formatTime } from './calendar'

vi.mock('../../lib/events', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, listEvents: vi.fn() }
})

const { clockState } = vi.hoisted(() => ({
  // Fixed UTC instant: 22:30 IST on Monday, 14 December 2026.
  clockState: { now: new Date('2026-12-14T17:00:00.000Z') },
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

const SAMPLE_EVENTS = [
  {
    id: 'founders-meet',
    title: 'Founders Meet',
    starts_at: '2026-12-14T04:30:00.000Z',
    ends_at: '2026-12-14T05:30:00.000Z',
  },
  {
    id: 'study-circle',
    title: 'Study Circle',
    starts_at: '2026-12-14T06:00:00.000Z',
    ends_at: '2026-12-14T07:00:00.000Z',
  },
  {
    id: 'design-jam',
    title: 'Design Jam',
    starts_at: '2026-12-16T12:00:00.000Z',
    ends_at: '2026-12-16T13:30:00.000Z',
  },
]

beforeEach(() => {
  clockState.now = new Date('2026-12-14T17:00:00.000Z')
  listEvents.mockReset()
  listEvents.mockResolvedValue({ events: [] })
})

const withUtcTimezone = () => {
  const previous = process.env.TZ
  process.env.TZ = 'UTC'
  return () => {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
}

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
    clockState.now = new Date('2026-12-14T17:01:00.000Z')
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
    const todayButton = within(grid).getByRole('button', {
      name: 'Monday, 14 December 2026',
    })
    expect(todayButton).toHaveAttribute('aria-current', 'date')
    expect(todayButton).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(grid).getByRole('button', { name: 'Tuesday, 1 December 2026' }),
    ).not.toHaveAttribute('aria-current')
    expect(
      within(grid).getByRole('button', { name: 'Monday, 30 November 2026' }).closest('td'),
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

  it('fetches events lazily on open, shows loading, and caches them for the open flyout', async () => {
    let resolveEvents
    listEvents.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEvents = resolve
        }),
    )
    const { user } = renderTaskbar()
    expect(listEvents).not.toHaveBeenCalled()

    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })
    expect(listEvents).toHaveBeenCalledTimes(1)
    expect(within(dialog).getByText('Loading events…')).toBeInTheDocument()

    await within(dialog).getByRole('button', { name: 'Next month' }).click()
    await within(dialog).getByRole('button', { name: 'Today' }).click()
    expect(listEvents).toHaveBeenCalledTimes(1)

    resolveEvents({ events: [] })
    expect(await within(dialog).findByText('No events on this date.')).toBeInTheDocument()

    await user.click(clockButton())
    await user.click(clockButton())
    expect(listEvents).toHaveBeenCalledTimes(2)
  })

  it('marks event days, labels their counts, and shows day details for selected dates', async () => {
    listEvents.mockResolvedValue({ events: SAMPLE_EVENTS })
    const { user } = renderTaskbar()
    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })

    const todayButton = await within(dialog).findByRole('button', {
      name: 'Monday, 14 December 2026, 2 events',
    })
    expect(todayButton).toHaveAttribute('aria-pressed', 'true')
    expect(todayButton).toHaveAttribute('aria-current', 'date')
    expect(todayButton.querySelector('.calendar-flyout__marker')).not.toBeNull()

    const emptyButton = within(dialog).getByRole('button', { name: 'Tuesday, 15 December 2026' })
    expect(emptyButton).toHaveAttribute('aria-pressed', 'false')
    expect(emptyButton.querySelector('.calendar-flyout__marker')).toBeNull()

    const detail = within(dialog).getByRole('region', { name: 'Day details' })
    expect(
      within(detail).getByRole('heading', { level: 3, name: 'Monday, 14 December 2026' }),
    ).toBeInTheDocument()
    expect(within(detail).getByText('Founders Meet')).toBeInTheDocument()
    expect(within(detail).getByText('Study Circle')).toBeInTheDocument()
    expect(
      within(detail).getByText(
        formatEventTimeRange(SAMPLE_EVENTS[0].starts_at, SAMPLE_EVENTS[0].ends_at),
      ),
    ).toBeInTheDocument()

    await user.click(emptyButton)
    expect(emptyButton).toHaveAttribute('aria-pressed', 'true')
    expect(todayButton).toHaveAttribute('aria-pressed', 'false')
    expect(todayButton).toHaveAttribute('aria-current', 'date')
    expect(emptyButton).toHaveFocus()
    expect(
      within(detail).getByRole('heading', { level: 3, name: 'Tuesday, 15 December 2026' }),
    ).toBeInTheDocument()
    expect(within(detail).getByText('No events on this date.')).toBeInTheDocument()

    const jamButton = within(dialog).getByRole('button', {
      name: 'Wednesday, 16 December 2026, 1 event',
    })
    expect(jamButton.querySelector('.calendar-flyout__marker')).not.toBeNull()
    jamButton.focus()
    await user.keyboard(' ')
    expect(jamButton).toHaveAttribute('aria-pressed', 'true')
    expect(emptyButton).toHaveAttribute('aria-pressed', 'false')
    expect(jamButton).toHaveFocus()
    expect(
      within(detail).getByRole('heading', { level: 3, name: 'Wednesday, 16 December 2026' }),
    ).toBeInTheDocument()
    expect(within(detail).getByText('Design Jam')).toBeInTheDocument()
    expect(
      within(detail).getByText(
        formatEventTimeRange(SAMPLE_EVENTS[2].starts_at, SAMPLE_EVENTS[2].ends_at),
      ),
    ).toBeInTheDocument()
  })

  it('fetches events once when the flyout mounts under StrictMode', async () => {
    listEvents.mockResolvedValue({ events: [] })
    const user = userEvent.setup()
    render(
      <StrictMode>
        <Taskbar startOpen={false} onToggleStart={vi.fn()} />
      </StrictMode>,
    )
    expect(listEvents).not.toHaveBeenCalled()

    await user.click(clockButton())
    expect(listEvents).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('No events on this date.')).toBeInTheDocument()
    expect(listEvents).toHaveBeenCalledTimes(1)
  })

  it('ignores an in-flight events request that resolves after the flyout unmounts', async () => {
    let resolveEvents
    listEvents.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEvents = resolve
        }),
    )
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { user } = renderTaskbar()
      await user.click(clockButton())
      expect(listEvents).toHaveBeenCalledTimes(1)

      await user.click(clockButton())
      expect(screen.queryByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument()

      await act(async () => {
        resolveEvents({ events: SAMPLE_EVENTS })
        await Promise.resolve()
      })

      expect(screen.queryByRole('dialog', { name: 'Calendar' })).not.toBeInTheDocument()
      expect(errorSpy).not.toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('uses the IST date for today and the initial month when the browser-local date differs', async () => {
    const restoreTimezone = withUtcTimezone()
    try {
      // 2026-12-31 18:30 UTC is 2027-01-01 00:00 IST.
      clockState.now = new Date('2026-12-31T18:30:00.000Z')
      expect(clockState.now.getFullYear()).toBe(2026)
      expect(clockState.now.getMonth()).toBe(11)
      expect(clockState.now.getDate()).toBe(31)

      const { user } = renderTaskbar()
      await user.click(clockButton())
      const dialog = screen.getByRole('dialog', { name: 'Calendar' })
      await within(dialog).findByText('No events on this date.')

      expect(
        within(dialog).getByRole('heading', { level: 2, name: 'January 2027' }),
      ).toBeInTheDocument()
      const istToday = within(dialog).getByRole('button', {
        name: 'Friday, 1 January 2027',
      })
      expect(istToday).toHaveAttribute('aria-current', 'date')
      expect(istToday).toHaveAttribute('aria-pressed', 'true')
      const localToday = within(dialog).getByRole('button', {
        name: 'Thursday, 31 December 2026',
      })
      expect(localToday).not.toHaveAttribute('aria-current')
      expect(localToday).toHaveAttribute('aria-pressed', 'false')

      await user.click(within(dialog).getByRole('button', { name: 'Previous month' }))
      expect(
        within(dialog).getByRole('heading', { level: 2, name: 'December 2026' }),
      ).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Today' }))
      expect(
        within(dialog).getByRole('heading', { level: 2, name: 'January 2027' }),
      ).toBeInTheDocument()
      expect(
        within(dialog).getByRole('button', { name: 'Friday, 1 January 2027' }),
      ).toHaveAttribute('aria-pressed', 'true')
    } finally {
      restoreTimezone()
    }
  })

  it('caps the day detail at three events and shows a +N more line', async () => {
    const busyDay = [
      'Alpha', 'Bravo', 'Charlie', 'Delta',
    ].map((title, index) => ({
      id: `busy-${index}`,
      title,
      starts_at: `2026-12-18T${String(4 + index).padStart(2, '0')}:00:00.000Z`,
      ends_at: `2026-12-18T${String(4 + index).padStart(2, '0')}:30:00.000Z`,
    }))
    listEvents.mockResolvedValue({ events: busyDay })
    const { user } = renderTaskbar()
    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })

    const busyButton = await within(dialog).findByRole('button', {
      name: 'Friday, 18 December 2026, 4 events',
    })
    await user.click(busyButton)
    const detail = within(dialog).getByRole('region', { name: 'Day details' })
    expect(within(detail).getByText('Alpha')).toBeInTheDocument()
    expect(within(detail).getByText('Bravo')).toBeInTheDocument()
    expect(within(detail).getByText('Charlie')).toBeInTheDocument()
    expect(within(detail).queryByText('Delta')).not.toBeInTheDocument()
    expect(within(detail).getByText('+1 more')).toBeInTheDocument()
  })

  it('selects adjacent-month days in place and clears selection on month navigation', async () => {
    const { user } = renderTaskbar()
    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })
    await within(dialog).findByText('No events on this date.')

    const outsideButton = within(dialog).getByRole('button', {
      name: 'Monday, 30 November 2026',
    })
    await user.click(outsideButton)
    expect(outsideButton).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'December 2026' }),
    ).toBeInTheDocument()
    const detail = within(dialog).getByRole('region', { name: 'Day details' })
    expect(
      within(detail).getByRole('heading', { level: 3, name: 'Monday, 30 November 2026' }),
    ).toBeInTheDocument()

    await within(dialog).getByRole('button', { name: 'Next month' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'January 2027' }),
    ).toBeInTheDocument()
    expect(dialog.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0)
    expect(within(detail).getByText('Select a date to see events.')).toBeInTheDocument()

    await within(dialog).getByRole('button', { name: 'Today' }).click()
    const todayButton = within(dialog).getByRole('button', { name: 'Monday, 14 December 2026' })
    expect(todayButton).toHaveAttribute('aria-pressed', 'true')
    expect(todayButton).toHaveAttribute('aria-current', 'date')
    expect(within(detail).getByText('No events on this date.')).toBeInTheDocument()
  })

  it('shows a failure message when events fail to load while the grid keeps working', async () => {
    listEvents.mockRejectedValueOnce(new Error('network_error'))
    const { user } = renderTaskbar()
    await user.click(clockButton())
    const dialog = screen.getByRole('dialog', { name: 'Calendar' })
    const detail = within(dialog).getByRole('region', { name: 'Day details' })

    expect(await within(detail).findByText("Couldn't load events")).toBeInTheDocument()

    const grid = within(dialog).getByRole('grid', { name: 'December 2026 calendar' })
    const dayButton = within(grid).getByRole('button', {
      name: 'Wednesday, 16 December 2026',
    })
    await user.click(dayButton)
    expect(dayButton).toHaveAttribute('aria-pressed', 'true')
    expect(dayButton.querySelector('.calendar-flyout__marker')).toBeNull()
    expect(
      within(detail).getByRole('heading', { level: 3, name: 'Wednesday, 16 December 2026' }),
    ).toBeInTheDocument()
    expect(within(detail).getByText("Couldn't load events")).toBeInTheDocument()

    await within(dialog).getByRole('button', { name: 'Next month' }).click()
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'January 2027' }),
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
