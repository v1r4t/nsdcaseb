import { Checkbox } from './ui'

export default function FormField({ field, idPrefix, value, error, onChange }) {
  const id = `${idPrefix}-${field.name}`
  const errorId = `${id}-error`
  const describedBy = error ? errorId : undefined

  if (field.type === 'checkbox-group') {
    const selected = Array.isArray(value) ? value : []
    return (
      <fieldset className="field98 fieldset98" aria-describedby={describedBy}>
        <legend>{field.label}</legend>
        <div className="check-grid">
          {field.options.map((option) => (
            <Checkbox
              key={option}
              label={option}
              value={option}
              checked={selected.includes(option)}
              onChange={(event) =>
                onChange(
                  field.name,
                  event.target.checked
                    ? [...selected, option]
                    : selected.filter((item) => item !== option),
                )
              }
            />
          ))}
        </div>
        {error && (
          <span className="field98__error" id={errorId} role="alert">
            {error}
          </span>
        )}
      </fieldset>
    )
  }

  const shared = {
    id,
    name: field.name,
    value: value ?? '',
    onChange: (event) => onChange(field.name, event.target.value),
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy,
    placeholder: field.placeholder,
  }

  let control
  if (field.type === 'textarea') {
    control = <textarea className="textarea98" rows={3} {...shared} />
  } else if (field.type === 'select') {
    control = (
      <select className="select98" {...shared}>
        <option value="">Choose...</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    )
  } else {
    control = (
      <input
        className="input98"
        type={field.type === 'email' ? 'email' : 'text'}
        {...shared}
      />
    )
  }

  return (
    <div className="field98">
      <label htmlFor={id}>{field.label}</label>
      {control}
      {error && (
        <span className="field98__error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
