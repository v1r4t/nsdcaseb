import { AuthProvider } from '../lib/auth'
import OS from './os/OS'

/** Test/dev wrapper: the same tree the production entry mounts. */
export default function App({ boot = true }) {
  return (
    <AuthProvider>
      <OS boot={boot} />
    </AuthProvider>
  )
}
