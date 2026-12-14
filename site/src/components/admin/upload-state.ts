/**
 * Pure upload queue state for the admin console.
 *
 * The components own the side effects (image prep, XHR, AbortController); this
 * module only models the per-file lifecycle so it can be unit-tested without a
 * DOM: queued → uploading/processing → done or failed, plus retry/cancel/remove.
 */

export type UploadStatus = 'queued' | 'uploading' | 'processing' | 'done' | 'failed';

export interface UploadRow {
  id: string;
  name: string;
  size: number;
  status: UploadStatus;
  /** Real byte-upload progress 0–100; null while the browser cannot compute it. */
  progress: number | null;
  /** Server error text for failed rows. */
  error: string | null;
}

export type UploadSeed = Pick<UploadRow, 'id' | 'name' | 'size'>;

export interface UploadUpdate {
  status?: UploadStatus;
  progress?: number | null;
  error?: string | null;
}

const ACTIVE_STATUSES: ReadonlySet<UploadStatus> = new Set(['queued', 'uploading', 'processing']);

function isUploadActive(row: UploadRow): boolean {
  return ACTIVE_STATUSES.has(row.status);
}

function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

/** Append a new file in the queued state. Duplicate ids are ignored. */
export function addUpload(rows: UploadRow[], seed: UploadSeed): UploadRow[] {
  if (rows.some((row) => row.id === seed.id)) return rows;
  return [
    ...rows,
    {
      id: seed.id,
      name: seed.name,
      size: seed.size,
      status: 'queued',
      progress: null,
      error: null,
    },
  ];
}

/** Patch one row. `done` always lands at 100% with no error. */
export function updateUpload(rows: UploadRow[], id: string, patch: UploadUpdate): UploadRow[] {
  let changed = false;
  const next = rows.map((row) => {
    if (row.id !== id) return row;
    const status = patch.status ?? row.status;
    let progress =
      patch.progress !== undefined
        ? patch.progress === null
          ? null
          : clampPercent(patch.progress)
        : row.progress;
    let error = patch.error !== undefined ? patch.error : row.error;
    if (status === 'done') {
      progress = 100;
      error = null;
    } else if (status === 'failed') {
      error = error || 'Upload failed.';
    } else if (patch.status !== undefined && patch.error === undefined) {
      error = null;
    }
    if (status === row.status && progress === row.progress && error === row.error) return row;
    changed = true;
    return { ...row, status, progress, error };
  });
  return changed ? next : rows;
}

/** Dismiss a row (completed, failed, or otherwise). */
export function removeUpload(rows: UploadRow[], id: string): UploadRow[] {
  const next = rows.filter((row) => row.id !== id);
  return next.length === rows.length ? rows : next;
}

/** Put a failed row back at the front of its lifecycle with its error cleared. */
export function retryUpload(rows: UploadRow[], id: string): UploadRow[] {
  let changed = false;
  const next = rows.map((row) => {
    if (row.id !== id || row.status !== 'failed') return row;
    changed = true;
    return { ...row, status: 'queued' as const, progress: null, error: null };
  });
  return changed ? next : rows;
}

/** Cancel an in-flight row by dropping it; completed/failed rows are untouched. */
export function cancelUpload(rows: UploadRow[], id: string): UploadRow[] {
  const target = rows.find((row) => row.id === id);
  if (!target || !isUploadActive(target)) return rows;
  return rows.filter((row) => row.id !== id);
}

function statusMessage(status: number, error: string): string {
  if (status === 401) return 'Request failed (unauthenticated).';
  if (status === 403) return 'Request failed (forbidden).';
  if (isHtmlLike(error)) return 'Request failed.';
  return `Request failed (${error}).`;
}

function isHtmlLike(text: string): boolean {
  return /<!doctype/i.test(text) || /<\/?[a-z!][^>]*>/i.test(text);
}

/**
 * Human-readable failure text for an upload. JSON `{ error }` envelopes already
 * arrive as `ApiError.error`; non-JSON bodies arrive as `ApiError.detail`.
 * Duck-typed so it works with the separate ApiError classes in media/admin.
 */
export function uploadErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const record = err as {
      name?: unknown;
      status?: unknown;
      error?: unknown;
      detail?: unknown;
      message?: unknown;
    };
    if (record.name === 'ApiError') {
      if (record.error === 'network_error') return 'Could not reach the server.';
      if (record.error === 'cancelled') return 'Upload cancelled.';
      const status = typeof record.status === 'number' ? record.status : 0;
      const error = typeof record.error === 'string' && record.error ? record.error : 'request_failed';
      const detail = typeof record.detail === 'string' ? record.detail.trim() : '';
      const plain = detail && !isHtmlLike(detail) ? detail : '';
      if (status === 401 || status === 403) {
        // Prefer the auth status message unless the server sent a short plain
        // sentence (e.g. "Session expired, sign in again").
        const shortPlain = plain && plain.length <= 120 && !/[\r\n]/.test(plain) ? plain : '';
        return shortPlain || statusMessage(status, error);
      }
      if (plain) return plain;
      if (typeof record.error === 'string' && record.error.length > 0) {
        return statusMessage(status, record.error);
      }
    }
    if (typeof record.message === 'string' && record.message.length > 0) return record.message;
  }
  return 'Something went wrong.';
}
