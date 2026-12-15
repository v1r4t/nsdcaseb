import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ApiError,
  cancelRegistration,
  eventCalendarReady,
  formatEventDate,
  formatEventDateTime,
  formatEventTimeRange,
  getEvent,
  myRegistration,
  registerForEvent,
} from '../../lib/events';
import type { EventDetail, RegistrationStatus } from '../../lib/events';
import { buildIcs, googleCalendarUrl, icsFilename } from '../../lib/ics';
import type { IcsEvent } from '../../lib/ics';
import { useAuth } from '../../lib/auth';
import { posterSources } from '../../lib/image-variants';
import { listProjects } from '../../lib/projects';
import { eventSharePayload, eventShareUrl } from '../../lib/share';
import { CLUB } from '../data/club';
import { useAsync } from '../lib/useAsync';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';

function errorText(error: ApiError): string {
  switch (error.error) {
    case 'event_not_found':
      return 'That event does not exist.';
    case 'event_closed':
      return 'Registration for this event is closed.';
    case 'already_registered':
      return 'You are already registered for this event.';
    case 'answers_invalid':
      return 'Please answer the required questions (500 characters max each).';
    case 'reg_number_required':
      return 'Enter your register number.';
    case 'name_required':
      return 'Enter your full name.';
    case 'unauthenticated':
      return 'Sign in to register for events.';
    case 'rate_limited':
      return 'Too many attempts from this connection. Wait a few minutes.';
    case 'network_error':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

function statusCopy(status: RegistrationStatus | null): string {
  if (status === 'registered') return 'You are registered.';
  if (status === 'waitlisted') return 'You are on the waitlist.';
  if (status === 'cancelled') return 'Your registration was cancelled.';
  return '';
}

function calendarInput(event: EventDetail): IcsEvent {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    venue: event.venue,
    url: eventShareUrl(event.id, window.location.origin),
  };
}

export default function EventDetailApp({ params }: { params?: { id?: string } | null }) {
  const id = params?.id ?? '';
  const { user } = useAuth();
  const navigate = useNavigate();
  const { openApp, alertUser } = useWindows();
  const { data, error, loading, reload } = useAsync(
    () => (id ? getEvent(id) : Promise.reject(new ApiError(404, 'event_not_found'))),
    [id],
  );
  const { data: mine } = useAsync(
    () => (id && user ? myRegistration(id) : Promise.resolve({ registration: null })),
    [id, user],
  );
  const { data: projectData } = useAsync(listProjects, []);

  // A local copy lets a post-action refetch update seats and status without
  // flipping useAsync back to its loading state (which would blank the sheet
  // mid-receipt). Keyed by id so opening another event never shows a stale one.
  const [freshEvent, setFreshEvent] = useState<{ id: string; event: EventDetail } | null>(null);
  const event: EventDetail | undefined =
    freshEvent && freshEvent.id === id ? freshEvent.event : data?.event;

  const [status, setStatus] = useState<RegistrationStatus | null>(null);
  const [name, setName] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  // Every refetch gets a sequence number so a slow register response cannot
  // overwrite the newer cancel response (or another event opened in place).
  const refreshSeq = useRef(0);

  // The detail window is reused when another event is opened, so a receipt
  // from the previous sheet must not follow it across.
  useEffect(() => {
    refreshSeq.current += 1;
    setStatus(null);
    setNotice('');
    setFormError('');
  }, [id]);

  // A guest may become a member while this window is open. Clear the guest
  // receipt and prefill from the new identity; the registration fetch below
  // then decides which controls are correct for that account.
  useEffect(() => {
    refreshSeq.current += 1;
    setStatus(null);
    setNotice('');
    setFormError('');
    setName(user?.name ?? '');
    setRegNumber(user?.reg_number ?? '');
    setPhone(user?.mobile ?? '');
  }, [user]);

  useEffect(() => {
    if (mine?.registration) setStatus(mine.registration.status);
  }, [mine]);

  // The event payload already carries this session's registration. Apply it
  // as soon as the event loads so a failed /my-registration call cannot show
  // the sign-up form to someone who is already registered. A null `mine` is
  // never applied: it is also what guests get, and the local "cancelled"
  // receipt must survive a refetch.
  useEffect(() => {
    if (!user || !event?.mine) return;
    setStatus(event.mine.status);
  }, [event, user]);

  // A background fetch replaces the event object once, so switching back to
  // a previously refreshed event still shows the newest server data.
  useEffect(() => {
    setFreshEvent(null);
  }, [data]);

  useEffect(() => {
    setPosterFailed(false);
  }, [event?.id, event?.poster_url]);

  const refreshEvent = async () => {
    if (!id) return;
    const seq = ++refreshSeq.current;
    try {
      const next = await getEvent(id);
      // Ignore a response that lost the race with a later action (or a new
      // event): the newest request owns the sheet.
      if (seq !== refreshSeq.current) return;
      setFreshEvent({ id, event: next.event });
    } catch {
      // Keep the sheet and the registration receipt on screen; the action
      // already succeeded and a failed refresh is not worth blanking them.
    }
  };

  const openLogin = () => {
    openApp('login');
    navigate('/login');
  };

  const openProject = (projectId: string) => {
    openApp('projectDetail', { params: { id: projectId } });
    navigate(`/projects/${encodeURIComponent(projectId)}`);
  };

  const submit = async (formEvent: FormEvent<HTMLFormElement>) => {
    formEvent.preventDefault();
    setFormError('');
    setNotice('');
    if (!event) return;

    if (!name.trim()) return setFormError('Enter your full name.');
    if (!regNumber.trim()) return setFormError('Enter your register number.');
    if (!phone.trim()) return setFormError('Enter your phone number.');
    if (!user && !contactEmail.trim()) return setFormError('Enter your email.');
    for (const question of event.questions) {
      if (question.required && !(answers[question.id] ?? '').trim()) {
        return setFormError(`Answer: ${question.label}`);
      }
    }

    setBusy(true);
    try {
      const result = await registerForEvent(id, {
        name: name.trim(),
        reg_number: regNumber.trim(),
        phone: phone.trim(),
        ...(user ? {} : { email: contactEmail.trim() }),
        answers,
      });
      setStatus(result.status);
      setNotice(
        `${statusCopy(result.status)} ${
          result.account_prompt
            ? 'Create an account to manage this registration later.'
            : ''
        }`.trim(),
      );
      // Seats and the server's `mine` both changed with this registration.
      void refreshEvent();
    } catch (err) {
      setFormError(err instanceof ApiError ? errorText(err) : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirmCancel = () => {
    alertUser({
      title: 'Cancel registration',
      text: `Cancel your ${status === 'waitlisted' ? 'waitlist place' : 'seat'} for ${event?.title ?? 'this event'}?`,
      icon: 'help',
      buttons: [
        { label: 'Yes, cancel', value: 'yes' },
        { label: 'No', value: 'no' },
      ],
      onAction: (value: string) => {
        if (value !== 'yes') return;
        setBusy(true);
        cancelRegistration(id)
          .then(() => {
            setStatus('cancelled');
            setNotice('Registration cancelled.');
            // Release the seat on screen too, without erasing the receipt.
            void refreshEvent();
          })
          .catch((err: unknown) => {
            setFormError(err instanceof ApiError ? errorText(err) : 'Could not cancel. Try again.');
          })
          .finally(() => setBusy(false));
      },
    });
  };

  const downloadCalendar = () => {
    if (!event) return;
    try {
      const content = buildIcs(calendarInput(event));
      if (typeof URL.createObjectURL !== 'function') {
        setFormError('Calendar downloads are not supported in this browser.');
        return;
      }
      const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = icsFilename(event.title, event.starts_at);
        document.body.appendChild(link);
        try {
          link.click();
        } finally {
          link.remove();
        }
      } finally {
        // Defer so Firefox/Safari can start the download before the URL dies.
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }
    } catch {
      setFormError('This event does not have complete dates for a calendar file.');
    }
  };

  const share = async () => {
    if (!event) return;
    const url = eventShareUrl(event.id, window.location.origin);
    try {
      if (navigator.share) {
        await navigator.share(eventSharePayload(event.title, url));
        return;
      }
      await navigator.clipboard.writeText(url);
      setNotice('Link copied.');
    } catch {
      setNotice('Could not share. Copy the address bar URL instead.');
    }
  };

  if (loading) {
    return <div className="event"><p className="event__state">Loading event…</p></div>;
  }

  if (error || !event) {
    return (
      <div className="event">
        <div className="event__state">
          <Icon name="error" size={32} />
          <p>{error instanceof ApiError ? errorText(error) : 'Could not load this event.'}</p>
          <Button onClick={reload}>Retry</Button>
        </div>
      </div>
    );
  }

  const ended = Date.parse(event.ends_at) <= Date.now();
  const active = status === 'registered' || status === 'waitlisted';
  const canRegister = event.registration_open && !ended && !active;
  const poster = posterSources(event.poster_url, event.poster_variants);
  const related = (projectData?.projects ?? []).filter(
    (project) => project.event_id === event.id,
  );

  return (
    <div className="event">
      <div className="event__body">
        <header className="event__head">
          <p className="event__kicker">
            <Icon name="text" size={16} /> Event sheet
          </p>
          <h1>{event.title}</h1>
          <p className="event__when">
            {formatEventDate(event.starts_at)}
            {formatEventTimeRange(event.starts_at, event.ends_at)
              ? ` · ${formatEventTimeRange(event.starts_at, event.ends_at)}`
              : ''}
            {event.venue ? ` · ${event.venue}` : ''}
          </p>
        </header>

        <div className="event__grid">
          <div className="event__main">
            {poster && (
              <img
                className="event__poster"
                src={posterFailed ? event.poster_url ?? poster.src : poster.src}
                srcSet={posterFailed ? undefined : poster.srcSet}
                sizes="(max-width: 700px) 90vw, 560px"
                alt={`${event.title} poster`}
                onError={() => setPosterFailed(true)}
              />
            )}
            <p className="event__copy">{event.description}</p>
          </div>

          <aside className="event__side">
            <dl className="event__facts">
              <div>
                <dt>Starts</dt>
                <dd>{formatEventDateTime(event.starts_at)}</dd>
              </div>
              <div>
                <dt>Ends</dt>
                <dd>{formatEventDateTime(event.ends_at)}</dd>
              </div>
              <div>
                <dt>Registration</dt>
                <dd>
                  {event.registration_open
                    ? `Open until ${formatEventDateTime(event.reg_closes_at)}`
                    : 'Closed'}
                </dd>
              </div>
              {event.capacity !== null && (
                <div>
                  <dt>Seats</dt>
                  <dd>
                    {event.spots_left !== null ? `${event.spots_left} left` : `${event.capacity} total`}
                  </dd>
                </div>
              )}
              <div>
                <dt>Status</dt>
                <dd>
                  {status === 'registered'
                    ? 'Registered'
                    : status === 'waitlisted'
                      ? 'Waitlisted'
                      : event.registration_open && !ended
                        ? 'Open'
                        : 'Closed'}
                </dd>
              </div>
            </dl>

            {(notice || formError) && (
              <p className={`event__message ${formError ? 'event__message--error' : ''}`} role="status">
                {formError || notice}
              </p>
            )}

            {active ? (
              <div className="event__panel">
                <p className="event__panel-title">{statusCopy(status)}</p>
                {status === 'registered' && event.capacity !== null && (
                  <p className="event__hint">Your seat is held. Cancel below to release it.</p>
                )}
                <Button onClick={() => void share()}>Share event</Button>
                {user ? (
                  <Button onClick={confirmCancel} disabled={busy}>
                    {busy ? 'Working…' : 'Cancel registration'}
                  </Button>
                ) : (
                  <p className="event__hint">
                    Guest registration cannot be cancelled from here. Contact the organizers at{' '}
                    <a href={`mailto:${CLUB.email}`}>{CLUB.email}</a>.
                  </p>
                )}
              </div>
            ) : canRegister ? (
              <form className="event__panel" onSubmit={submit} noValidate aria-busy={busy}>
                <p className="event__panel-title">
                  {user ? 'Register your seat' : 'Register as a guest'}
                </p>

                {!user && (
                  <p className="event__hint">
                    Have an account?{' '}
                    <button type="button" className="auth-dialog__link" onClick={openLogin}>
                      Sign in
                    </button>{' '}
                    to manage this registration later.
                  </p>
                )}

                <div className="field98">
                  <label htmlFor="event-name">Full name</label>
                  <input
                    id="event-name"
                    className="input98"
                    autoComplete="name"
                    required
                    disabled={busy}
                    value={name}
                    onChange={(changeEvent) => setName(changeEvent.target.value)}
                  />
                </div>
                <div className="field98">
                  <label htmlFor="event-reg">Register number</label>
                  <input
                    id="event-reg"
                    className="input98"
                    required
                    disabled={busy}
                    value={regNumber}
                    onChange={(changeEvent) => setRegNumber(changeEvent.target.value.toUpperCase())}
                  />
                </div>
                <div className="field98">
                  <label htmlFor="event-phone">Phone number</label>
                  <input
                    id="event-phone"
                    className="input98"
                    type="tel"
                    autoComplete="tel"
                    required
                    disabled={busy}
                    value={phone}
                    onChange={(changeEvent) => setPhone(changeEvent.target.value)}
                  />
                </div>
                {!user && (
                  <div className="field98">
                    <label htmlFor="event-email">Email</label>
                    <input
                      id="event-email"
                      className="input98"
                      type="email"
                      autoComplete="email"
                      required
                      disabled={busy}
                      value={contactEmail}
                      onChange={(changeEvent) => setContactEmail(changeEvent.target.value)}
                    />
                  </div>
                )}

                {event.questions.map((question) => (
                  <div className="field98" key={question.id}>
                    <label htmlFor={`event-q-${question.id}`}>
                      {question.label}
                      {question.required ? ' *' : ''}
                    </label>
                    <textarea
                      id={`event-q-${question.id}`}
                      className="input98 event__textarea"
                      required={question.required}
                      maxLength={question.maxLength}
                      disabled={busy}
                      value={answers[question.id] ?? ''}
                      onChange={(changeEvent) =>
                        setAnswers((current) => ({ ...current, [question.id]: changeEvent.target.value }))
                      }
                    />
                  </div>
                ))}

                <Button type="submit" className="btn98--default" disabled={busy}>
                  {busy ? 'Registering…' : event.capacity !== null && event.spots_left === 0 ? 'Join waitlist' : 'Register'}
                </Button>
              </form>
            ) : (
              <div className="event__panel">
                <p className="event__panel-title">{ended ? 'This event has ended.' : 'Registration is closed.'}</p>
                <p className="event__hint">The event sheet stays available for reference.</p>
              </div>
            )}

            {eventCalendarReady(event) && (
              <section className="event__panel" aria-label="Add to calendar">
                <p className="event__panel-title">Add to calendar</p>
                <Button onClick={downloadCalendar}>Download .ics</Button>
                <a
                  className="btn98"
                  href={googleCalendarUrl(calendarInput(event))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Calendar
                </a>
              </section>
            )}
          </aside>
        </div>

        {related.length > 0 && (
          <section className="event__related" aria-label="Related projects">
            <h2>Related projects</h2>
            <ul>
              {related.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    className="btn98 event__related-item"
                    onClick={() => openProject(project.id)}
                  >
                    <span>{project.title}</span>
                    <span>{project.author.trim() || 'Project'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="event__status">
        <span>{event.title}</span>
        <span>{status ? statusCopy(status) : 'Event sheet'}</span>
      </div>
    </div>
  );
}
