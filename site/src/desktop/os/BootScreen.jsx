import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './icons'

export default function BootScreen({ onDone }) {
  const [phase, setPhase] = useState('bios')
  const doneRef = useRef(false)

  const finish = useCallback(() => {
    if (doneRef.current) return
    doneRef.current = true
    onDone?.()
  }, [onDone])

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const toLogo = window.setTimeout(() => setPhase('logo'), reduced ? 60 : 700)
    const toDesktop = window.setTimeout(finish, reduced ? 500 : 2900)

    return () => {
      window.clearTimeout(toLogo)
      window.clearTimeout(toDesktop)
    }
  }, [finish])

  useEffect(() => {
    const onKey = () => finish()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish])

  return (
    <div className="boot" onClick={finish} role="presentation">
      {phase === 'bios' ? (
        <div className="boot__bios" aria-hidden="true">
          <p>NSDC BIOS v1.0 — NSDC Systems</p>
          <p>Copyright (C) 1996–2026 National Student Data Corps</p>
          <p>&nbsp;</p>
          <p>Memory Test : 640K OK</p>
          <p>Detecting IDE drives ...</p>
          <p>Primary Master : NSDC96 (C:)</p>
          <p>Primary Slave : None</p>
          <p>&nbsp;</p>
          <p>Starting NSDC 96...</p>
          <p className="boot__cursor">_</p>
        </div>
      ) : (
        <div className="boot__logo">
          <Icon name="start" size={64} />
          <h1>NSDC 96</h1>
          <p>National Student Data Corps</p>
          <p className="boot__starting">Starting NSDC 96...</p>
        </div>
      )}

      <button
        type="button"
        className="boot__skip"
        onClick={(event) => {
          event.stopPropagation()
          finish()
        }}
      >
        Press any key to skip
      </button>

      <div className="boot__bar" aria-hidden="true">
        <span className="boot__bar-block" />
      </div>
    </div>
  )
}
