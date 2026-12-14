import { AuthProvider } from '../lib/auth';
import OS from './os/OS';

/**
 * The desktop is the app. Auth wraps the OS so every window sees the same
 * session, but boot never waits for the `me()` probe.
 */
export default function DesktopApp() {
  return (
    <AuthProvider>
      <OS />
    </AuthProvider>
  );
}
