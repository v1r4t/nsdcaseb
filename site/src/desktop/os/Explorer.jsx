import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apps, startPrograms } from './apps'
import { Icon } from './icons'
import { Button } from './ui'
import { useLaunch } from './useLaunch'
import { useMediaQuery } from './useMediaQuery'
import { useWindowActions } from './useWindowActions'

export default function Explorer({
  heading,
  activeKey,
  windowId,
  toolbarExtra = null,
  preview = null,
  statusLeft = '',
  statusMiddle = 'My Computer',
  children,
}) {
  const navigate = useNavigate()
  const launch = useLaunch()
  const { minimizeAndSync } = useWindowActions()
  const compact = useMediaQuery('(max-width: 720px)')
  const [treeOpen, setTreeOpen] = useState(!compact)
  const [address, setAddress] = useState(
    activeKey ? apps[activeKey]?.route ?? '/' : '/',
  )

  const folderKeys = startPrograms.filter((key) => key !== 'login')
  const folderLabel = (key) => apps[key].menuLabel ?? apps[key].heading
  const folderPath = (key) => `C:\\NSDC\\${folderLabel(key)}`

  const go = (value) => {
    setAddress(value)
    if (value === '/') {
      navigate('/')
      return
    }
    const key = folderKeys.find((item) => apps[item].route === value)
    if (key) {
      launch(key)
      if (compact) setTreeOpen(false)
    }
  }

  const goHome = () => {
    if (windowId) minimizeAndSync(windowId)
    navigate('/')
  }

  return (
    <div className="explorer">
      <h1 className="sr-only">{heading}</h1>

      <div className="explorer__toolbar" role="toolbar" aria-label="Explorer toolbar">
        <Button
          className="toolbar98__btn"
          aria-label="Back"
          title="Back"
          onClick={() => navigate(-1)}
        >
          <Icon name="back" size={16} />
        </Button>
        <Button
          className="toolbar98__btn"
          aria-label="Forward"
          title="Forward"
          onClick={() => navigate(1)}
        >
          <Icon name="forward" size={16} />
        </Button>
        <Button
          className="toolbar98__btn"
          aria-label="Up one level"
          title="Up one level"
          onClick={goHome}
        >
          <Icon name="up" size={16} />
        </Button>
        <Button
          className="toolbar98__btn"
          aria-label="Home"
          title="Home"
          onClick={goHome}
        >
          <Icon name="home" size={16} />
        </Button>
        <span className="explorer__sep" aria-hidden="true" />
        {compact && (
          <Button
            className="toolbar98__btn"
            aria-pressed={treeOpen}
            onClick={() => setTreeOpen((open) => !open)}
          >
            Folders
          </Button>
        )}
        {toolbarExtra}
      </div>

      <div className="explorer__address">
        <label className="explorer__address-label" htmlFor={`${heading}-address`}>
          Address
        </label>
        <div className="explorer__combo">
          <Icon name="folder" size={16} />
          <select
            id={`${heading}-address`}
            className="explorer__select"
            value={address}
            onChange={(event) => go(event.target.value)}
          >
            <option value="/">Desktop</option>
            {folderKeys.map((key) => (
              <option key={key} value={apps[key].route}>
                {folderPath(key)}
              </option>
            ))}
          </select>
        </div>
        <Button className="btn98" onClick={() => go(address)}>
          Go
        </Button>
      </div>

      <div className="explorer__body">
        {treeOpen && (
          <nav
            className={`explorer__tree ${compact ? 'explorer__tree--floating' : ''}`}
            aria-label="Folders"
          >
            <p className="tree__root">
              <Icon name="computer" size={16} />
              <span>Desktop</span>
            </p>
            <p className="tree__root tree__root--indent">
              <Icon name="drive" size={16} />
              <span>NSDC (C:)</span>
            </p>
            <ul>
              {folderKeys.map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    className="tree__row"
                    aria-current={key === activeKey ? 'page' : undefined}
                    onClick={() => {
                      launch(key)
                      if (compact) setTreeOpen(false)
                    }}
                  >
                    <Icon name={apps[key].icon} size={16} />
                    <span>{folderLabel(key)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="explorer__main">
          <div className="explorer__view">{children}</div>
          {preview && (
            <aside className="explorer__preview" aria-label="Preview">
              {preview}
            </aside>
          )}
        </div>
      </div>

      <div className="explorer__status" role="status">
        <span>{statusLeft}</span>
        <span>{statusMiddle}</span>
      </div>
    </div>
  )
}
