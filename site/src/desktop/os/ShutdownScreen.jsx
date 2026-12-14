import { Icon } from './icons'
import { Button } from './ui'

export default function ShutdownScreen({ onRestart }) {
  return (
    <div className="shutdown">
      <div className="shutdown__inner">
        <Icon name="computer" size={48} />
        <h1>It&apos;s now safe to turn off your computer.</h1>
        <p>NSDC 96 has shut down.</p>
        <Button onClick={onRestart}>Restart</Button>
      </div>
    </div>
  )
}
