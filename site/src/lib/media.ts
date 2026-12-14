/**
 * Typed client for the media gallery API.
 *
 * Same-origin relative paths with `credentials: 'include'`, mirroring the
 * ApiError pattern from ./api and ./events. Media is URL-based: every item
 * points at an external https URL, videos at YouTube.
 */

import type { GalleryVariantUrls } from './image-variants';

export type MediaType = 'image' | 'video';

export interface MediaItem {
  id: string;
  type: MediaType;
  url: string;
  title: string;
  caption: string;
  sort_order: number;
  /** Upload-pipeline WebP derivatives; absent for URL-based and legacy items. */
  variants?: GalleryVariantUrls | null;
}

export interface MediaAlbum {
  id: string;
  title: string;
  description: string;
  cover_url: string | null;
  event_id: string | null;
  sort_order: number;
  items: MediaItem[];
}

export interface MediaListResponse {
  albums: MediaAlbum[];
}

/** One slide in the landing Archive carousel. */
export interface ArchiveSlide {
  url: string;
  title: string;
  caption: string;
  albumId: string;
  albumTitle: string;
  eventId: string | null;
  /** Upload-pipeline WebP derivatives; absent for URL-based and legacy items. */
  variants?: GalleryVariantUrls | null;
}

/**
 * Flatten albums into carousel slides, keeping at most `perAlbum` images per
 * event/album (owner's current archive policy: six photos per event). Videos
 * and empty URLs are skipped; album order is preserved.
 */
export function archiveSlides(albums: MediaAlbum[], perAlbum = 6): ArchiveSlide[] {
  const slides: ArchiveSlide[] = [];
  for (const album of albums) {
    let taken = 0;
    for (const item of album.items ?? []) {
      if (taken >= perAlbum) break;
      if (item.type !== 'image') continue;
      if (typeof item.url !== 'string' || item.url.length === 0) continue;
      slides.push({
        url: item.url,
        title: item.title || album.title,
        caption: item.caption,
        albumId: album.id,
        albumTitle: album.title,
        eventId: album.event_id,
        variants: item.variants ?? null,
      });
      taken += 1;
    }
  }
  return slides;
}

export interface CreatedResponse {
  id: string;
}

export interface OkResponse {
  ok: true;
}

export interface DeletedResponse {
  deleted: true;
}

/** Fields accepted when creating an album. `title` is the only required one. */
export interface AlbumInput {
  title: string;
  description?: string;
  /** `null` clears the cover. Images only — the server does not check it. */
  cover_url?: string | null;
  /** Loose label reference; no foreign key is enforced. */
  event_id?: string | null;
  sort_order?: number;
}

/** Partial album patch; every field is optional. */
export type AlbumPatch = Partial<AlbumInput>;

export interface ItemInput {
  album_id: string;
  type: MediaType;
  /** https only. Videos must live on youtube.com / youtu.be / youtube-nocookie.com. */
  url: string;
  title?: string;
  caption?: string;
  sort_order?: number;
}

/** URL pair returned after a gallery photo upload. */
export interface GalleryPhotoVariants {
  thumb: string;
  full: string;
}

/** Response of the multipart item create/update endpoints. */
export interface ItemPhotoResponse {
  id: string;
  url: string;
  variants: GalleryPhotoVariants | null;
}

/** Metadata fields carried alongside a gallery photo. `type` is always image. */
export interface ItemPhotoInput {
  album_id: string;
  title?: string;
  caption?: string;
  sort_order?: number;
}

/** Browser-generated photo bytes for the multipart item endpoints. */
export interface ItemPhotoFiles {
  photo: Blob;
  /** Optional pair; send both or neither. */
  thumb?: Blob | null;
  full?: Blob | null;
}


/** Partial item patch, including a move to another album. */
export interface ItemPatch {
  album_id?: string;
  type?: MediaType;
  url?: string;
  title?: string;
  caption?: string;
  sort_order?: number;
}

/** Every failure surfaces as an ApiError, so callers can branch on `.error`. */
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

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Hang-risk guard: a stalled connection must surface as `network_error`
 * (which every caller already renders as a friendly empty/error state)
 * instead of hanging the page forever.
 */
const REQUEST_TIMEOUT_MS = 15_000;

function errorCode(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const code = (payload as { error?: unknown }).error;
    if (typeof code === 'string' && code.length > 0) return code;
  }
  if (status === 401) return 'unauthenticated';
  if (status === 429) return 'rate_limited';
  return 'request_failed';
}

async function request<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, 'network_error');
  } finally {
    clearTimeout(timer);
  }
  const raw = await response.text().catch(() => '');
  let payload: unknown = null;
  try {
    payload = raw.length > 0 ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) throw new ApiError(response.status, errorCode(payload, response.status));
  return payload as T;
}

/**
 * Multipart uploads carry a photo up to 10 MB plus variants, so the JSON
 * request timeout is too aggressive. Everything else (credentials, error
 * envelope) matches `request`.
 */
const UPLOAD_TIMEOUT_MS = 60_000;

export interface UploadOptions {
  /** Real byte-upload progress 0–100, or null when the browser cannot compute it. */
  onProgress?: (percent: number | null) => void;
  /** Fires once every request byte is sent; the server may still be processing. */
  onUploaded?: () => void;
  /** Abort the request; rejects with ApiError(0, 'cancelled'). */
  signal?: AbortSignal;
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
 * XHR (not fetch) so the caller gets real upload progress and can abort an
 * in-flight photo upload. Status/body parsing matches `request`.
 */
function uploadRequest<T>(
  path: string,
  method: 'POST' | 'PATCH',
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

function appendItemFields(form: FormData, input: ItemPhotoInput): void {
  form.append('album_id', input.album_id);
  form.append('type', 'image');
  form.append('title', input.title ?? '');
  form.append('caption', input.caption ?? '');
  // Blank/undefined means the server default on create and unchanged on patch.
  if (input.sort_order !== undefined) form.append('sort_order', String(input.sort_order));
}

function appendItemPhoto(form: FormData, files: ItemPhotoFiles): void {
  const name = files.photo instanceof File && files.photo.name ? files.photo.name : 'photo';
  form.append('photo', files.photo, name);
  if (files.thumb && files.full) {
    form.append('photo_thumb', files.thumb, 'photo-thumb.webp');
    form.append('photo_full', files.full, 'photo-full.webp');
  }
}

// Reads ----------------------------------------------------------------------

/** Public: albums ordered by sort_order, each with its items ordered too. */
export function listMedia(): Promise<MediaListResponse> {
  return request<MediaListResponse>('/api/media');
}

// Admin mutations ------------------------------------------------------------
// Every one of these requires an admin session; a member gets a 403.

export function createAlbum(input: AlbumInput): Promise<CreatedResponse> {
  return request<CreatedResponse>('/api/media/albums', 'POST', input);
}

export function updateAlbum(id: string, patch: AlbumPatch): Promise<OkResponse> {
  return request<OkResponse>(`/api/media/albums/${encodeURIComponent(id)}`, 'PATCH', patch);
}

/** Deletes the album and, by cascade, every item inside it. */
export function deleteAlbum(id: string): Promise<DeletedResponse> {
  return request<DeletedResponse>(`/api/media/albums/${encodeURIComponent(id)}`, 'DELETE');
}

export function createItem(input: ItemInput): Promise<CreatedResponse> {
  return request<CreatedResponse>('/api/media/items', 'POST', input);
}

export function updateItem(id: string, patch: ItemPatch): Promise<OkResponse> {
  return request<OkResponse>(`/api/media/items/${encodeURIComponent(id)}`, 'PATCH', patch);
}

/**
 * Create an image item with a multipart body: metadata fields, the `photo`
 * original, and the optional `photo_thumb` / `photo_full` WebP pair.
 */
export function createItemPhoto(
  input: ItemPhotoInput,
  files: ItemPhotoFiles,
  options?: UploadOptions,
): Promise<ItemPhotoResponse> {
  const form = new FormData();
  appendItemFields(form, input);
  appendItemPhoto(form, files);
  return uploadRequest<ItemPhotoResponse>('/api/media/items', 'POST', form, options);
}

/**
 * Replace an image item's photo (and optionally move/edit its metadata).
 * Omitting `files` is not supported here — use `updateItem` for metadata-only
 * patches so the existing URL is preserved.
 */
export function updateItemPhoto(
  id: string,
  input: ItemPhotoInput,
  files: ItemPhotoFiles,
  options?: UploadOptions,
): Promise<ItemPhotoResponse> {
  const form = new FormData();
  appendItemFields(form, input);
  appendItemPhoto(form, files);
  return uploadRequest<ItemPhotoResponse>(
    `/api/media/items/${encodeURIComponent(id)}`,
    'PATCH',
    form,
    options,
  );
}

export function deleteItem(id: string): Promise<DeletedResponse> {
  return request<DeletedResponse>(`/api/media/items/${encodeURIComponent(id)}`, 'DELETE');
}
