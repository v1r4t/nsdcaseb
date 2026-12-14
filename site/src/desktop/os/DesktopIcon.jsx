import { Icon } from './icons'
import { useMediaQuery } from './useMediaQuery'

export default function DesktopIcon({ item, selected, onSelect, onOpen }) {
  const coarse = useMediaQuery('(pointer: coarse)')

  const handleClick = () => {
    if (coarse) {
      onOpen(item)
      return
    }
    onSelect(item.id)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(item)
    }
  }

  return (
    <button
      type="button"
      className="desktop-icon"
      data-selected={selected ? 'true' : 'false'}
      onFocus={() => onSelect(item.id)}
      onClick={handleClick}
      onDoubleClick={() => onOpen(item)}
      onKeyDown={handleKeyDown}
    >
      <Icon name={item.icon} size={32} />
      <span className="desktop-icon__label">{item.label}</span>
    </button>
  )
}
