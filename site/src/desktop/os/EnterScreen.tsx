import { useEffect, useRef } from 'react'
import wallpaper from '../assets/bliss.jpg'
import { Icon } from './icons'
import '../styles/enter.css'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : ''
  return (first + last).toUpperCase()
}

/**
 * Shown once per browser tab when a remembered session is restored on a fresh
 * open. Entering the environment marks the session entered; ordinary reloads
 * inside the same tab skip this screen.
 */
export default function EnterScreen({
  user,
  onEnter,
  onLogoff,
}: {
  user: { name: string; email: string; role: string }
  onEnter: () => void
  onLogoff: () => void
}) {
  const enterRef = useRef<HTMLButtonElement>(null)
  const roleLabel = user.role === 'ob' ? 'Office bearer' : user.role === 'executive' ? 'Executive' : 'Member'

  useEffect(() => {
    enterRef.current?.focus()
  }, [])

  return (
    <main className="enter" aria-label="Enter NSDC" style={{ backgroundImage: `url("${wallpaper}")` }}>
      <div className="enter__shade" aria-hidden="true" />

      <section className="enter__frame" aria-label="Welcome back">
        <header className="enter__titlebar">
          <Icon name="user" size={16} />
          <span>Welcome</span>
        </header>

        <div className="enter__body">
          <div className="enter__portrait" aria-hidden="true">
            <span>{initials(user.name)}</span>
          </div>

          <div className="enter__info">
            <p className="enter__eyebrow">Signed in and remembered</p>
            <h1 className="enter__name">{user.name}</h1>
            <p className="enter__meta">
              <span className="enter__role">{roleLabel}</span>
              <span className="enter__email">{user.email}</span>
            </p>
            <div className="enter__actions">
              <button
                ref={enterRef}
                type="button"
                className="btn98 btn98--default enter__open"
                onClick={onEnter}
              >
                Open environment
              </button>
              <button type="button" className="enter__logoff" onClick={onLogoff}>
                Not you? Log off
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
