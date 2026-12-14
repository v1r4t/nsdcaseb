import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, verifyEmail } from '../../lib/api';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';

type State = 'working' | 'ok' | 'error';

export default function VerifyEmailApp({ windowId }: { windowId: string }) {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<State>(token ? 'working' : 'error');
  const [message, setMessage] = useState(token ? '' : 'This link is missing its verification token.');
  const { closeAndSync } = useWindowActions();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyEmail(token)
      .then(() => {
        if (active) {
          setState('ok');
          setMessage('Your email is verified. You can sign in now.');
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setState('error');
        setMessage(
          err instanceof ApiError && err.error === 'invalid_token'
            ? 'That verification link is invalid or expired. Request a new one.'
            : 'Could not verify this link. Check your connection and try again.',
        );
      });
    return () => {
      active = false;
    };
  }, [token]);

  const close = () => {
    closeAndSync(windowId);
    navigate('/', { replace: true });
  };

  return (
    <div className="auth-dialog">
      <div className="auth-dialog__body">
        <Icon name="mail" size={48} className="auth-dialog__icon" />
        <div className="auth-dialog__form">
          <h1 className="sr-only">Email verification</h1>
          <p className="auth-dialog__text" role="status">
            {message || 'Verifying your email…'}
          </p>
        </div>
      </div>
      <div className="auth-dialog__buttons">
        {state === 'ok' ? (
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
          <Button
            className="btn98--default"
            onClick={() => {
              closeAndSync(windowId);
              navigate('/verify-pending', { replace: true });
            }}
          >
            Resend link
          </Button>
        )}
        <Button onClick={close}>Close</Button>
      </div>
    </div>
  );
}
