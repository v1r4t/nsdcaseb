import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import MessageBox from './MessageBox'

const nativeMatchMedia = window.matchMedia

const renderDesktop = (initialEntries = ['/']) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <App boot={false} />
    </MemoryRouter>,
  )

function HistoryProbe() {
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>
        History back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        History forward
      </button>
      <span data-testid="path">{location.pathname}</span>
    </div>
  )
}

function renderWithHistory(initialEntries, initialIndex = initialEntries.length - 1) {
  return render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
      <App boot={false} />
      <HistoryProbe />
    </MemoryRouter>,
  )
}

async function dirtyRecruitAndPopBack(user) {
  renderWithHistory(['/', '/recruit'], 1)
  await user.type(await screen.findByLabelText('Full name'), 'Ada Lovelace')
  await user.click(screen.getByRole('button', { name: 'History back' }))

  expect(await screen.findByText('Discard your draft?')).toBeInTheDocument()
  // The blocked POP must restore the guarded window's URL before the choice.
  expect(screen.getByTestId('path')).toHaveTextContent('/recruit')
}

function MessageBoxHarness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open alert
      </button>
      {open && (
        <MessageBox
          title="Alert"
          text="Something happened"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function MessageBoxFallbackHarness() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <section
        className="window window--active"
        tabIndex={-1}
        data-testid="active-window"
        aria-label="Active window"
      >
        <h2>Active window</h2>
      </section>
      {open && (
        <MessageBox
          title="Alert"
          text="Something happened"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (body === null ? '' : JSON.stringify(body)),
})

function stubCompactViewport() {
  window.matchMedia = (query) => ({
    matches: query.includes('max-width: 720px'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  if (nativeMatchMedia) window.matchMedia = nativeMatchMedia
  else delete window.matchMedia
  vi.unstubAllGlobals()
})

describe('Desktop', () => {
  it('opens the welcome note, closes it, and reopens it from the desktop', async () => {
    const user = userEvent.setup()
    renderDesktop()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close welcome\.txt/i }))
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Welcome' }),
    ).not.toBeInTheDocument()

    await user.dblClick(screen.getByRole('button', { name: 'Read Me.txt' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome' }),
    ).toBeInTheDocument()
  })

  it('opens a program from the start menu', async () => {
    const user = userEvent.setup()
    renderDesktop()

    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(screen.getByRole('menuitem', { name: 'Programs' }))

    const programs = screen.getByRole('menu', { name: 'Programs' })
    await user.click(within(programs).getByRole('menuitem', { name: 'Projects' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Projects' }),
    ).toBeInTheDocument()
  })

  it('keeps the live region empty for the cold-desktop auto-opens', async () => {
    renderDesktop()

    await screen.findByRole('heading', { level: 1, name: 'Welcome' })
    await screen.findByRole('dialog', { name: 'You got mail' })
    expect(screen.getByRole('status', { name: 'Window status' }).textContent).toBe('')
  })

  it('announces open, minimize, restore, and close in the live region', async () => {
    const user = userEvent.setup()
    renderDesktop()

    await screen.findByRole('heading', { level: 1, name: 'Welcome' })
    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(screen.getByRole('menuitem', { name: 'Programs' }))
    const programs = screen.getByRole('menu', { name: 'Programs' })
    await user.click(within(programs).getByRole('menuitem', { name: 'About.txt' }))

    await screen.findByRole('heading', { level: 1, name: 'About' })
    const status = screen.getByRole('status', { name: 'Window status' })
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('About.txt - Notepad opened')

    await user.click(
      screen.getByRole('button', { name: 'Minimize About.txt - Notepad' }),
    )
    expect(status).toHaveTextContent('About.txt - Notepad minimized')

    await user.click(screen.getByRole('button', { name: 'About.txt - Notepad' }))
    expect(status).toHaveTextContent('About.txt - Notepad restored')

    await user.click(screen.getByRole('button', { name: 'Close About.txt - Notepad' }))
    expect(status).toHaveTextContent('About.txt - Notepad closed')
  })

  it('traps focus in a MessageBox, closes on Escape, and restores the opener', async () => {
    const user = userEvent.setup()
    render(<MessageBoxHarness />)

    const opener = screen.getByRole('button', { name: 'Open alert' })
    await user.click(opener)

    const dialog = screen.getByRole('alertdialog')
    const ok = within(dialog).getByRole('button', { name: 'OK' })
    const close = within(dialog).getByRole('button', { name: 'Close Alert' })
    expect(ok).toHaveFocus()

    await user.tab()
    expect(close).toHaveFocus()

    await user.tab()
    expect(dialog).toContainElement(document.activeElement)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('falls back to the active window when the opener was the document body', async () => {
    const user = userEvent.setup()
    render(<MessageBoxFallbackHarness />)

    expect(document.activeElement).not.toBe(document.body)
    await user.click(screen.getByRole('button', { name: 'OK' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('active-window')).toHaveFocus()
  })

  it('opens the matching app and item for an event deep link', async () => {
    const fetchMock = vi.fn(async (path) => {
      if (path === '/api/auth/me') return jsonResponse({ error: 'unauthenticated' }, 401)
      if (path === '/api/events/evt-9') {
        return jsonResponse({
          event: {
            id: 'evt-9',
            title: 'Deep Linked Workshop',
            description: 'Opened straight from the URL.',
            starts_at: '2027-03-20T09:00:00Z',
            ends_at: '2027-03-20T17:00:00Z',
            reg_opens_at: '2027-02-01T00:00:00Z',
            reg_closes_at: '2027-03-19T00:00:00Z',
            capacity: 10,
            spots_left: 5,
            registration_open: true,
            venue: 'Bengaluru',
            poster_url: null,
            poster_variants: null,
            mine: null,
            questions: [],
          },
        })
      }
      if (path === '/api/events/evt-9/my-registration') {
        return jsonResponse({ registration: null })
      }
      if (path === '/api/projects') return jsonResponse({ projects: [] })
      return jsonResponse({ error: 'not_found' }, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    renderDesktop(['/registrations/evt-9'])

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Deep Linked Workshop' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Event' })).toBeInTheDocument()
  })

  it('closes a routed window on Back and reopens it on Forward', async () => {
    const user = userEvent.setup()
    renderWithHistory(['/', '/about'], 1)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'About' }),
    ).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/about')

    await user.click(screen.getByRole('button', { name: 'History back' }))

    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/'))
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'About.txt - Notepad' }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('main', { name: 'NSDC desktop' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'History forward' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'About' }),
    ).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/about')
  })

  it('navigates after closing a routed window and Back reopens it', async () => {
    const user = userEvent.setup()
    renderWithHistory(['/'])

    await user.dblClick(await screen.findByRole('button', { name: 'Projects' }))
    const projects = await screen.findByRole('region', { name: 'Projects' })
    expect(screen.getByTestId('path')).toHaveTextContent('/projects')

    await user.click(within(projects).getByRole('button', { name: 'Close Projects' }))

    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/'))
    expect(screen.queryByRole('region', { name: 'Projects' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'History back' }))

    expect(await screen.findByRole('region', { name: 'Projects' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/projects')
  })

  it('restores the route when a Back close is vetoed by a guarded window', async () => {
    const user = userEvent.setup()
    await dirtyRecruitAndPopBack(user)

    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent('/recruit')
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace')
  })

  it('closes a vetoed Back close from the restored route after Discard', async () => {
    const user = userEvent.setup()
    await dirtyRecruitAndPopBack(user)

    await user.click(screen.getByRole('button', { name: 'Discard' }))

    await waitFor(() =>
      expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument(),
    )
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/'))
    expect(screen.getByRole('main', { name: 'NSDC desktop' })).toBeInTheDocument()
  })

  it('restores a minimized window when Back returns to its route', async () => {
    const user = userEvent.setup()
    renderWithHistory(['/', '/about'], 1)

    await screen.findByRole('heading', { level: 1, name: 'About' })
    await user.click(
      screen.getByRole('button', { name: 'Minimize About.txt - Notepad' }),
    )
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/'))
    expect(
      screen.queryByRole('region', { name: 'About.txt - Notepad' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'History back' }))

    await waitFor(() =>
      expect(screen.getByTestId('path')).toHaveTextContent('/about'),
    )
    expect(
      await screen.findByRole('region', { name: 'About.txt - Notepad' }),
    ).toBeInTheDocument()
  })

  it('redirects the legacy /media URL to /archive', async () => {
    renderWithHistory(['/media'])

    await waitFor(() =>
      expect(screen.getByTestId('path')).toHaveTextContent('/archive'),
    )
    expect(await screen.findByRole('region', { name: 'Archive' })).toBeInTheDocument()
  })

  it('asks before a compact swipe closes a dirty recruit window', async () => {
    stubCompactViewport()
    const user = userEvent.setup()
    renderWithHistory(['/recruit'])

    await screen.findByLabelText('Full name')
    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace')

    const titlebar = screen
      .getByRole('heading', { level: 2, name: 'Join NSDC' })
      .closest('.window__titlebar')
    const swipeDown = (pointerId) => {
      fireEvent.pointerDown(titlebar, {
        pointerType: 'touch',
        pointerId,
        button: 0,
        clientX: 200,
        clientY: 40,
      })
      fireEvent.pointerMove(titlebar, {
        pointerType: 'touch',
        pointerId,
        clientX: 200,
        clientY: 130,
      })
      fireEvent.pointerUp(titlebar, {
        pointerType: 'touch',
        pointerId,
        clientX: 200,
        clientY: 130,
      })
    }

    swipeDown(41)
    expect(await screen.findByText('Discard your draft?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Full name')).toHaveValue('Ada Lovelace')
    expect(screen.getByTestId('path')).toHaveTextContent('/recruit')

    swipeDown(42)
    expect(await screen.findByText('Discard your draft?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Discard' }))

    await waitFor(() =>
      expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument(),
    )
    expect(screen.queryByText('Discard your draft?')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/'))
  })
})
