import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { fuzzyMatch } from '../../lib/search'
import { SOCIALS } from '../data/club'
import { apps, startDocuments, startPrograms, startSettings } from './apps'
import { Icon } from './icons'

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

function SubItem({ label, icon, onClick, disabled, active, tabIndex, onPointerEnter }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={tabIndex}
      className={`start-menu__subitem${active ? ' start-menu__subitem--active' : ''}`}
      disabled={disabled}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
    >
      {icon ? <Icon name={icon} size={16} /> : <span className="start-menu__bullet" />}
      <span>{label}</span>
    </button>
  )
}

function MenuRow({ label, icon, submenu, open, onHover, onToggle, onClick, disabled }) {
  return (
    <div className="start-menu__row" onPointerEnter={() => submenu && onHover()}>
      <button
        type="button"
        role="menuitem"
        className="start-menu__item"
        disabled={disabled}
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
  const rootRef = useRef(null)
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

  const onSearchKeyDown = (event) => {
    if (!searchActive) return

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

  const programs = startPrograms.map((key) => (
    <SubItem
      key={key}
      label={apps[key].menuLabel ?? apps[key].heading}
      icon={apps[key].icon}
      onClick={() => choose(() => onLaunch(key))}
    />
  ))

  const documents = startDocuments.map((doc) => (
    <SubItem
      key={doc.id}
      label={doc.label}
      icon={doc.icon}
      onClick={() => choose(() => onLaunch(doc.appKey))}
    />
  ))

  const settings = startSettings.map((setting) => (
    <SubItem
      key={setting.id}
      label={setting.label}
      icon={setting.icon}
      disabled={setting.disabled}
      onClick={() =>
        choose(() => {
          if (setting.disabled) return
          onLaunch(setting.appKey)
        })
      }
    />
  ))

  if (user?.role === 'ob') {
    settings.push(
      <SubItem
        key="control-panel"
        label="Control Panel"
        icon="control"
        onClick={() => choose(() => onLaunch('admin'))}
      />,
    )
  }

  const favorites = SOCIALS.map((social) => (
    <SubItem
      key={social.id}
      label={social.label}
      onClick={() => choose(() => window.open(social.href, '_blank', 'noopener,noreferrer'))}
    />
  ))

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
            onKeyDown={onSearchKeyDown}
          />
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {statusText}
          </div>
        </div>

        <div className="start-menu__menu" id="start-menu" role="menu" aria-label="Start menu">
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
                role="menuitem"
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
                submenu={programs}
                open={openSub === 'programs'}
                onHover={() => setOpenSub('programs')}
                onToggle={() => setOpenSub('programs')}
              />
              <MenuRow
                label="Documents"
                icon="text"
                submenu={documents}
                open={openSub === 'documents'}
                onHover={() => setOpenSub('documents')}
                onToggle={() => setOpenSub('documents')}
              />
              {settings.length > 0 && (
                <MenuRow
                  label="Settings"
                  icon="control"
                  submenu={settings}
                  open={openSub === 'settings'}
                  onHover={() => setOpenSub('settings')}
                  onToggle={() => setOpenSub('settings')}
                />
              )}
              <MenuRow
                label="Favorites"
                icon="ie"
                submenu={favorites}
                open={openSub === 'favorites'}
                onHover={() => setOpenSub('favorites')}
                onToggle={() => setOpenSub('favorites')}
              />
              <div className="start-menu__separator" role="separator" />
              <MenuRow
                label="Help"
                icon="help"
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
                onClick={() => choose(onShutdown)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
