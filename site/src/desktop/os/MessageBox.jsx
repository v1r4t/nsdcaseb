import { useEffect, useRef } from 'react'
import { Icon } from './icons'
import { Button } from './ui'

export default function MessageBox({
  title,
  text,
  icon = 'error',
  buttons = [{ label: 'OK', value: 'ok' }],
  onAction,
  onClose,
}) {
  const dialogRef = useRef(null)
  const titleId = 'message-title'
  const textId = 'message-text'

  useEffect(() => {
    const first = dialogRef.current?.querySelector('.messagebox__buttons button')
    first?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll('button:not(:disabled)') ?? [],
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const choose = (value) => {
    onAction?.(value)
    onClose?.()
  }

  return (
    <div className="messagebox__overlay">
      <div
        className="window messagebox"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        ref={dialogRef}
      >
        <div className="window__titlebar">
          <Icon name={icon === 'help' ? 'help' : 'error'} size={16} />
          <h2 className="window__title" id={titleId}>
            {title}
          </h2>
          <div className="window__buttons">
            <button
              type="button"
              className="window__btn window__btn--close"
              aria-label={`Close ${title}`}
              onClick={() => onClose?.()}
            >
              ×
            </button>
          </div>
        </div>
        <div className="messagebox__body">
          <Icon name={icon === 'help' ? 'help' : 'error'} size={32} />
          <p id={textId}>{text}</p>
        </div>
        <div className="messagebox__buttons">
          {buttons.map((button, index) => (
            <Button
              key={button.value ?? button.label}
              className={index === 0 ? 'btn98--default' : ''}
              onClick={() => choose(button.value ?? button.label)}
            >
              {button.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
