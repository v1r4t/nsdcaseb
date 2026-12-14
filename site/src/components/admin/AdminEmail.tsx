import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeEmailTest,
  getAuditLog,
  getOutbox,
  listAdminEvents,
  retryOutbox,
  sendBroadcast,
  sendTestEmail,
  uploadBroadcastImage,
} from '../../lib/admin';
import type {
  AdminEventSummary,
  AuditEntry,
  EmailTestResult,
  OutboxEntry,
  OutboxKind,
  OutboxStatus,
} from '../../lib/admin';
import { EmailImageError, compressEmailImage } from '../../lib/email-image';
import RichTextEditor from './RichTextEditor';
import { errText, fmtDateTime } from './AdminOverview';
import type { PanelProps } from './AdminOverview';
import {
  addUpload,
  cancelUpload,
  removeUpload,
  retryUpload,
  updateUpload,
  uploadErrorMessage,
} from './upload-state';
import type { UploadRow } from './upload-state';

const KIND_LABELS: Record<OutboxKind, string> = {
  verification: 'Verification',
  password_reset: 'Password reset',
  waitlist: 'Waitlist',
  recruitment_decision: 'Recruitment decision',
  broadcast: 'Broadcast',
  test: 'Delivery test',
  registration_confirmation: 'Registration confirmation',
  event_reminder: 'Event reminder',
  other: 'Other',
};

const KIND_OPTIONS = Object.keys(KIND_LABELS) as OutboxKind[];

/**
 * Mirrors the worker's retry policy: retired kinds and non-policy sends can
 * never be requeued, so the Retry action is not offered for them.
 */
const RETRYABLE_KINDS: ReadonlySet<OutboxKind> = new Set([
  'verification',
  'waitlist',
  'broadcast',
  'recruitment_decision',
]);

/** Read-only summary of the mail policy surfaced next to the outbox. */
const SEND_ON = [
  'Verification',
  'Password reset',
  'Waitlist join',
  'Waitlist promotion',
  'Recruitment decision',
  'Broadcast',
  'Delivery test',
];
const SEND_OFF = ['Welcome', 'Registration confirmation', 'Event reminder'];

function kindLabel(kind: OutboxKind | undefined): string {
  return kind ? KIND_LABELS[kind] ?? kind : 'Other';
}

interface BroadcastSnapshot {
  aud: 'all' | 'event';
  audEvent: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  imageAlt: string;
}

interface EmailUploadJob {
  file: File;
  /** Composer payload captured when this upload attempt started. */
  snapshot: BroadcastSnapshot;
  controller: AbortController | null;
}

function isBroadcastSnapshotValid(snapshot: BroadcastSnapshot): boolean {
  return snapshot.subject.trim().length > 0 && snapshot.bodyText.trim().length > 0;
}

function emailUploadStatusText(row: UploadRow): string {
  switch (row.status) {
    case 'queued':
      return 'Queued';
    case 'uploading':
      return row.progress === null ? 'Uploading…' : `Uploading ${row.progress}%`;
    case 'processing':
      return 'Processing image…';
    case 'done':
      return 'Done';
    case 'failed':
      return 'Failed';
  }
}

export default function AdminEmail({ busy, setBusy, notify }: PanelProps) {
  const [events, setEvents] = useState<AdminEventSummary[]>([]);
  const [outboxStatus, setOutboxStatus] = useState<OutboxStatus>('pending');
  const [outboxKind, setOutboxKind] = useState<'all' | OutboxKind>('all');
  const [outbox, setOutbox] = useState<OutboxEntry[]>([]);
  const [aud, setAud] = useState<'all' | 'event'>('all');
  const [audEvent, setAudEvent] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [editorReset, setEditorReset] = useState(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageAlt, setImageAlt] = useState('');
  const [uploading, setUploading] = useState(false);
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [testResult, setTestResult] = useState<EmailTestResult | null>(null);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const uploadJobs = useRef(new Map<string, EmailUploadJob>());
  const uploadSeq = useRef(0);
  const composerRef = useRef({
    aud: 'all' as 'all' | 'event',
    audEvent: '',
    subject: '',
    bodyHtml: '',
    bodyText: '',
    imageAlt: '',
    imageFile: null as File | null,
  });
  composerRef.current = { aud, audEvent, subject, bodyHtml, bodyText, imageAlt, imageFile };

  const refreshOutbox = useCallback(
    async (status: OutboxStatus, kind: 'all' | OutboxKind): Promise<void> => {
      try {
        const r = await getOutbox(status, kind === 'all' ? undefined : kind);
        setOutbox(r.outbox);
      } catch (err) {
        notify(errText(err));
      }
    },
    [notify],
  );

  useEffect(() => {
    listAdminEvents()
      .then((r) => setEvents(r.events))
      .catch(() => {});
    getAuditLog()
      .then((r) => setAudit(r.entries))
      .catch((err: unknown) => notify(errText(err)));
  }, [notify]);

  useEffect(() => {
    void refreshOutbox(outboxStatus, outboxKind);
  }, [outboxStatus, outboxKind, refreshOutbox]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    const jobs = uploadJobs.current;
    return () => {
      let active = false;
      for (const job of jobs.values()) {
        if (job.controller) {
          job.controller.abort();
          active = true;
        }
      }
      jobs.clear();
      if (active) setBusy(false);
    };
  }, [setBusy]);

  /** Failed rows belong to a specific image/draft; clear them when either changes. */
  function dismissFailedEmailUploads(): void {
    setUploads((prev) => {
      const kept: UploadRow[] = [];
      for (const row of prev) {
        if (row.status === 'failed') {
          uploadJobs.current.delete(row.id);
        } else {
          kept.push(row);
        }
      }
      return kept.length === prev.length ? prev : kept;
    });
  }

  async function broadcast(retry?: { id: string; job: EmailUploadJob }): Promise<void> {
    const snapshot: BroadcastSnapshot = retry
      ? retry.job.snapshot
      : { aud, audEvent, subject, bodyHtml, bodyText, imageAlt };
    if (retry && !isBroadcastSnapshotValid(snapshot)) {
      uploadJobs.current.delete(retry.id);
      setUploads((prev) => removeUpload(prev, retry.id));
      return;
    }
    const sourceFile = retry ? retry.job.file : imageFile;
    setBusy(true);
    try {
      // The image is optional: compress + upload first, then queue. Any
      // failure here aborts before a single mail is enqueued.
      let imageUrl: string | null = null;
      if (sourceFile) {
        const id = retry ? retry.id : `email-${++uploadSeq.current}`;
        const job: EmailUploadJob = retry
          ? retry.job
          : { file: sourceFile, snapshot, controller: null };
        if (!retry) {
          uploadJobs.current.set(id, job);
          setUploads((prev) =>
            addUpload(prev, { id, name: sourceFile.name, size: sourceFile.size }),
          );
        }
        const controller = new AbortController();
        job.controller = controller;
        uploadJobs.current.set(id, job);
        setUploading(true);
        try {
          setUploads((prev) => updateUpload(prev, id, { status: 'processing' }));
          const compressed = await compressEmailImage(sourceFile);
          if (controller.signal.aborted) return;
          setUploads((prev) => updateUpload(prev, id, { status: 'uploading', progress: null }));
          const uploaded = await uploadBroadcastImage(
            new File([compressed], 'broadcast.jpg', { type: 'image/jpeg' }),
            {
              signal: controller.signal,
              onProgress: (percent) => {
                if (controller.signal.aborted) return;
                setUploads((prev) => updateUpload(prev, id, { status: 'uploading', progress: percent }));
              },
              onUploaded: () => {
                if (controller.signal.aborted) return;
                setUploads((prev) => updateUpload(prev, id, { status: 'processing' }));
              },
            },
          );
          if (controller.signal.aborted) return;
          imageUrl = uploaded.url;
          setUploads((prev) => updateUpload(prev, id, { status: 'done' }));
          uploadJobs.current.delete(id);
        } catch (err) {
          if (controller.signal.aborted) return;
          const message = uploadErrorMessage(err);
          setUploads((prev) => updateUpload(prev, id, { status: 'failed', error: message }));
          notify(message);
          return;
        } finally {
          job.controller = null;
          setUploading(false);
        }
      }
      const r = await sendBroadcast({
        audience: snapshot.aud,
        event_id: snapshot.audEvent || undefined,
        subject: snapshot.subject,
        body_html: snapshot.bodyHtml,
        body_text: snapshot.bodyText,
        image_url: imageUrl,
        image_alt: imageUrl ? snapshot.imageAlt.trim() || null : null,
      });
      notify(`Queued ${r.queued} email(s). The scheduled sweep delivers them within 15 minutes.`);
      dismissFailedEmailUploads();
      const live = composerRef.current;
      const draftMatchesSnapshot =
        live.aud === snapshot.aud &&
        live.audEvent === snapshot.audEvent &&
        live.subject === snapshot.subject &&
        live.bodyHtml === snapshot.bodyHtml &&
        live.bodyText === snapshot.bodyText &&
        live.imageAlt === snapshot.imageAlt &&
        live.imageFile === sourceFile;
      if (draftMatchesSnapshot) {
        setSubject('');
        setBodyHtml('');
        setBodyText('');
        setEditorReset((n) => n + 1);
        setImageFile(null);
        setImageAlt('');
      }
      await refreshOutbox(outboxStatus, outboxKind);
    } catch (err) {
      notify(err instanceof EmailImageError ? err.message : errText(err));
    } finally {
      setBusy(false);
    }
  }

  function retryEmailUpload(id: string): void {
    if (busy) return;
    const job = uploadJobs.current.get(id);
    if (!job || !isBroadcastSnapshotValid(job.snapshot)) {
      uploadJobs.current.delete(id);
      setUploads((prev) => removeUpload(prev, id));
      return;
    }
    setUploads((prev) => retryUpload(prev, id));
    void broadcast({ id, job });
  }

  function cancelEmailUpload(id: string): void {
    const job = uploadJobs.current.get(id);
    job?.controller?.abort();
    uploadJobs.current.delete(id);
    setUploads((prev) => cancelUpload(prev, id));
  }

  function dismissEmailUpload(id: string): void {
    uploadJobs.current.delete(id);
    setUploads((prev) => removeUpload(prev, id));
  }

  async function testDelivery(): Promise<void> {
    setBusy(true);
    setTestResult(null);
    try {
      setTestResult(await sendTestEmail());
    } catch (err) {
      notify(errText(err));
    } finally {
      setBusy(false);
    }
  }

  async function retry(id: string): Promise<void> {
    setBusy(true);
    try {
      await retryOutbox(id);
      notify('Requeued for delivery.');
      await refreshOutbox(outboxStatus, outboxKind);
    } catch (err) {
      notify(errText(err));
    } finally {
      setBusy(false);
    }
  }

  const testCopy = testResult ? describeEmailTest(testResult) : null;
  const testToneClass =
    testCopy?.tone === 'error'
      ? 'text-seal'
      : testCopy?.tone === 'delivered'
        ? 'text-ink'
        : 'text-quiet';

  return (
    <section aria-label="Email and audit" className="space-y-8">
      {/* One-click delivery probe — proves the Resend key + sender domain. */}
      <div className="border hairline p-4" role="note" aria-label="Delivery test">
        <h2 className="font-display text-xl font-normal tracking-tight text-ink">Delivery test</h2>
        <p className="hint mt-2">
          Send one message to your signed-in admin address to prove this worker can deliver through
          Resend. The result says whether delivery worked, the key is missing, or the provider
          rejected the sender domain.
        </p>
        <button
          type="button"
          className="btn-primary mt-4"
          disabled={busy}
          onClick={() => void testDelivery()}
        >
          Send test email
        </button>
        {testCopy && (
          <p role="status" className={`mt-3 text-sm ${testToneClass}`}>
            {testCopy.text}
          </p>
        )}
      </div>

      <div>
        <h2 className="font-display text-xl font-normal tracking-tight text-ink">Broadcast</h2>
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-6 text-sm text-ink">
            <label>
              <input type="radio" className="accent-seal" checked={aud === 'all'} onChange={() => setAud('all')} /> All members
            </label>
            <label>
              <input type="radio" className="accent-seal" checked={aud === 'event'} onChange={() => setAud('event')} /> Per-event
            </label>
          </div>
          {aud === 'event' && (
            <select aria-label="Broadcast event" value={audEvent} onChange={(e) => setAudEvent(e.target.value)} className="field max-w-xs">
              <option value="">Select event…</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          )}
          <input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="field" maxLength={200} />
          <RichTextEditor
            label="Broadcast message body"
            placeholder="Write the update you want to send…"
            onChange={(value) => {
              setBodyHtml(value.html);
              setBodyText(value.text);
            }}
            resetSignal={editorReset}
            onInvalidLink={notify}
          />

          <div className="border hairline p-3">
            <label className="mono text-quiet" htmlFor="broadcast-image">
              Image (optional)
            </label>
            <input
              id="broadcast-image"
              key={editorReset}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Broadcast image"
              onChange={(e) => {
                dismissFailedEmailUploads();
                setImageFile(e.target.files?.[0] ?? null);
              }}
              className="field mt-2 text-sm file:mr-3 file:rounded-sm file:border-0 file:bg-seal file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-paper"
            />
            <p className="hint">
              JPEG, PNG or WebP up to 10 MB. Resized to 1200px wide and re-encoded as JPEG before upload.
            </p>
            {imagePreview && (
              <img
                src={imagePreview}
                alt={imageAlt.trim() || 'Selected broadcast image preview'}
                className="mt-3 max-h-48 w-auto border hairline"
              />
            )}
            {imageFile && (
              <div className="mt-3 space-y-2">
                <input
                  aria-label="Image description"
                  value={imageAlt}
                  maxLength={200}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Image description (alt text, optional)"
                  className="field"
                />
                <button
                  type="button"
                  className="btn-ghost px-3 py-1.5 text-xs"
                  disabled={busy || uploading}
                  onClick={() => {
                    dismissFailedEmailUploads();
                    setImageFile(null);
                    setImageAlt('');
                  }}
                >
                  Remove image
                </button>
              </div>
            )}
            {uploads.length > 0 && (
              <ul className="mt-3 space-y-2" aria-label="Broadcast image upload status">
                {uploads.map((row) => (
                  <li key={row.id} className="border hairline p-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-mono text-ink" title={row.name}>
                        {row.name}
                      </span>
                      <span
                        role={row.status === 'failed' ? undefined : 'status'}
                        aria-live="polite"
                        className="mono text-quiet"
                      >
                        {emailUploadStatusText(row)}
                      </span>
                    </div>
                    {row.status === 'uploading' && (
                      <progress
                        className="mt-2 h-2 w-full"
                        max={100}
                        value={row.progress ?? undefined}
                        aria-label={`Upload progress for ${row.name}`}
                      />
                    )}
                    {row.error && (
                      <p role="alert" className="error-text mt-1 break-words">
                        {row.error}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(row.status === 'queued' ||
                        row.status === 'uploading' ||
                        row.status === 'processing') && (
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={() => cancelEmailUpload(row.id)}
                        >
                          Cancel
                        </button>
                      )}
                      {row.status === 'failed' && (
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          disabled={busy}
                          onClick={() => retryEmailUpload(row.id)}
                        >
                          Retry
                        </button>
                      )}
                      {(row.status === 'done' || row.status === 'failed') && (
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={() => dismissEmailUpload(row.id)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            className="btn-primary"
            disabled={busy || uploading || !subject.trim() || !bodyText.trim()}
            onClick={() => void broadcast()}
          >
            {uploading ? 'Uploading image…' : 'Queue broadcast'}
          </button>
        </div>
      </div>

      <div className="border-t hairline pt-6">
        <h2 className="font-display text-xl font-normal tracking-tight text-ink">Outbox</h2>

        {/* Read-only policy panel: what the site still sends, and what it does not. */}
        <div className="mt-4 border hairline p-4" role="note" aria-label="What we send">
          <h3 className="font-display text-lg font-normal tracking-tight text-ink">What we send</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mono text-ink">On</p>
              <ul className="mt-2 space-y-1 text-sm text-ink">
                {SEND_ON.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mono text-quiet">Off</p>
              <ul className="mt-2 space-y-1 text-sm text-quiet">
                {SEND_OFF.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="hint mt-3">
            Verification and password reset sent directly by the auth flow go out immediately.
            Bulk verification sent from this console is queued. Welcome is disabled.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="flex gap-2" role="group" aria-label="Status filter">
            {(['pending', 'sent', 'failed'] as OutboxStatus[]).map((s) => (
              <button key={s} type="button" className={s === outboxStatus ? 'btn-primary' : 'btn-ghost'} onClick={() => setOutboxStatus(s)}>
                {s}
              </button>
            ))}
          </div>
          <select
            aria-label="Email type filter"
            value={outboxKind}
            onChange={(e) => setOutboxKind(e.target.value as 'all' | OutboxKind)}
            className="field max-w-xs"
          >
            <option value="all">All types</option>
            {KIND_OPTIONS.map((kind) => (
              <option key={kind} value={kind}>
                {KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </div>
        <ul className="mt-5 space-y-3">
          {outbox.map((o) => (
            <li key={o.id} className="border hairline p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="break-all text-sm text-ink">{o.to_email}</p>
                <p className="mono flex flex-wrap items-center gap-2 text-quiet">
                  <span className="border hairline px-1.5 py-0.5">{kindLabel(o.kind)}</span>
                  <span>{o.status} · tries {o.attempts}</span>
                </p>
              </div>
              <p className="mt-1 text-sm text-ink">{o.subject}</p>
              <p className="mt-1 font-mono text-xs text-quiet">
                queued {fmtDateTime(o.created_at)}
                {o.sent_at ? ` · sent ${fmtDateTime(o.sent_at)}` : ''}
              </p>
              {o.preview ? (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-quiet underline underline-offset-4">Preview</summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{o.preview}</p>
                </details>
              ) : null}
              {(o.status === 'failed' || o.status === 'pending') && RETRYABLE_KINDS.has(o.kind) && (
                <button type="button" className="btn-ghost mt-3" disabled={busy} onClick={() => void retry(o.id)}>
                  Retry
                </button>
              )}
            </li>
          ))}
        </ul>
        {outbox.length === 0 && (
          <p className="mt-5 text-sm text-quiet">
            Outbox is empty for “{outboxStatus}”
            {outboxKind === 'all' ? '' : ` · ${KIND_LABELS[outboxKind]}`}.
          </p>
        )}
      </div>

      <div className="border-t hairline pt-6">
        <h2 className="font-display text-xl font-normal tracking-tight text-ink">Audit log</h2>
        {audit === null ? (
          <p className="mono mt-5 text-quiet">Loading audit log…</p>
        ) : audit.length === 0 ? (
          <p className="mt-5 text-sm text-quiet">No audit entries yet.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm text-ink">
              <thead className="border-b hairline">
                <tr>
                  <th scope="col" className="mono py-2 pr-6 text-left">Action</th>
                  <th scope="col" className="mono py-2 pr-6 text-left">Admin</th>
                  <th scope="col" className="mono py-2 pr-6 text-left">Detail</th>
                  <th scope="col" className="mono py-2 text-left">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--hairline)]">
                {audit.map((a, i) => (
                  <tr key={`${a.created_at}-${a.action}-${i}`}>
                    <td className="mono py-3 pr-6">{a.action}</td>
                    <td className="py-3 pr-6 break-all">{a.admin_email}</td>
                    <td className="max-w-xs truncate py-3 pr-6 font-mono text-xs text-quiet" title={a.detail}>
                      {a.detail}
                    </td>
                    <td className="whitespace-nowrap py-3 font-mono text-xs text-quiet">{fmtDateTime(a.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
