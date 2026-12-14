import { useState } from 'react'
import { apps } from './apps'
import BootScreen from './BootScreen'
import Desktop from './Desktop'
import ShutdownScreen from './ShutdownScreen'
import { WindowManagerProvider } from './WindowManager'

export default function OS({ boot = true }) {
  const [phase, setPhase] = useState(boot ? 'booting' : 'running')

  return (
    <div className="os-root">
      {phase === 'booting' && <BootScreen onDone={() => setPhase('running')} />}
      {phase === 'running' && (
        <WindowManagerProvider apps={apps}>
          <Desktop
            onShutdown={() => setPhase('off')}
            onRestart={() => setPhase('booting')}
          />
        </WindowManagerProvider>
      )}
      {phase === 'off' && <ShutdownScreen onRestart={() => setPhase('booting')} />}
    </div>
  )
}
