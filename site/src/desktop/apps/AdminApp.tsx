import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';
import { useWindows } from '../os/WindowManager';

/**
 * `/admin` is still a 404 until the middle zero is clicked. The console itself
 * lives in `admin-console.html` so the complete admin app keeps all nine tabs.
 */
export default function AdminApp({ windowId }: { windowId: string }) {
  const { user, loading } = useAuth();
  const { openApp } = useWindows();
  const { closeAndSync } = useWindowActions();
  const navigate = useNavigate();
  const [unlocked, setUnlocked] = useState(false);

  const signIn = () => {
    closeAndSync(windowId);
    openApp('login');
    navigate('/login', { replace: true });
  };

  if (loading) {
    return (
      <div className="event__state">
        <p>Loading administrator access…</p>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="placeholder">
        <Icon name="error" size={32} />
        <div>
          <h1>Cannot find file</h1>
          <p>
            Cannot find the file or one of its components. Make sure the path and filename are
            correct and that all required libraries are available.
          </p>
          <p className="admin-door__hint">
            <span aria-hidden="true">4</span>
            <button
              type="button"
              className="admin-door__zero"
              aria-label="Open admin console"
              onClick={() => setUnlocked(true)}
            >
              0
            </button>
            <span aria-hidden="true">4</span>
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="event__state">
        <Icon name="user" size={32} />
        <p>Administrator logon required. Sign in with an office-bearer account.</p>
        <Button className="btn98--default" onClick={signIn}>
          Sign in
        </Button>
      </div>
    );
  }

  if (user.role !== 'ob') {
    return (
      <div className="event__state">
        <Icon name="error" size={32} />
        <p>Restricted — this area is for club office bearers only.</p>
        <Button onClick={() => closeAndSync(windowId)}>Close</Button>
      </div>
    );
  }

  return (
    <div className="admin-app">
      <iframe
        className="admin-app__frame"
        src="/admin-console.html"
        title="NSDC Control Panel"
      />
    </div>
  );
}
