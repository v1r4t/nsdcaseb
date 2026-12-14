import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError, resendVerification } from '../../lib/api';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';

export default function VerifyPendingApp({ windowId }: { windowId: string }) {
  const { closeAndSync } = useWindowActions();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Enter the email you registered with.');

    setBusy(true);
    try {
      await resendVerification(email.trim());
      setNotice("If that account exists and is unverified, we've sent a new link.");
    } catch (err) {
      setError(
        err instanceof ApiError && err.error === 'rate_limited'
          ? 'Too many attempts. Wait a few minutes, then try again.'
          : 'Could not reach the server. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-dialog">
      <div className="auth-dialog__body">
        <Icon name="mail" size={48} className="auth-dialog__icon" />
        <form id="verify-pending-form" className="auth-dialog__form" onSubmit={submit} noValidate>
          <h1 className="sr-only">Verify your email</h1>
          <p className="auth-dialog__text">
            Your account exists, but the email is not verified yet. Open the link we sent, or
            request a new one.
          </p>
          <div className="field98">
            <label htmlFor="verify-pending-email">College email</label>
            <input
              id="verify-pending-email"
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
        </form>
      </div>
      <div className="auth-dialog__buttons">
        <Button type="submit" form="verify-pending-form" className="btn98--default" disabled={busy}>
          {busy ? 'Sending…' : 'Resend link'}
        </Button>
        <Button
          onClick={() => {
            closeAndSync(windowId);
            navigate('/login', { replace: true });
          }}
        >
          Sign in
        </Button>
      </div>
    </div>
  );
}
