import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindowActions } from '../os/useWindowActions';
import { useWindows } from '../os/WindowManager';

const CAMPUS_EMAIL = /^[^@\s]+@bl\.students\.amrita\.edu$/i;
const MOBILE = /^\d{10,15}$/;

function registerMessage(error: ApiError): string {
  switch (error.error) {
    case 'email_taken':
      return 'An account with that email already exists. Try signing in instead.';
    case 'invalid_email':
      return 'Use your @bl.students.amrita.edu college email.';
    case 'invalid_name':
      return 'Enter your full name.';
    case 'invalid_mobile':
      return 'Enter a phone number with 10 to 15 digits.';
    case 'weak_password':
      return 'Use at least 10 characters with a letter and a digit.';
    case 'rate_limited':
      return 'Too many attempts from this connection. Wait a few minutes, then try again.';
    case 'network_error':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return error.message || 'Something went wrong. Please try again.';
  }
}

export default function SignupApp({ windowId }: { windowId: string }) {
  const { register } = useAuth();
  const { closeAndSync } = useWindowActions();
  const { alertUser } = useWindows();
  const navigate = useNavigate();
  const [values, setValues] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirm: '',
    adminCode: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setValue = (name: keyof typeof values, value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setError('');
  };

  const cancel = () => {
    closeAndSync(windowId);
    navigate('/', { replace: true });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!values.name.trim()) return setError('Enter your full name.');
    if (!CAMPUS_EMAIL.test(values.email.trim())) {
      return setError('Use your @bl.students.amrita.edu college email.');
    }
    if (!MOBILE.test(values.mobile.replace(/\D/g, ''))) {
      return setError('Enter a phone number with 10 to 15 digits.');
    }
    if (values.password.length < 10 || !/[a-z]/i.test(values.password) || !/\d/.test(values.password)) {
      return setError('Use at least 10 characters with a letter and a digit.');
    }
    if (values.password !== values.confirm) return setError('Passwords do not match.');

    setBusy(true);
    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        mobile: values.mobile.replace(/\D/g, ''),
        password: values.password,
        admin_code: values.adminCode.trim() || undefined,
      });
      closeAndSync(windowId);
      navigate('/', { replace: true });
      alertUser({
        title: 'Verify your email',
        text: 'Account created. Check your inbox for the verification link before signing in.',
        icon: 'help',
      });
    } catch (err) {
      setError(err instanceof ApiError ? registerMessage(err) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-dialog">
      <div className="auth-dialog__body">
        <Icon name="user" size={48} className="auth-dialog__icon" />
        <form id="signup-form" className="auth-dialog__form" onSubmit={submit} noValidate aria-busy={busy}>
          <h1 className="sr-only">Sign up</h1>
          <p className="auth-dialog__text">
            Create your NSDC account with your Amrita Bengaluru college email.
          </p>

          {(
            [
              ['name', 'Name', 'name', 'text'],
              ['email', 'College email', 'email', 'email'],
              ['mobile', 'Mobile', 'tel', 'tel'],
              ['password', 'Password', 'new-password', 'password'],
              ['confirm', 'Confirm password', 'new-password', 'password'],
              ['adminCode', 'Office bearer code (optional)', 'off', 'password'],
            ] as const
          ).map(([field, label, autoComplete, type]) => (
            <div className="field98" key={field}>
              <label htmlFor={`signup-${field}`}>{label}</label>
              <input
                id={`signup-${field}`}
                className="input98"
                type={type}
                autoComplete={autoComplete}
                required={field !== 'adminCode'}
                disabled={busy}
                value={values[field]}
                onChange={(event) => setValue(field, event.target.value)}
              />
            </div>
          ))}

          {error && (
            <span className="field98__error" role="alert">
              {error}
            </span>
          )}

          <p className="auth-dialog__alt">
            Already a member?{' '}
            <button
              type="button"
              className="auth-dialog__link"
              onClick={() => {
                closeAndSync(windowId);
                navigate('/login', { replace: true });
              }}
            >
              Log in
            </button>
          </p>
        </form>
      </div>
      <div className="auth-dialog__buttons">
        <Button type="submit" form="signup-form" className="btn98--default" disabled={busy}>
          {busy ? 'Creating…' : 'Create'}
        </Button>
        <Button onClick={cancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
