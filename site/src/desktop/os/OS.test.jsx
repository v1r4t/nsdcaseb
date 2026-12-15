import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

const member = {
  id: 'user-1',
  email: 'member@bl.students.amrita.edu',
  name: 'Test Member',
  mobile: '9999999999',
  reg_number: null,
  role: 'member',
  is_executive: false,
  email_verified: true,
  created_at: '2026-01-01T00:00:00Z',
}

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (body === null ? '' : JSON.stringify(body)),
})

afterEach(() => {
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
  window.localStorage.clear()
})

describe('OS power', () => {
  it('shuts down and restarts', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <App boot={false} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(screen.getByRole('menuitem', { name: 'Shut Down...' }))
    await user.click(screen.getByRole('button', { name: /^shut down$/i }))

    expect(screen.getByText(/safe to turn off/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /restart/i }))
    expect(screen.getByText(/Starting NSDC/i)).toBeInTheDocument()
  })

  it('returns to the logon screen after logging off', async () => {
    const user = userEvent.setup()
    window.sessionStorage.setItem('nsdc.logonSeen', '1')

    const fetchMock = vi.fn(async (path) => {
      if (path === '/api/auth/me') return jsonResponse({ user: member })
      if (path === '/api/auth/logout') return jsonResponse(null, 204)
      return jsonResponse({ error: 'not_found' }, 404)
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/']}>
        <App boot={false} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Start' }))
    await user.click(await screen.findByRole('button', { name: 'Log off' }))

    expect(await screen.findByRole('heading', { name: 'Log on to NSDC' })).toBeInTheDocument()
    expect(window.sessionStorage.getItem('nsdc.logonSeen')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})

describe('Enter gate for remembered sessions', () => {
  function stubRememberedMember() {
    return vi.fn(async (path) => {
      if (path === '/api/auth/me') return jsonResponse({ user: member })
      if (path === '/api/auth/logout') return jsonResponse(null, 204)
      return jsonResponse({ error: 'not_found' }, 404)
    })
  }

  it('a remembered session on a fresh tab shows the enter screen before the desktop', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('nsdc.booted.v1', '1')
    vi.stubGlobal('fetch', stubRememberedMember())

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('region', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Test Member' })).toBeInTheDocument()
    expect(screen.getByText('member@bl.students.amrita.edu')).toBeInTheDocument()
    expect(screen.queryByRole('main', { name: 'NSDC desktop' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open environment' }))

    expect(await screen.findByRole('main', { name: 'NSDC desktop' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Welcome back' })).not.toBeInTheDocument()
    expect(window.sessionStorage.getItem('nsdc.entered')).toBe('1')
  })

  it('reloading inside the same tab skips the enter screen', async () => {
    window.localStorage.setItem('nsdc.booted.v1', '1')
    window.sessionStorage.setItem('nsdc.entered', '1')
    window.sessionStorage.setItem('nsdc.logonSeen', '1')
    vi.stubGlobal('fetch', stubRememberedMember())

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('main', { name: 'NSDC desktop' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Welcome back' })).not.toBeInTheDocument()
  })

  it('logging off from the enter screen clears the session and shows logon', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('nsdc.booted.v1', '1')
    const fetchMock = stubRememberedMember()
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: 'Not you? Log off' }))

    expect(await screen.findByRole('heading', { name: 'Log on to NSDC' })).toBeInTheDocument()
    expect(window.sessionStorage.getItem('nsdc.entered')).toBeNull()
    expect(window.sessionStorage.getItem('nsdc.logonSeen')).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('a guest entering through the logon is not shown the enter screen', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem('nsdc.booted.v1', '1')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path) => {
        if (path === '/api/auth/me') return jsonResponse({ error: 'unauthenticated' }, 401)
        return jsonResponse({ error: 'not_found' }, 404)
      }),
    )

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Log on to NSDC' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue as guest' }))

    expect(await screen.findByRole('main', { name: 'NSDC desktop' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Welcome back' })).not.toBeInTheDocument()
    expect(window.sessionStorage.getItem('nsdc.entered')).toBe('1')
  })
})
