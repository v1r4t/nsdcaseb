import { describe, expect, it } from 'vitest'
import { decideRouteSync } from './routeHistory'

const resolveRoute = (pathname) => {
  if (pathname === '/about') return { appKey: 'about', params: undefined }
  if (pathname === '/registrations') return { appKey: 'events', params: undefined }
  if (pathname === '/registrations/evt-1') {
    return { appKey: 'eventDetail', params: { id: 'evt-1' } }
  }
  if (pathname === '/registrations/evt-2') {
    return { appKey: 'eventDetail', params: { id: 'evt-2' } }
  }
  if (pathname === '/archive') return { appKey: 'archive', params: undefined }
  return null
}

const decide = (overrides = {}) =>
  decideRouteSync({
    pathname: '/',
    navigationType: 'PUSH',
    previousPathname: '/',
    windows: [],
    resolveRoute,
    ...overrides,
  })

describe('decideRouteSync', () => {
  it('opens the app for a route with deep-link params', () => {
    expect(decide({ pathname: '/registrations/evt-1', previousPathname: '/' })).toEqual({
      action: 'open',
      appKey: 'eventDetail',
      params: { id: 'evt-1' },
      ids: [],
    })
  })

  it('focuses an existing window and flags changed item params', () => {
    const win = { id: 'w1', appKey: 'eventDetail', params: { id: 'evt-1' } }

    expect(
      decide({
        pathname: '/registrations/evt-2',
        navigationType: 'POP',
        previousPathname: '/about',
        windows: [win],
      }),
    ).toMatchObject({
      action: 'focus',
      id: 'w1',
      appKey: 'eventDetail',
      params: { id: 'evt-2' },
      updateParams: true,
    })

    expect(
      decide({
        pathname: '/registrations/evt-1',
        windows: [win],
      }),
    ).toMatchObject({ action: 'focus', updateParams: false })
  })

  it('closes the window for the route left when POP returns to the desktop', () => {
    const windows = [
      { id: 'about-1', appKey: 'about' },
      { id: 'event-1', appKey: 'eventDetail' },
    ]
    expect(
      decide({
        pathname: '/',
        navigationType: 'POP',
        previousPathname: '/registrations/evt-1',
        windows,
      }),
    ).toEqual({ action: 'close', ids: ['event-1'] })
  })

  it('keeps windows when / is reached by push, replace, or initially', () => {
    const windows = [{ id: 'about-1', appKey: 'about' }]
    expect(
      decide({
        pathname: '/',
        navigationType: 'PUSH',
        previousPathname: '/about',
        windows,
      }),
    ).toEqual({ action: 'none', ids: [] })
    expect(
      decide({
        pathname: '/',
        navigationType: 'REPLACE',
        previousPathname: '/about',
        windows,
      }),
    ).toEqual({ action: 'none', ids: [] })
    expect(
      decide({
        pathname: '/',
        navigationType: 'POP',
        previousPathname: '/',
        windows,
      }),
    ).toEqual({ action: 'none', ids: [] })
  })

  it('redirects the legacy media alias', () => {
    expect(decide({ pathname: '/media' })).toEqual({
      action: 'redirect',
      to: '/archive',
      ids: [],
    })
  })

  it('reopens a route window that is no longer open when going back/forward', () => {
    expect(
      decide({
        pathname: '/archive',
        navigationType: 'POP',
        previousPathname: '/',
        windows: [{ id: 'about-1', appKey: 'about' }],
      }),
    ).toMatchObject({ action: 'open', appKey: 'archive' })
  })
})
