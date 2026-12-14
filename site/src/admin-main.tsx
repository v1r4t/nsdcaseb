import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import Admin from './pages/Admin';
import './index.css';
import './admin-bridge.css';

/**
 * The full admin console, served as its own document so the 98 desktop can
 * mount it without collapsing two design systems into one stylesheet.
 * The desktop session cookie is shared, so an ob login carries across.
 */
function AdminBridge() {
  const { user, loading } = useAuth();

  if (loading) {
    return <p className="admin-bridge__state">Opening Control Panel…</p>;
  }

  if (!user) {
    return (
      <div className="admin-bridge__state">
        <h1>Administrator logon required</h1>
        <p>Sign in from the NSDC 96 desktop as an office bearer, then reopen Control Panel.</p>
      </div>
    );
  }

  if (user.role !== 'ob') {
    return (
      <div className="admin-bridge__state">
        <h1>Restricted</h1>
        <p>This area is for club office bearers only.</p>
      </div>
    );
  }

  return <Admin />;
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element in admin-console.html.');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AdminBridge />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
