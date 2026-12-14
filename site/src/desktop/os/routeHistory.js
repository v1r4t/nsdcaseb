const sameParams = (a, b) => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  return (
    aKeys.length === bKeys.length && aKeys.every((key) => Object.is(a[key], b[key]))
  )
}

/**
 * Decide what a pathname change should do to the desktop windows.
 *
 * - Route paths open their app or focus the existing one (updating item params).
 * - `/media` is our only legacy alias.
 * - A POP navigation back to `/` closes the window for the route that was left,
 *   so browser Back returns to the desktop and Forward can reopen the window.
 *   Push/replace navigations to `/` (Home/Up, or a close's own route sync) keep
 *   the remaining windows intact.
 */
export function decideRouteSync({
  pathname,
  navigationType = 'PUSH',
  previousPathname = null,
  windows = [],
  resolveRoute,
} = {}) {
  if (pathname === '/media') {
    return { action: 'redirect', to: '/archive', ids: [] }
  }
  if (typeof resolveRoute !== 'function') return { action: 'none', ids: [] }

  const route = resolveRoute(pathname)
  if (route?.appKey) {
    const existing = windows.find((win) => win.appKey === route.appKey)
    if (existing) {
      return {
        action: 'focus',
        id: existing.id,
        appKey: route.appKey,
        params: route.params ?? null,
        updateParams: Boolean(route.params) && !sameParams(existing.params, route.params),
        ids: [],
      }
    }
    return {
      action: 'open',
      appKey: route.appKey,
      params: route.params ?? null,
      ids: [],
    }
  }

  if (
    pathname === '/' &&
    navigationType === 'POP' &&
    typeof previousPathname === 'string' &&
    previousPathname !== '/' &&
    previousPathname !== pathname
  ) {
    const previousRoute = resolveRoute(previousPathname)
    const ids = previousRoute?.appKey
      ? windows
          .filter((win) => win.appKey === previousRoute.appKey)
          .map((win) => win.id)
      : []
    if (ids.length > 0) return { action: 'close', ids }
  }

  return { action: 'none', ids: [] }
}
