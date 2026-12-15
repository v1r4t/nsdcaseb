/**
 * Shared XMLHttpRequest multipart upload transport for the admin console and
 * gallery uploads. XHR (not fetch) gives real upload progress and abort support
 * while keeping the same API error envelope as the JSON clients.
 */

export class ApiError extends Error {
  readonly status: number;
  /** Machine code from the `{ error }` envelope, or a client-side fallback. */
  readonly error: string;
  /** Raw server body when no `{ error }` envelope was present. */
  readonly detail?: string;

  constructor(status: number, error: string, detail?: string) {
    super(error);
    this.name = 'ApiError';
    this.status = status;
    this.error = error;
    this.detail = detail;
  }
}

export type UploadMethod = 'POST' | 'PATCH';

export interface UploadOptions {
  /** Real byte-upload progress 0–100, or null when the browser cannot compute it. */
  onProgress?: (percent: number | null) => void;
  /** Fires once every request byte is sent; the server may still be processing. */
  onUploaded?: () => void;
  /** Abort the request; rejects with ApiError(0, 'cancelled'). */
  signal?: AbortSignal;
}

/** Image bytes can be several MB; give uploads longer than a JSON call. */
const UPLOAD_TIMEOUT_MS = 60_000;

/** For raw bodies regardless of transport. */
export function errorCode(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const code = (payload as { error?: unknown }).error;
    if (typeof code === 'string' && code.length > 0) return code;
  }
  if (status === 401) return 'unauthenticated';
  if (status === 429) return 'rate_limited';
  return 'request_failed';
}

function uploadError(status: number, raw: string): ApiError {
  let payload: unknown = null;
  try {
    payload = raw.length > 0 ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  const envelope =
    payload && typeof payload === 'object' ? (payload as { error?: unknown }).error : undefined;
  if (typeof envelope === 'string' && envelope.length > 0) return new ApiError(status, envelope);
  const detail = raw.trim().slice(0, 300);
  return new ApiError(status, errorCode(payload, status), detail || undefined);
}

/**
 * Send a multipart body over XHR with progress, abort and timeout handling.
 * Status/body parsing matches the JSON `request` helpers.
 */
export function xhrUpload<T>(
  path: string,
  method: UploadMethod,
  form: FormData,
  options: UploadOptions = {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new ApiError(0, 'cancelled'));
      return;
    }
    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastPercent: number | null = null;
    let onAbort = (): void => {};

    const finish = (action: () => void): void => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', onAbort);
      action();
    };
    const fail = (err: ApiError): void => finish(() => reject(err));
    onAbort = (): void => {
      if (settled) return;
      xhr.abort();
      fail(new ApiError(0, 'cancelled'));
    };

    xhr.open(method, path, true);
    xhr.withCredentials = true;
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.upload.onprogress = (event) => {
      if (settled) return;
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.max(0, Math.min(100, Math.round((event.loaded / event.total) * 100)));
        lastPercent = percent;
        options.onProgress?.(percent);
      } else {
        lastPercent = null;
        options.onProgress?.(null);
      }
    };
    xhr.upload.onload = () => {
      if (settled) return;
      // All request bytes are sent even when progress length was unknown.
      if (lastPercent !== 100) {
        lastPercent = 100;
        options.onProgress?.(100);
      }
      options.onUploaded?.();
    };
    xhr.onerror = () => fail(new ApiError(0, 'network_error'));
    xhr.ontimeout = () => fail(new ApiError(0, 'network_error'));
    xhr.onabort = () => fail(new ApiError(0, 'cancelled'));
    xhr.onload = () => {
      if (settled) return;
      if (xhr.status === 0) {
        fail(new ApiError(0, 'network_error'));
        return;
      }
      const raw = typeof xhr.responseText === 'string' ? xhr.responseText : '';
      if (xhr.status < 200 || xhr.status >= 300) {
        fail(uploadError(xhr.status, raw));
        return;
      }
      let payload: unknown = null;
      try {
        payload = raw.length > 0 ? JSON.parse(raw) : null;
      } catch {
        payload = null;
      }
      finish(() => resolve(payload as T));
    };
    options.signal?.addEventListener('abort', onAbort);
    xhr.send(form);
  });
}
