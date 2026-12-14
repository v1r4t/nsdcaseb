import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StartMenu from './StartMenu'

const { logout, member } = vi.hoisted(() => ({
  logout: vi.fn(() => Promise.resolve()),
  member: { id: 'user-1', name: 'Test Member', role: 'member' },
}))

vi.mock('../../lib/auth', () => ({
  useAuth: () => ({ user: member, logout }),
}))

const renderMenu = () => {
  const onClose = vi.fn()
  const onLaunch = vi.fn()
  const onLogoff = vi.fn()
  const user = userEvent.setup()
  render(
    <>
      <button type="button" data-start-button>
        Start
      </button>
      <StartMenu
        onClose={onClose}
        onLaunch={onLaunch}
        onShutdown={vi.fn()}
        onLogoff={onLogoff}
        onMessage={vi.fn()}
      />
    </>,
  )
  return { onClose, onLaunch, onLogoff, user }
}

const searchBox = () => screen.getByRole('searchbox', { name: 'Search programs' })
const startMenu = () => screen.getByRole('menu', { name: 'Start menu' })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('StartMenu search', () => {
  it('autofocuses the input and filters programs by subsequence', async () => {
    const { user } = renderMenu()
    const search = searchBox()
    expect(search).toHaveFocus()
    expect(startMenu()).not.toContainElement(search)

    await user.type(search, 'PRJ')

    expect(screen.getByRole('status')).toHaveTextContent(/1 program/)
    const results = screen.getByRole('group', { name: 'Search results' })
    expect(within(results).getByRole('menuitem', { name: 'Projects' })).toBeInTheDocument()
    expect(within(results).queryByRole('menuitem', { name: 'Events' })).not.toBeInTheDocument()
    // Search mode shows only matching programs.
    expect(screen.queryByRole('menuitem', { name: 'Programs' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log off' })).not.toBeInTheDocument()
  })

  it('launches the active result with Enter and restores focus', async () => {
    const { onClose, onLaunch, user } = renderMenu()
    await user.type(searchBox(), 'ev')

    const results = screen.getByRole('group', { name: 'Search results' })
    const [first] = within(results).getAllByRole('menuitem')
    expect(first).toHaveTextContent('Events')

    await user.keyboard('{Enter}')

    expect(onLaunch).toHaveBeenCalledWith('events')
    expect(onClose).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  })

  it('moves the active result with arrows and announces it', async () => {
    const { onLaunch, user } = renderMenu()
    const search = searchBox()
    await user.type(search, 'ev')

    const results = screen.getByRole('group', { name: 'Search results' })
    const [, second] = within(results).getAllByRole('menuitem')
    const status = screen.getByRole('status')
    expect(second).toHaveTextContent('Achievements')
    expect(status).toHaveTextContent(/2 programs found/)
    expect(status).toHaveTextContent(/Events selected/)
    expect(search).not.toHaveAttribute('aria-activedescendant')
    expect(search).not.toHaveAttribute('aria-autocomplete')

    await user.keyboard('{ArrowDown}')
    expect(status).toHaveTextContent(/Achievements selected/)

    await user.keyboard('{ArrowDown}')
    expect(status).toHaveTextContent(/Events selected/)

    await user.keyboard('{ArrowUp}')
    expect(status).toHaveTextContent(/Achievements selected/)

    await user.keyboard('{Enter}')
    expect(onLaunch).toHaveBeenCalledWith('achievements')
  })

  it('shows the empty row and restores the full menu when the query is cleared', async () => {
    const { user } = renderMenu()
    const search = searchBox()
    await user.type(search, 'zzzz')

    expect(screen.getByText('No programs match')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('No matching programs')
    const results = screen.getByRole('group', { name: 'Search results' })
    expect(within(results).getByRole('menuitem', { name: 'No programs match' })).toBeDisabled()

    await user.clear(search)

    expect(screen.queryByText('No programs match')).not.toBeInTheDocument()
    for (const label of ['Programs', 'Documents', 'Favorites', 'Help', 'Shut Down...']) {
      expect(screen.getByRole('menuitem', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Log off' })).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: 'Programs' }))
    const programs = screen.getByRole('menu', { name: 'Programs' })
    for (const label of [
      'About.txt',
      'Events',
      'Achievements',
      'Team',
      'Projects',
      'Archive',
      'Join NSDC',
      'Log in',
    ]) {
      expect(within(programs).getByRole('menuitem', { name: label })).toBeInTheDocument()
    }
  })

  it('closes on Escape and returns focus to the Start button', async () => {
    const { onClose, user } = renderMenu()
    await user.type(searchBox(), 'ev')
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  })

  it('logs off and returns focus to the Start button', async () => {
    const { onClose, onLogoff, user } = renderMenu()
    await user.click(screen.getByRole('button', { name: 'Log off' }))

    await vi.waitFor(() => expect(onLogoff).toHaveBeenCalled())
    expect(logout).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  })

  it('closes on outside pointerdown but not on the Start button', async () => {
    const { onClose, user } = renderMenu()
    const start = screen.getByRole('button', { name: 'Start' })

    await user.pointer({ keys: '[MouseLeft]', target: start })
    expect(onClose).not.toHaveBeenCalled()

    await user.pointer({ keys: '[MouseLeft]', target: document.body })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
