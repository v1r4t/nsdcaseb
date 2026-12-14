import { useEffect, useRef, useState } from 'react'

export default function MenuBar({ menus = [], onAction }) {
  const [openIndex, setOpenIndex] = useState(-1)
  const rootRef = useRef(null)

  useEffect(() => {
    if (openIndex < 0) return undefined
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpenIndex(-1)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpenIndex(-1)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [openIndex])

  if (!menus.length) return null

  const choose = (item) => {
    if (item.disabled || item.separator) return
    setOpenIndex(-1)
    onAction?.(item.action, item)
  }

  return (
    <div className="menubar" role="menubar" ref={rootRef}>
      {menus.map((menu, index) => (
        <div className="menubar__group" key={menu.label}>
          <button
            type="button"
            role="menuitem"
            className="menubar__label"
            aria-haspopup="true"
            aria-expanded={openIndex === index}
            onClick={() => setOpenIndex(openIndex === index ? -1 : index)}
            onPointerEnter={() => {
              if (openIndex >= 0) setOpenIndex(index)
            }}
          >
            {menu.label}
          </button>
          {openIndex === index && (
            <div className="menu" role="menu" aria-label={menu.label}>
              {menu.items.map((item, itemIndex) =>
                item.separator ? (
                  <div className="menu__separator" role="separator" key={`sep-${itemIndex}`} />
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    className="menu__item"
                    key={item.label}
                    disabled={item.disabled}
                    onClick={() => choose(item)}
                  >
                    <span>{item.label}</span>
                    {item.accel && <span className="menu__accel">{item.accel}</span>}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
