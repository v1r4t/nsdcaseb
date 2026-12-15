import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { fuzzyMatch } from '../../lib/search'
import { SOCIALS } from '../data/club'
import { apps, startDocuments, startPrograms, startSettings } from './apps'
import { Icon } from './icons'

/** Lightweight signal consumed by an already-active FindApp window. */
const FIND_FOCUS_EVENT = 'nsdc:find-focus'

/** Best fuzzy score across an app's visible names and keywords. */
function scoreApp(query, app) {
  let best = null
  const fields = [app.menuLabel, app.heading, app.title, ...(app.keywords ?? [])]
  for (const field of fields) {
    if (typeof field !== 'string' || field.length === 0) continue
    const match = fuzzyMatch(query, field)
    if (match && (best === null || match.score > best)) best = match.score
  }
  return best
}

/** Matching start programs, best score first, stable within a score. */
function filterStartPrograms(query) {
  const needle = query.trim()

  return startPrograms
    .map((key, index) => ({ key, index, score: scoreApp(needle, apps[key]) }))
    .filter((entry) => entry.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.key)
}

/** Menu actions return focus to the taskbar button before the menu unmounts. */
function focusStartIfInside(root) {
  if (!root?.contains(document.activeElement)) return
  const startButton = document.querySelector('[data-start-button]')
  if (startButton instanceof HTMLElement) startButton.focus()
}

function SubItem({
  label,
  icon,
  onClick,
  disabled,
  active,
  tabIndex,
  onPointerEnter,
  itemKey,
  menuKey,
  onFocus,
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={tabIndex}
      data-start-item={itemKey}
      data-start-level={menuKey ? 'sub' : undefined}
      data-start-menu={menuKey}
      className={`start-menu__subitem${active ? ' start-menu__subitem--active' : ''}`}
      disabled={disabled}
      onClick={onClick}
      onFocus={onFocus}
      onPointerEnter={onPointerEnter}
    >
      {icon ? <Icon name={icon} size={16} /> : <span className="start-menu__bullet" />}
      <span>{label}</span>
    </button>
  )
}

function MenuRow({
  label,
  icon,
  submenu,
  open,
  onHover,
  onToggle,
  onClick,
  disabled,
  tabIndex,
  itemKey,
  onFocus,
  onLeave,
}) {
  return (
    <div
      className="start-menu__row"
      onPointerEnter={() => submenu && onHover()}
      onBlur={(event) => {
        if (!submenu) return
        const next = event.relatedTarget
        if (next instanceof Node && event.currentTarget.contains(next)) return
        onLeave?.()
      }}
    >
      <button
        type="button"
        role="menuitem"
        className="start-menu__item"
        disabled={disabled}
        tabIndex={tabIndex}
        data-start-item={itemKey}
        data-start-level="top"
        onFocus={onFocus}
        aria-haspopup={submenu ? 'menu' : undefined}
        aria-expanded={submenu ? open : undefined}
        onClick={() => {
          if (submenu) onToggle()
          else onClick?.()
        }}
      >
        <Icon name={icon} size={16} />
        <span>{label}</span>
        {submenu && (
          <span className="start-menu__arrow" aria-hidden="true">
            ▶
          </span>
        )}
      </button>
      {submenu && open && (
        <div className="start-menu__sub" role="menu" aria-label={label}>
          {submenu}
        </div>
      )}
    </div>
  )
}

export default function StartMenu({ onClose, onLaunch, onShutdown, onLogoff, onMessage }) {
  const [openSub, setOpenSub] = useState(null)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [activeItemKey, setActiveItemKey] = useState(null)
  const [activeSubItemKey, setActiveSubItemKey] = useState(null)
  const pendingSubFocusRef = useRef(null)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const searchRef = useRef(null)
  const { user, logout } = useAuth()

  const searchActive = query.trim().length > 0
  const results = useMemo(() => (searchActive ? filterStartPrograms(query) : []), [query, searchActive])
  const activeKey = results[activeIndex]
  const activeLabel = activeKey
    ? (apps[activeKey].menuLabel ?? apps[activeKey].heading)
    : null
  const statusText = !searchActive
    ? ''
    : results.length === 0
      ? 'No matching programs'
      : `${results.length} ${results.length === 1 ? 'program' : 'programs'} found. ${activeLabel} selected.`

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  useEffect(() => {
    const onPointerDown = (event) => {
      if (event.target instanceof Element && event.target.closest('[data-start-button]')) {
        return
      }
      if (!rootRef.current?.contains(event.target)) onClose?.()
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        focusStartIfInside(rootRef.current)
        onClose?.()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  const choose = (action) => {
    focusStartIfInside(rootRef.current)
    onClose?.()
    action?.()
  }

  const getMenuItems = (level = 'top', menuKey) => {
    if (!menuRef.current) return []
    return Array.from(menuRef.current.querySelectorAll('[data-start-item]')).filter((item) => {
      if (!(item instanceof HTMLElement)) return false
      if (item.dataset.startLevel !== level) return false
      if (menuKey !== undefined && item.dataset.startMenu !== menuKey) return false
      if (item instanceof HTMLButtonElement && item.disabled) return false
      return item.getAttribute('aria-disabled') !== 'true'
    })
  }

  const focusMenuItem = (index, level = 'top', menuKey) => {
    const items = getMenuItems(level, menuKey)
    if (items.length === 0) return
    const next = ((index % items.length) + items.length) % items.length
    items[next].focus()
  }

  const closeSubmenu = (key) => {
    setOpenSub((current) => (current === key ? null : current))
  }

  const onMenuKeyDown = (event) => {
    if (searchActive) return
    const target = event.target
    if (!(target instanceof HTMLElement) || !target.hasAttribute('data-start-item')) return

    if (target.dataset.startLevel === 'top') {
      const items = getMenuItems('top')
      const current = items.indexOf(target)
      if (current === -1) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        focusMenuItem(current + 1)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        focusMenuItem(current - 1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        focusMenuItem(0)
      } else if (event.key === 'End') {
        event.preventDefault()
        focusMenuItem(items.length - 1)
      } else if (event.key === 'ArrowRight') {
        if (target.getAttribute('aria-haspopup') !== 'menu') return
        const menuKey = target.dataset.startItem
        if (!menuKey) return
        event.preventDefault()
        if (openSub === menuKey) {
          const subItems = getMenuItems('sub', menuKey)
          if (subItems.length > 0) subItems[0].focus()
        } else {
          pendingSubFocusRef.current = menuKey
          setOpenSub(menuKey)
        }
      }
      return
    }

    if (target.dataset.startLevel === 'sub') {
      const menuKey = target.dataset.startMenu
      if (!menuKey) return
      const items = getMenuItems('sub', menuKey)
      const current = items.indexOf(target)
      if (current === -1) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        focusMenuItem(current + 1, 'sub', menuKey)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        focusMenuItem(current - 1, 'sub', menuKey)
      } else if (event.key === 'Home') {
        event.preventDefault()
        focusMenuItem(0, 'sub', menuKey)
      } else if (event.key === 'End') {
        event.preventDefault()
        focusMenuItem(items.length - 1, 'sub', menuKey)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setOpenSub(null)
        const parent = target.closest('.start-menu__row')?.querySelector('.start-menu__item')
        if (parent instanceof HTMLElement) parent.focus()
      }
    }
  }

  const onSearchKeyDown = (event) => {
    if (!searchActive) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const items = getMenuItems('top')
        if (items.length === 0) return
        const target = event.key === 'ArrowDown' ? items[0] : items[items.length - 1]
        target.focus()
      }
      return
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (results.length === 0) return
      setActiveIndex((index) => {
        const delta = event.key === 'ArrowDown' ? 1 : -1
        return (index + delta + results.length) % results.length
      })
    } else if (event.key === 'Enter') {
      if (!activeKey) return
      event.preventDefault()
      choose(() => onLaunch(activeKey))
    }
  }

  const programItems = startPrograms.map((key) => ({
    key: `program:${key}`,
    label: apps[key].menuLabel ?? apps[key].heading,
    icon: apps[key].icon,
    disabled: false,
    action: () => onLaunch(key),
  }))

  const documentItems = startDocuments.map((doc) => ({
    key: `document:${doc.id}`,
    label: doc.label,
    icon: doc.icon,
    disabled: false,
    action: () => onLaunch(doc.appKey),
  }))

  const settingItems = startSettings.map((setting) => ({
    key: `setting:${setting.id}`,
    label: setting.label,
    icon: setting.icon,
    disabled: Boolean(setting.disabled),
    action: () => {
      if (!setting.disabled) onLaunch(setting.appKey)
    },
  }))

  if (user?.role === 'ob') {
    settingItems.push({
      key: 'setting:control-panel',
      label: 'Control Panel',
      icon: 'control',
      disabled: false,
      action: () => onLaunch('admin'),
    })
  }

  const favoriteItems = SOCIALS.map((social) => ({
    key: `favorite:${social.id}`,
    label: social.label,
    icon: undefined,
    disabled: false,
    action: () => window.open(social.href, '_blank', 'noopener,noreferrer'),
  }))

  const submenus = {
    programs: programItems,
    documents: documentItems,
    settings: settingItems,
    favorites: favoriteItems,
  }
  const openSubEnabledKeys = (openSub ? submenus[openSub] ?? [] : [])
    .filter((item) => !item.disabled)
    .map((item) => item.key)
  const rovingSubKey =
    activeSubItemKey && openSubEnabledKeys.includes(activeSubItemKey)
      ? activeSubItemKey
      : openSubEnabledKeys[0]

  const renderSubItems = (menuKey) =>
    (submenus[menuKey] ?? []).map((item) => (
      <SubItem
        key={item.key}
        label={item.label}
        icon={item.icon}
        disabled={item.disabled}
        itemKey={item.key}
        menuKey={menuKey}
        tabIndex={!item.disabled && item.key === rovingSubKey ? 0 : -1}
        onFocus={() => setActiveSubItemKey(item.key)}
        onClick={() => choose(item.action)}
      />
    ))

  useEffect(() => {
    if (!openSub || pendingSubFocusRef.current !== openSub) return
    pendingSubFocusRef.current = null
    const items = getMenuItems('sub', openSub)
    items[0]?.focus()
  }, [openSub])

  const topItemKeys = [
    'logoff',
    'programs',
    'documents',
    ...(settingItems.length > 0 ? ['settings'] : []),
    'favorites',
    'find',
    'help',
    'shutdown',
  ]
  const rovingKey =
    activeItemKey && topItemKeys.includes(activeItemKey) ? activeItemKey : topItemKeys[0]
  const itemTabIndex = (key) => (key === rovingKey ? 0 : -1)
  const itemFocus = (key) => () => {
    setActiveItemKey(key)
    setOpenSub((current) => (current && current !== key ? null : current))
  }

  return (
    <div className="start-menu" ref={rootRef}>
      <div className="start-menu__banner" aria-hidden="true">
        NSDC
      </div>
      <div className="start-menu__body">
        <div className="start-menu__search">
          <input
            ref={searchRef}
            type="search"
            className="input98 start-menu__search-input"
            placeholder="Find a program…"
            aria-label="Search programs"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onFocus={() => setOpenSub(null)}
            onKeyDown={onSearchKeyDown}
          />
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {statusText}
          </div>
        </div>

        <div
          ref={menuRef}
          className="start-menu__menu"
          id="start-menu"
          role="menu"
          aria-label="Start menu"
          onKeyDown={onMenuKeyDown}
        >
          {searchActive ? (
            <div className="start-menu__search-results" role="group" aria-label="Search results">
              {results.length === 0 ? (
                <button
                  type="button"
                  role="menuitem"
                  className="start-menu__subitem start-menu__no-results"
                  disabled
                >
                  <span className="start-menu__bullet" />
                  <span>No programs match</span>
                </button>
              ) : (
                results.map((key, index) => (
                  <SubItem
                    key={key}
                    label={apps[key].menuLabel ?? apps[key].heading}
                    icon={apps[key].icon}
                    active={index === activeIndex}
                    tabIndex={-1}
                    onPointerEnter={() => setActiveIndex(index)}
                    onClick={() => choose(() => onLaunch(key))}
                  />
                ))
              )}
            </div>
          ) : (
            <>
              <div
                className="start-menu__user"
                role="group"
                aria-label={user ? `Signed in as ${user.name}` : 'Guest session'}
              >
                <span>
                  {user ? (
                    <>
                      Signed in as <strong>{user.name}</strong>
                    </>
                  ) : (
                    'Guest session'
                  )}
                </span>
                <button
                  type="button"
                  className="start-menu__logoff"
                  data-start-item="logoff"
                  data-start-level="top"
                  tabIndex={itemTabIndex('logoff')}
                  onFocus={itemFocus('logoff')}
                  onClick={() =>
                    choose(async () => {
                      if (user) {
                        try {
                          await logout()
                        } catch {
                          // logout() clears the local session even when the API call
                          // fails, so returning to logon is still correct.
                        }
                      }
                      onLogoff?.()
                    })
                  }
                >
                  Log off
                </button>
              </div>

              <MenuRow
                label="Programs"
                icon="folder"
                itemKey="programs"
                tabIndex={itemTabIndex('programs')}
                onFocus={itemFocus('programs')}
                onLeave={() => closeSubmenu('programs')}
                submenu={renderSubItems('programs')}
                open={openSub === 'programs'}
                onHover={() => setOpenSub('programs')}
                onToggle={() => setOpenSub('programs')}
              />
              <MenuRow
                label="Documents"
                icon="text"
                itemKey="documents"
                tabIndex={itemTabIndex('documents')}
                onFocus={itemFocus('documents')}
                onLeave={() => closeSubmenu('documents')}
                submenu={renderSubItems('documents')}
                open={openSub === 'documents'}
                onHover={() => setOpenSub('documents')}
                onToggle={() => setOpenSub('documents')}
              />
              {settingItems.length > 0 && (
                <MenuRow
                  label="Settings"
                  icon="control"
                  itemKey="settings"
                  tabIndex={itemTabIndex('settings')}
                  onFocus={itemFocus('settings')}
                  onLeave={() => closeSubmenu('settings')}
                  submenu={renderSubItems('settings')}
                  open={openSub === 'settings'}
                  onHover={() => setOpenSub('settings')}
                  onToggle={() => setOpenSub('settings')}
                />
              )}
              <MenuRow
                label="Favorites"
                icon="ie"
                itemKey="favorites"
                tabIndex={itemTabIndex('favorites')}
                onFocus={itemFocus('favorites')}
                onLeave={() => closeSubmenu('favorites')}
                submenu={renderSubItems('favorites')}
                open={openSub === 'favorites'}
                onHover={() => setOpenSub('favorites')}
                onToggle={() => setOpenSub('favorites')}
              />
              <MenuRow
                label="Find…"
                icon="search"
                itemKey="find"
                tabIndex={itemTabIndex('find')}
                onFocus={itemFocus('find')}
                onClick={() =>
                  choose(() => {
                    onLaunch('find')
                    window.dispatchEvent(new Event(FIND_FOCUS_EVENT))
                  })
                }
              />
              <div className="start-menu__separator" role="separator" />
              <MenuRow
                label="Help"
                icon="help"
                itemKey="help"
                tabIndex={itemTabIndex('help')}
                onFocus={itemFocus('help')}
                onClick={() =>
                  choose(() =>
                    onMessage?.(
                      'Help',
                      'NSDC — open a desktop icon to launch it. Start > Shut Down powers off.',
                    ),
                  )
                }
              />
              <div className="start-menu__separator" role="separator" />
              <MenuRow
                label="Shut Down..."
                icon="computer"
                itemKey="shutdown"
                tabIndex={itemTabIndex('shutdown')}
                onFocus={itemFocus('shutdown')}
                onClick={() => choose(onShutdown)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
