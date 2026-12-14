export default function Notepad({ heading, children }) {
  return (
    <div className="notepad">
      <div className="notepad__doc">
        <h1 className="sr-only">{heading}</h1>
        {children}
      </div>
      <div className="notepad__status">
        <span>For Help, click Help Topics on the Help Menu.</span>
        <span>Ln 1, Col 1</span>
      </div>
    </div>
  )
}
