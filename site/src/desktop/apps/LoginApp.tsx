import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, forgotPassword } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Icon } from '../os/icons';
import { Button, Checkbox } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';

type Mode = 'signin' | 'forgot';

function messageFor(error: ApiError): string {
  switch (error.error) {
    case 'invalid_credentials':
      return 'That email and password combination did not work. Check both and try again.';
    case 'email_unverified':
      return 'Verify your email first — check your inbox for the link.';
    case 'rate_limited':
      return 'Too many attempts from this device. Wait about a minute, then try again.';
    case 'unauthenticated':
      return 'Your session expired. Sign in again.';
    case 'network_error':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong on our side. Please try again.';
  }
}

export default function LoginApp({ windowId }: { windowId: string }) {
  const { login } = useAuth();
  const { closeAndSync } = useWindowActions();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [adminCode, setAdminCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const finish = () => {
    closeAndSync(windowId);
    navigate('/', { replace: true });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim()) {
      setError('Email is required.');
      return;
    }
    if (mode === 'signin' && !password) {
      setError('Password is required.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'forgot') {
        await forgotPassword(email.trim());
        setNotice("If that email exists, we've sent a reset link.");
      } else {
        await login(email.trim(), password, remember, adminCode.trim() || undefined);
        finish();
      }
    } catch (err) {
      setError(err instanceof ApiError ? messageFor(err) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    closeAndSync(windowId);
    navigate('/', { replace: true });
  };

  return (
    <div className="auth-dialog">
      <div className="auth-dialog__body">
        <Icon name="user" size={48} className="auth-dialog__icon" />
        <form id="login-form" className="auth-dialog__form" onSubmit={submit} noValidate aria-busy={busy}>
          <h1 className="sr-only">{mode === 'signin' ? 'Log in' : 'Reset your password'}</h1>
          <p className="auth-dialog__text">
            {mode === 'signin'
              ? 'Type your email and password to log on to NSDC 96.'
              : 'Enter your email and we will send a reset link if the address is registered.'}
          </p>

          <div className="field98">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              className="input98"
              type="email"
              autoComplete="email"
              required
              disabled={busy}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError('');
                setNotice('');
              }}
            />
          </div>

          {mode === 'signin' && (
            <>
              <div className="field98">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  className="input98"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError('');
                  }}
                />
              </div>

              <div className="field98">
                <label htmlFor="login-admin-code">Admin code (office bearers only)</label>
                <input
                  id="login-admin-code"
                  className="input98"
                  type="password"
                  autoComplete="off"
                  disabled={busy}
                  value={adminCode}
                  onChange={(event) => setAdminCode(event.target.value)}
                />
              </div>

              <Checkbox
                label="Remember me"
                checked={remember}
                disabled={busy}
                onChange={(event) => setRemember(event.target.checked)}
              />
            </>
          )}

          {error && (
            <span className="field98__error" role="alert">
              {error}
            </span>
          )}
          {notice && (
            <span className="field98__hint" role="status">
              {notice}
            </span>
          )}

          <p className="auth-dialog__alt">
            {mode === 'signin' ? (
              <>
                No account?{' '}
                <button
                  type="button"
                  className="auth-dialog__link"
                  onClick={() => {
                    closeAndSync(windowId);
                    navigate('/register', { replace: true });
                  }}
                >
                  Sign up
                </button>
                {' · '}
                <button type="button" className="auth-dialog__link" onClick={() => setMode('forgot')}>
                  Forgot password?
                </button>
              </>
            ) : (
              <button type="button" className="auth-dialog__link" onClick={() => setMode('signin')}>
                Back to sign in
              </button>
            )}
          </p>
        </form>
      </div>
      <div className="auth-dialog__buttons">
        <Button type="submit" form="login-form" className="btn98--default" disabled={busy}>
          {busy ? 'Working…' : mode === 'signin' ? 'OK' : 'Send link'}
        </Button>
        <Button onClick={cancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
