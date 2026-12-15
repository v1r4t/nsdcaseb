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

describe('StartMenu keyboard navigation', () => {
  it('launches the Find window from the Find… entry and signals focus', async () => {
    const { onClose, onLaunch, user } = renderMenu()
    const order = []
    onLaunch.mockImplementation(() => order.push('launch'))
    const onFocusSignal = () => order.push('focus')
    window.addEventListener('nsdc:find-focus', onFocusSignal)

    try {
      await user.click(screen.getByRole('menuitem', { name: 'Find…' }))
    } finally {
      window.removeEventListener('nsdc:find-focus', onFocusSignal)
    }

    expect(onLaunch).toHaveBeenCalledWith('find')
    expect(order).toEqual(['launch', 'focus'])
    expect(onClose).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  })

  it('moves focus from the search input through enabled items with arrows, Home and End', async () => {
    const { user } = renderMenu()
    const search = searchBox()
    expect(search).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    const logoff = screen.getByRole('button', { name: 'Log off' })
    expect(logoff).toHaveFocus()
    expect(logoff).toHaveAttribute('tabindex', '0')
    expect(screen.getByRole('menuitem', { name: 'Programs' })).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{ArrowDown}')
    const programs = screen.getByRole('menuitem', { name: 'Programs' })
    expect(programs).toHaveFocus()
    expect(programs).toHaveAttribute('tabindex', '0')
    expect(logoff).toHaveAttribute('tabindex', '-1')

    for (const label of ['Documents', 'Favorites', 'Find…', 'Help', 'Shut Down...']) {
      await user.keyboard('{ArrowDown}')
      const item = screen.getByRole('menuitem', { name: label })
      expect(item).toHaveFocus()
      expect(item).toHaveAttribute('tabindex', '0')
    }

    await user.keyboard('{ArrowDown}')
    expect(logoff).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Shut Down...' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(logoff).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('menuitem', { name: 'Shut Down...' })).toHaveFocus()
  })

  it('activates the focused item with Enter and Space natively', async () => {
    const { onClose, onLaunch, user } = renderMenu()

    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Shut Down...' })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Help' })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Find…' })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Favorites' })).toHaveFocus()

    // Space toggles a submenu through the native button click.
    await user.keyboard(' ')
    expect(screen.getByRole('menu', { name: 'Favorites' })).toBeInTheDocument()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Find…' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onLaunch).toHaveBeenCalledWith('find')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on Escape from a menu item and restores focus to Start', async () => {
    const { onClose, user } = renderMenu()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Log off' })).toHaveFocus()

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus()
  })

  it('enters, navigates and activates the Programs submenu with the keyboard', async () => {
    const { onClose, onLaunch, user } = renderMenu()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    const programs = screen.getByRole('menuitem', { name: 'Programs' })
    expect(programs).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    const submenu = screen.getByRole('menu', { name: 'Programs' })
    const about = within(submenu).getByRole('menuitem', { name: 'About.txt' })
    const eventsItem = within(submenu).getByRole('menuitem', { name: 'Events' })
    expect(about).toHaveFocus()
    expect(about).toHaveAttribute('data-start-item')
    expect(about).toHaveAttribute('tabindex', '0')
    expect(eventsItem).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{ArrowDown}')
    expect(eventsItem).toHaveFocus()
    expect(eventsItem).toHaveAttribute('tabindex', '0')
    expect(about).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{End}')
    expect(within(submenu).getByRole('menuitem', { name: 'Log in' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(about).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(within(submenu).getByRole('menuitem', { name: 'Log in' })).toHaveFocus()

    await user.keyboard('{ArrowLeft}')
    expect(screen.queryByRole('menu', { name: 'Programs' })).not.toBeInTheDocument()
    expect(programs).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    const reopened = screen.getByRole('menu', { name: 'Programs' })
    expect(within(reopened).getByRole('menuitem', { name: 'About.txt' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    const reopenedEvents = within(reopened).getByRole('menuitem', { name: 'Events' })
    expect(reopenedEvents).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onLaunch).toHaveBeenCalledWith('events')
    expect(onClose).toHaveBeenCalled()
  })

  it('navigates Favorites with the keyboard and closes the submenu when focus leaves the row', async () => {
    const { user } = renderMenu()
    for (let index = 0; index < 4; index += 1) await user.keyboard('{ArrowUp}')
    const favorites = screen.getByRole('menuitem', { name: 'Favorites' })
    expect(favorites).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    const submenu = screen.getByRole('menu', { name: 'Favorites' })
    const items = within(submenu).getAllByRole('menuitem')
    expect(items.length).toBeGreaterThan(1)
    expect(items[0]).toHaveFocus()
    expect(items[0]).toHaveAttribute('tabindex', '0')
    expect(items[1]).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    expect(items[1]).toHaveAttribute('tabindex', '0')
    expect(items[0]).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{ArrowUp}')
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.queryByRole('menu', { name: 'Favorites' })).not.toBeInTheDocument()
    expect(favorites).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(
      within(screen.getByRole('menu', { name: 'Favorites' })).getAllByRole('menuitem')[0],
    ).toHaveFocus()
    await user.click(searchBox())
    expect(screen.queryByRole('menu', { name: 'Favorites' })).not.toBeInTheDocument()
  })
})
