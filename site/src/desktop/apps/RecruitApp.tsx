import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { loadSiteState } from '../../lib/site';
import {
  ELIGIBLE_YEARS,
  MIN_ANSWER_LENGTH,
  RecruitmentApiError,
  applicationStatusCopy,
  lookupStatus,
  normalizePhone,
  submitApplication,
  validateApplication,
} from '../../lib/recruitment';
import type {
  ApplicationErrors,
  ApplicationInput,
  ApplicationRecord,
  ApplicationStatus,
} from '../../lib/recruitment';
import { Icon } from '../os/icons';
import { Button, Tabs } from '../os/ui';
import { useOptionalWindows } from '../os/WindowManager';

const EMPTY_FORM: ApplicationInput = {
  name: '',
  email: '',
  reg_number: '',
  phone: '',
  year: '',
  branch: '',
  why_join: '',
  contribute: '',
  time_commitment: '',
  remarks: '',
};

const DRAFT_KEY = 'nsdc.recruitDraft.v1';
const DRAFT_SAVE_DELAY = 250;

type RecruitTab = 'apply' | 'status';

interface RecruitDraft {
  form: ApplicationInput;
  tab: RecruitTab;
}

function hasDraftContent(form: ApplicationInput): boolean {
  return (Object.keys(EMPTY_FORM) as Array<keyof ApplicationInput>).some((key) => {
    const value = form[key];
    return typeof value === 'string' && value.trim().length > 0;
  });
}

function readDraft(): RecruitDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as { form?: unknown; tab?: unknown };
    if (!record.form || typeof record.form !== 'object') return null;
    const source = record.form as Record<string, unknown>;
    const form: ApplicationInput = { ...EMPTY_FORM };
    for (const key of Object.keys(EMPTY_FORM) as Array<keyof ApplicationInput>) {
      const value = source[key];
      if (typeof value === 'string') {
        (form as Record<keyof ApplicationInput, string | undefined>)[key] = value;
      }
    }
    if (!hasDraftContent(form)) return null;
    return { form, tab: record.tab === 'status' ? 'status' : 'apply' };
  } catch {
    return null;
  }
}

function writeDraft(draft: RecruitDraft) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Remembering a draft is optional; private mode and quota errors are fine.
  }
}

function clearSavedDraft() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage failures.
  }
}

function submitError(error: unknown): string {
  if (!(error instanceof RecruitmentApiError)) return 'Something went wrong. Please try again.';
  switch (error.error) {
    case 'already_applied':
      return 'You have already applied with these details. Check the status tab.';
    case 'rate_limited':
      return 'Too many submissions from this connection. Wait a few minutes, then try again.';
    case 'recruitment_closed':
      return 'Recruitment closed while you were applying. Your form was not submitted.';
    case 'invalid_email':
      return 'Use your @bl.students.amrita.edu college email.';
    case 'invalid_phone':
      return 'Enter a phone number with 10 to 15 digits.';
    case 'invalid_year':
      return 'Select your year of study: 1st, 2nd or 3rd year.';
    case 'invalid_name':
      return 'Enter your full name.';
    case 'invalid_reg_number':
      return 'Enter your register ID.';
    case 'network_error':
      return 'Could not reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} className="field98__error" role="alert">
      {message}
    </span>
  );
}

export default function RecruitApp({ windowId }: { windowId?: string } = {}) {
  const [restoredDraft] = useState<RecruitDraft | null>(() => readDraft());
  const [tab, setTab] = useState<RecruitTab>(restoredDraft?.tab ?? 'apply');
  const [draftNotice, setDraftNotice] = useState(Boolean(restoredDraft));
  const [open, setOpen] = useState<boolean | null>(null);
  const [form, setForm] = useState<ApplicationInput>(restoredDraft?.form ?? EMPTY_FORM);
  const [errors, setErrors] = useState<ApplicationErrors>({});
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ status: ApplicationStatus } | null>(null);
  const [busy, setBusy] = useState(false);

  const [statusEmail, setStatusEmail] = useState('');
  const [statusReg, setStatusReg] = useState('');
  const [record, setRecord] = useState<ApplicationRecord | null>(null);
  const [statusError, setStatusError] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);

  const windows = useOptionalWindows();
  const registerCloseGuard = windows?.registerCloseGuard;

  const latestDraftRef = useRef({ form, tab });
  const draftTimerRef = useRef<number | null>(null);
  const skipInitialSaveRef = useRef(true);
  const discardedRef = useRef(false);
  const mountedRef = useRef(true);
  const submitSessionRef = useRef(0);
  const dirty = hasDraftContent(form);

  useEffect(() => {
    let active = true;
    void loadSiteState().then((state) => {
      if (active) setOpen(state.recruitment_open);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!registerCloseGuard || !windowId) return;
    return registerCloseGuard(windowId, () => !dirty, {
      onDiscard: () => {
        discardedRef.current = true;
        submitSessionRef.current += 1;
        if (draftTimerRef.current !== null) {
          window.clearTimeout(draftTimerRef.current);
          draftTimerRef.current = null;
        }
        latestDraftRef.current = { form: EMPTY_FORM, tab: 'apply' };
        clearSavedDraft();
      },
    });
  }, [dirty, registerCloseGuard, windowId]);

  useEffect(() => {
    latestDraftRef.current = { form, tab };
    if (skipInitialSaveRef.current) {
      skipInitialSaveRef.current = false;
      return;
    }
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (!hasDraftContent(form)) {
      clearSavedDraft();
      return;
    }
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      if (discardedRef.current) return;
      writeDraft({ form, tab });
    }, DRAFT_SAVE_DELAY);
  }, [form, tab]);

  useEffect(() => {
    mountedRef.current = true;
    const flushDraft = () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      if (discardedRef.current) return;
      const latest = latestDraftRef.current;
      if (hasDraftContent(latest.form)) writeDraft(latest);
    };
    const onPageHide = () => flushDraft();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushDraft();
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushDraft();
    };
  }, []);

  const discardDraft = () => {
    submitSessionRef.current += 1;
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    latestDraftRef.current = { form: EMPTY_FORM, tab: 'apply' };
    clearSavedDraft();
    setForm(EMPTY_FORM);
    setTab('apply');
    setDraftNotice(false);
    setErrors({});
    setError('');
  };

  const setValue = (field: keyof ApplicationInput, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setError('');
    setDraftNotice(false);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setReceipt(null);
    const found = validateApplication(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const submitToken = submitSessionRef.current;
    setBusy(true);
    try {
      const result = await submitApplication({
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        reg_number: form.reg_number.trim(),
        phone: normalizePhone(form.phone),
        branch: form.branch.trim(),
        why_join: form.why_join.trim(),
        contribute: form.contribute.trim(),
        time_commitment: form.time_commitment.trim(),
        remarks: form.remarks?.trim() || undefined,
      });
      if (!mountedRef.current || submitSessionRef.current !== submitToken) return;
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      clearSavedDraft();
      latestDraftRef.current = { form: EMPTY_FORM, tab };
      setDraftNotice(false);
      setStatusEmail(form.email.trim());
      setStatusReg(form.reg_number.trim());
      setReceipt({ status: result.status });
      setForm(EMPTY_FORM);
    } catch (err) {
      if (!mountedRef.current || submitSessionRef.current !== submitToken) return;
      setError(submitError(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  const checkStatus = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusError('');
    setRecord(null);
    if (!statusEmail.trim() || !statusReg.trim()) {
      setStatusError('Enter the email and register number you applied with.');
      return;
    }
    setStatusBusy(true);
    try {
      const result = await lookupStatus(statusEmail.trim(), statusReg.trim());
      setRecord(result.application);
    } catch (err) {
      setStatusError(
        err instanceof RecruitmentApiError && err.error === 'not_found'
          ? 'No application found for those details.'
          : err instanceof RecruitmentApiError && err.error === 'network_error'
            ? 'Could not reach the server. Check your connection and try again.'
            : 'Could not look up that application. Try again.',
      );
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="recruit">
      <div className="recruit__body">
        <header className="recruit__head">
          <Icon name="mail" size={32} />
          <div>
            <h1>Join NSDC</h1>
            <p>
              {open === null
                ? 'Checking recruitment status…'
                : open
                  ? 'Recruitment is open. Applications are reviewed by the office bearers.'
                  : 'Recruitment is closed. You can still check an application you already sent.'}
            </p>
          </div>
        </header>

        {draftNotice && (
          <div className="recruit__notice" role="status">
            <span>Continue your draft?</span>{' '}
            <Button onClick={discardDraft}>Discard</Button>
          </div>
        )}

        <Tabs
          tabs={[
            { id: 'apply', label: 'Apply' },
            { id: 'status', label: 'Check status' },
          ]}
          active={tab}
          onSelect={(next) => setTab(next as RecruitTab)}
          idBase="recruit-tab"
        />

        {tab === 'apply' && (
          <div id="recruit-tab-apply-panel" role="tabpanel" aria-labelledby="recruit-tab-apply">
            {open === false ? (
              <p className="recruit__notice">
                The application form opens when recruitment opens. Use Check status to see an
                application you already sent.
              </p>
            ) : receipt ? (
              <div className="recruit__receipt">
                <p className="recruit__receipt-title">
                  {applicationStatusCopy(receipt.status).label}
                </p>
                <p>{applicationStatusCopy(receipt.status).body}</p>
                <Button
                  className="btn98--default"
                  onClick={() => {
                    setReceipt(null);
                    setTab('status');
                    setStatusEmail(form.email);
                    setStatusReg(form.reg_number);
                  }}
                >
                  Check status
                </Button>
              </div>
            ) : (
              <form className="recruit__form" onSubmit={submit} noValidate aria-busy={busy}>
                <p className="recruit__legend">About you</p>

                {(
                  [
                    ['name', 'Full name', 'name', 'text'],
                    ['email', 'College email', 'email', 'email'],
                    ['reg_number', 'Register number', 'off', 'text'],
                    ['phone', 'Phone', 'tel', 'tel'],
                    ['branch', 'Branch', 'off', 'text'],
                  ] as const
                ).map(([field, label, autoComplete, type]) => (
                  <div className="field98" key={field}>
                    <label htmlFor={`recruit-${field}`}>{label}</label>
                    <input
                      id={`recruit-${field}`}
                      className="input98"
                      type={type}
                      autoComplete={autoComplete}
                      required
                      disabled={busy}
                      aria-invalid={Boolean(errors[field])}
                      aria-describedby={errors[field] ? `recruit-${field}-error` : undefined}
                      value={form[field]}
                      onChange={(event) => setValue(field, event.target.value)}
                    />
                    <FieldError id={`recruit-${field}-error`} message={errors[field]} />
                  </div>
                ))}

                <div className="field98">
                  <label htmlFor="recruit-year">Year of study</label>
                  <select
                    id="recruit-year"
                    className="select98"
                    required
                    disabled={busy}
                    aria-invalid={Boolean(errors.year)}
                    value={form.year}
                    onChange={(event) => setValue('year', event.target.value)}
                  >
                    <option value="">Select…</option>
                    {ELIGIBLE_YEARS.map((year) => (
                      <option key={year.value} value={year.value}>
                        {year.label}
                      </option>
                    ))}
                  </select>
                  <FieldError id="recruit-year-error" message={errors.year} />
                </div>

                <p className="recruit__legend">Your answers</p>

                {(
                  [
                    ['why_join', 'Why do you want to join?'],
                    ['contribute', 'What can you contribute?'],
                    ['time_commitment', 'How much time can you commit?'],
                  ] as const
                ).map(([field, label]) => (
                  <div className="field98" key={field}>
                    <label htmlFor={`recruit-${field}`}>{label}</label>
                    <textarea
                      id={`recruit-${field}`}
                      className="input98 recruit__textarea"
                      required
                      disabled={busy}
                      aria-invalid={Boolean(errors[field])}
                      aria-describedby={
                        errors[field] ? `recruit-${field}-error` : `recruit-${field}-hint`
                      }
                      value={form[field]}
                      onChange={(event) => setValue(field, event.target.value)}
                    />
                    <span id={`recruit-${field}-hint`} className="field98__hint">
                      {field === 'time_commitment'
                        ? 'e.g. two evenings a month'
                        : `At least ${MIN_ANSWER_LENGTH} characters.`}
                    </span>
                    <FieldError id={`recruit-${field}-error`} message={errors[field]} />
                  </div>
                ))}

                <div className="field98">
                  <label htmlFor="recruit-remarks">Anything else? (optional)</label>
                  <textarea
                    id="recruit-remarks"
                    className="input98 recruit__textarea"
                    disabled={busy}
                    value={form.remarks ?? ''}
                    onChange={(event) => setValue('remarks', event.target.value)}
                  />
                </div>

                {error && (
                  <p className="field98__error" role="alert">
                    {error}
                  </p>
                )}

                <Button type="submit" className="btn98--default" disabled={busy}>
                  {busy ? 'Sending…' : 'Send application'}
                </Button>
              </form>
            )}
          </div>
        )}

        {tab === 'status' && (
          <div id="recruit-tab-status-panel" role="tabpanel" aria-labelledby="recruit-tab-status">
            <form className="recruit__form recruit__form--status" onSubmit={checkStatus} noValidate>
              <p className="recruit__legend">Look up your application</p>
              <div className="field98">
                <label htmlFor="status-email">College email</label>
                <input
                  id="status-email"
                  className="input98"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={statusBusy}
                  value={statusEmail}
                  onChange={(event) => {
                    setStatusEmail(event.target.value);
                    setStatusError('');
                    setRecord(null);
                  }}
                />
              </div>
              <div className="field98">
                <label htmlFor="status-reg">Register number</label>
                <input
                  id="status-reg"
                  className="input98"
                  required
                  disabled={statusBusy}
                  value={statusReg}
                  onChange={(event) => {
                    setStatusReg(event.target.value);
                    setStatusError('');
                    setRecord(null);
                  }}
                />
              </div>
              <Button type="submit" className="btn98--default" disabled={statusBusy}>
                {statusBusy ? 'Checking…' : 'Check status'}
              </Button>

              {statusError && (
                <p className="field98__error" role="alert">
                  {statusError}
                </p>
              )}
              {record && (
                <div className="recruit__receipt" role="status">
                  <p className="recruit__receipt-title">
                    {applicationStatusCopy(record.status).label}
                  </p>
                  <p>{applicationStatusCopy(record.status).body}</p>
                  <p className="field98__hint">
                    Submitted {new Date(record.created_at).toLocaleDateString()} ·{' '}
                    {record.decided_at
                      ? `Decided ${new Date(record.decided_at).toLocaleDateString()}`
                      : 'No decision yet'}
                  </p>
                </div>
              )}
            </form>
          </div>
        )}
      </div>
      <div className="recruit__status">
        <span>{open === null ? 'Checking…' : open ? 'Recruitment open' : 'Recruitment closed'}</span>
        <span>Join NSDC</span>
      </div>
    </div>
  );
}
