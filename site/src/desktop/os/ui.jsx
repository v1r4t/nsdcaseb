export function Button({ children, className = '', type = 'button', ...props }) {
  return (
    <button type={type} className={`btn98 ${className}`.trim()} {...props}>
      {children}
    </button>
  )
}

export function Field({ id, label, hint, error, children }) {
  return (
    <div className="field98">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && (
        <span className="field98__hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field98__error" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

export function GroupBox({ legend, children, className = '' }) {
  return (
    <fieldset className={`group98 ${className}`.trim()}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  )
}

export function Checkbox({ label, className = '', ...props }) {
  return (
    <label className={`check98 ${className}`.trim()}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  )
}

export function Tabs({ tabs, active, onSelect, idBase = 'tab' }) {
  return (
    <div className="tabs98" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${idBase}-${tab.id}`}
          aria-selected={active === tab.id}
          aria-controls={`${idBase}-${tab.id}-panel`}
          className="tab98"
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
