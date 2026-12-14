import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, resetPassword } from '../../lib/api';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';

export default function ResetPasswordApp({ windowId }: { windowId: string }) {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const { closeAndSync } = useWindowActions();
  const navigate = useNavigate();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!token) return setError('This reset link is missing its token.');
    if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
      return setError('Use at least 10 characters with a letter and a digit.');
    }
    if (password !== confirm) return setError('Passwords do not match.');

    setBusy(true);
    try {
      await resetPassword(token, password);
      setNotice('Password updated. You can sign in with the new one.');
    } catch (err) {
      setError(
        err instanceof ApiError && err.error === 'invalid_token'
          ? 'That reset link is invalid or expired. Request a new one.'
          : 'Could not reach the server. Check your connection and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-dialog">
      <div className="auth-dialog__body">
        <Icon name="user" size={48} className="auth-dialog__icon" />
        <form id="reset-form" className="auth-dialog__form" onSubmit={submit} noValidate aria-busy={busy}>
          <h1 className="sr-only">Reset your password</h1>
          <p className="auth-dialog__text">Choose a new password for your NSDC account.</p>

          {!token && (
            <p className="field98__error" role="alert">
              This reset link is missing its token.
            </p>
          )}

          <div className="field98">
            <label htmlFor="reset-password">New password</label>
            <input
              id="reset-password"
              className="input98"
              type="password"
              autoComplete="new-password"
              required
              disabled={busy || !token}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError('');
              }}
            />
          </div>
          <div className="field98">
            <label htmlFor="reset-confirm">Confirm password</label>
            <input
              id="reset-confirm"
              className="input98"
              type="password"
              autoComplete="new-password"
              required
              disabled={busy || !token}
              value={confirm}
              onChange={(event) => {
                setConfirm(event.target.value);
                setError('');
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
        {notice ? (
          <Button
            className="btn98--default"
            onClick={() => {
              closeAndSync(windowId);
              navigate('/login', { replace: true });
            }}
          >
            Sign in
          </Button>
        ) : (
          <Button type="submit" form="reset-form" className="btn98--default" disabled={busy || !token}>
            {busy ? 'Saving…' : 'Save password'}
          </Button>
        )}
        <Button
          onClick={() => {
            closeAndSync(windowId);
            navigate('/', { replace: true });
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
