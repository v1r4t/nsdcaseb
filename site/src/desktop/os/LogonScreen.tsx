import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import wallpaper from '../assets/bliss.jpg';
import { ApiError, forgotPassword, resendVerification } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { CLUB } from '../data/club';
import { Icon } from './icons';
import { Button, Checkbox } from './ui';

const CAMPUS_EMAIL = /^[^@\s]+@bl\.students\.amrita\.edu$/i;
const MOBILE = /^\d{10,15}$/;

type Mode = 'signin' | 'signup' | 'forgot' | 'verify';

function messageFor(error: ApiError, mode: Mode): string {
  switch (error.error) {
    case 'invalid_credentials':
      return 'That email and password combination did not work. Check both and try again.';
    case 'email_unverified':
      return 'Verify your email first — check your inbox for the link.';
    case 'email_taken':
      return 'An account with that email already exists. Sign in instead.';
    case 'invalid_email':
      return 'Use your @bl.students.amrita.edu college email.';
    case 'invalid_mobile':
      return 'Enter a phone number with 10 to 15 digits.';
    case 'invalid_name':
      return 'Enter your full name.';
    case 'weak_password':
      return 'Use at least 10 characters with a letter and a digit.';
    case 'rate_limited':
      return 'Too many attempts from this device. Wait a minute, then try again.';
    case 'network_error':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return mode === 'forgot'
        ? "If that email exists, we've sent a reset link."
        : 'Something went wrong. Please try again.';
  }
}

export default function LogonScreen({
  onDone,
  onGuest,
}: {
  onDone?: () => void;
  onGuest?: () => void;
}) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [adminCode, setAdminCode] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsVerify, setNeedsVerify] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode !== 'verify') emailRef.current?.focus();
  }, [mode]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setNotice('');
    setNeedsVerify(false);
  };

  const resend = async () => {
    if (!email.trim()) return setError('Enter your college email.');
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await resendVerification(email.trim());
      setNeedsVerify(false);
      setNotice("If that address needs verification, we've sent a new link.");
    } catch (err) {
      setError(err instanceof ApiError ? messageFor(err, mode) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setNeedsVerify(false);

    if (mode === 'forgot') {
      if (!email.trim()) return setError('Enter your college email.');
      setBusy(true);
      try {
        await forgotPassword(email.trim());
        setNotice("If that email exists, we've sent a reset link.");
      } catch (err) {
        setError(err instanceof ApiError ? messageFor(err, mode) : 'Something went wrong. Try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'signin') {
      if (!email.trim()) return setError('Enter your email.');
      if (!password) return setError('Enter your password.');
      setBusy(true);
      try {
        await login(email.trim(), password, remember);
        onDone?.();
      } catch (err) {
        const apiError = err instanceof ApiError ? err : null;
        setNeedsVerify(apiError?.error === 'email_unverified');
        setError(apiError ? messageFor(apiError, mode) : 'Something went wrong. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // signup
    if (!name.trim()) return setError('Enter your full name.');
    if (!CAMPUS_EMAIL.test(email.trim())) {
      return setError('Use your @bl.students.amrita.edu college email.');
    }
    if (!MOBILE.test(mobile.replace(/\D/g, ''))) {
      return setError('Enter a phone number with 10 to 15 digits.');
    }
    if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
      return setError('Use at least 10 characters with a letter and a digit.');
    }
    if (password !== confirm) return setError('Passwords do not match.');

    setBusy(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        mobile: mobile.replace(/\D/g, ''),
        password,
        admin_code: adminCode.trim() || undefined,
      });
      setMode('verify');
      setPassword('');
      setConfirm('');
      setNotice('Account created. Check your inbox for the verification link.');
    } catch (err) {
      setError(err instanceof ApiError ? messageFor(err, mode) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const formTitle =
    mode === 'signin'
      ? 'Log on to NSDC'
      : mode === 'signup'
        ? 'Create your account'
        : mode === 'forgot'
          ? 'Reset your password'
          : 'Verify your email';

  return (
    <main className="logon" aria-label="NSDC logon" style={{ backgroundImage: `url("${wallpaper}")` }}>
      <div className="logon__shade" aria-hidden="true" />

      <section className="logon__frame" aria-label="Welcome to NSDC">
        <header className="logon__titlebar">
          <Icon name="computer" size={16} />
          <span>Welcome to NSDC</span>
        </header>

        <div className="logon__body">
          <aside className="logon__brand">
            <Icon name="computer" size={48} />
            <h1>NSDC</h1>
            <p className="logon__brand-name">National Student Data Corps</p>
            <p>{CLUB.chapter}</p>
            <p className="logon__build">Build 2026.12</p>
          </aside>

          <div className="logon__formpane">
            <h2>{formTitle}</h2>

            {mode === 'verify' ? (
              <div className="logon__verify" role="status">
                <Icon name="mail" size={32} />
                <p>{notice || 'Check your college inbox for the verification link.'}</p>
                <p className="logon__hint">
                  You can sign in as soon as the address is verified.
                </p>
              </div>
            ) : (
              <form id="logon-form" className="logon__form" onSubmit={submit} noValidate aria-busy={busy}>
                <p className="logon__lead">
                  {mode === 'signin'
                    ? 'Type your college email and password to log on.'
                    : mode === 'signup'
                      ? 'Create an account with your Amrita Bengaluru college email.'
                      : 'Enter your email and we will send a reset link if the address is registered.'}
                </p>

                {(mode === 'signup') && (
                  <div className="field98">
                    <label htmlFor="logon-name">Full name</label>
                    <input
                      id="logon-name"
                      className="input98"
                      autoComplete="name"
                      required
                      disabled={busy}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                        setError('');
                      }}
                    />
                  </div>
                )}

                <div className="field98">
                  <label htmlFor="logon-email">College email</label>
                  <input
                    id="logon-email"
                    ref={emailRef}
                    className="input98"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={busy}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError('');
                    }}
                  />
                </div>

                {mode === 'signup' && (
                  <div className="field98">
                    <label htmlFor="logon-mobile">Mobile</label>
                    <input
                      id="logon-mobile"
                      className="input98"
                      type="tel"
                      autoComplete="tel"
                      required
                      disabled={busy}
                      value={mobile}
                      onChange={(event) => {
                        setMobile(event.target.value);
                        setError('');
                      }}
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div className="field98">
                    <label htmlFor="logon-password">Password</label>
                    <input
                      id="logon-password"
                      className="input98"
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      disabled={busy}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError('');
                      }}
                    />
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="field98">
                    <label htmlFor="logon-confirm">Confirm password</label>
                    <input
                      id="logon-confirm"
                      className="input98"
                      type="password"
                      autoComplete="new-password"
                      required
                      disabled={busy}
                      value={confirm}
                      onChange={(event) => {
                        setConfirm(event.target.value);
                        setError('');
                      }}
                    />
                  </div>
                )}

                {mode === 'signup' && (
                  <>
                    <div className="field98">
                      <label htmlFor="logon-admin-code">Office bearer code (optional)</label>
                      <input
                        id="logon-admin-code"
                        className="input98"
                        type="password"
                        autoComplete="off"
                        disabled={busy}
                        value={adminCode}
                        onChange={(event) => setAdminCode(event.target.value)}
                      />
                    </div>
                    <p className="logon__hint">Leave empty unless you were given an office bearer code.</p>
                  </>
                )}

                {mode === 'signin' && (
                  <Checkbox
                    label="Remember me"
                    checked={remember}
                    disabled={busy}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                )}

                {error && (
                  <p className="field98__error" role="alert">
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="logon__notice" role="status">
                    {notice}
                  </p>
                )}
                {needsVerify && (
                  <Button onClick={resend} disabled={busy}>
                    Resend verification email
                  </Button>
                )}

                <p className="logon__switch">
                  {mode === 'signin' && (
                    <>
                      New here?{' '}
                      <button type="button" className="auth-dialog__link" onClick={() => switchMode('signup')}>
                        Create an account
                      </button>
                      {' · '}
                      <button type="button" className="auth-dialog__link" onClick={() => switchMode('forgot')}>
                        Forgot password?
                      </button>
                    </>
                  )}
                  {mode === 'signup' && (
                    <>
                      Already have an account?{' '}
                      <button type="button" className="auth-dialog__link" onClick={() => switchMode('signin')}>
                        Log on
                      </button>
                    </>
                  )}
                  {mode === 'forgot' && (
                    <button type="button" className="auth-dialog__link" onClick={() => switchMode('signin')}>
                      Back to log on
                    </button>
                  )}
                </p>
              </form>
            )}
          </div>
        </div>

        <footer className="logon__buttons">
          {mode !== 'verify' && (
            <Button type="submit" form="logon-form" className="btn98--default" disabled={busy}>
              {busy ? 'Working…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send link' : 'OK'}
            </Button>
          )}
          {mode === 'verify' && (
            <Button className="btn98--default" onClick={() => switchMode('signin')}>
              Sign in
            </Button>
          )}
          <Button onClick={onGuest} disabled={busy}>
            Continue as guest
          </Button>
        </footer>
      </section>

      <p className="logon__foot">
        Log on to register for events, manage your applications, or open Control Panel.
      </p>
    </main>
  );
}
