import { describe, expect, it } from 'vitest';
import {
  addUpload,
  cancelUpload,
  removeUpload,
  retryUpload,
  updateUpload,
  uploadErrorMessage,
} from './upload-state';

describe('upload-state', () => {
  it('moves a row queued → uploading (percent) → processing → done', () => {
    let rows = addUpload([], { id: 'u1', name: 'photo.jpg', size: 1200 });
    expect(rows).toEqual([
      {
        id: 'u1',
        name: 'photo.jpg',
        size: 1200,
        status: 'queued',
        progress: null,
        error: null,
      },
    ]);

    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 0 });
    expect(rows[0].status).toBe('uploading');
    expect(rows[0].progress).toBe(0);

    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 47 });
    expect(rows[0].status).toBe('uploading');
    expect(rows[0].progress).toBe(47);

    rows = updateUpload(rows, 'u1', { status: 'processing' });
    expect(rows[0].status).toBe('processing');
    expect(rows[0].progress).toBe(47);

    rows = updateUpload(rows, 'u1', { status: 'done' });
    expect(rows[0].status).toBe('done');
    expect(rows[0].progress).toBe(100);
    expect(rows[0].error).toBeNull();
  });

  it('keeps failed rows visible with the error and resets them on retry', () => {
    let rows = addUpload([], { id: 'u1', name: 'bad.png', size: 10 });
    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 80 });
    rows = updateUpload(rows, 'u1', { status: 'failed', error: 'photo_too_large' });

    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('failed');
    expect(rows[0].error).toBe('photo_too_large');

    rows = retryUpload(rows, 'u1');
    expect(rows[0]).toMatchObject({ status: 'queued', progress: null, error: null });

    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 25 });
    rows = updateUpload(rows, 'u1', { status: 'done' });
    expect(rows[0]).toMatchObject({ status: 'done', progress: 100, error: null });
  });

  it('only retries failed rows', () => {
    let rows = addUpload([], { id: 'u1', name: 'a.jpg', size: 1 });
    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 10 });
    expect(retryUpload(rows, 'u1')).toBe(rows);
  });

  it('cancels an in-flight row without leaving it stuck in the list', () => {
    let rows = addUpload([], { id: 'u1', name: 'a.jpg', size: 1 });
    rows = addUpload(rows, { id: 'u2', name: 'b.jpg', size: 2 });
    rows = updateUpload(rows, 'u2', { status: 'uploading', progress: 30 });

    rows = cancelUpload(rows, 'u2');
    expect(rows.map((row) => row.id)).toEqual(['u1']);
    expect(rows[0].status).toBe('queued');
  });

  it('ignores cancel for completed or failed rows', () => {
    let rows = addUpload([], { id: 'done', name: 'a.jpg', size: 1 });
    rows = updateUpload(rows, 'done', { status: 'done' });
    rows = addUpload(rows, { id: 'failed', name: 'b.jpg', size: 2 });
    rows = updateUpload(rows, 'failed', { status: 'failed', error: 'nope' });

    expect(cancelUpload(rows, 'done')).toBe(rows);
    expect(cancelUpload(rows, 'failed')).toBe(rows);
  });

  it('removes completed rows one at a time', () => {
    let rows = addUpload([], { id: 'u1', name: 'a.jpg', size: 1 });
    rows = addUpload(rows, { id: 'u2', name: 'b.jpg', size: 2 });
    rows = updateUpload(rows, 'u1', { status: 'done' });
    rows = updateUpload(rows, 'u2', { status: 'done' });

    rows = removeUpload(rows, 'u1');
    expect(rows.map((row) => row.id)).toEqual(['u2']);
    const same = removeUpload(rows, 'missing');
    expect(same).toBe(rows);
  });

  it('clamps progress and supports indeterminate (null) upload percent', () => {
    let rows = addUpload([], { id: 'u1', name: 'a.jpg', size: 1 });
    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: null });
    expect(rows[0].progress).toBeNull();
    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: 140 });
    expect(rows[0].progress).toBe(100);
    rows = updateUpload(rows, 'u1', { status: 'uploading', progress: -3 });
    expect(rows[0].progress).toBe(0);
  });

  it('formats server error text and network/cancel errors', () => {
    expect(
      uploadErrorMessage(
        Object.assign(new Error('storage_not_configured'), {
          name: 'ApiError',
          error: 'storage_not_configured',
        }),
      ),
    ).toBe('Request failed (storage_not_configured).');
    expect(
      uploadErrorMessage(
        Object.assign(new Error('request_failed'), {
          name: 'ApiError',
          error: 'request_failed',
          detail: 'Bad Gateway from edge',
        }),
      ),
    ).toBe('Bad Gateway from edge');
    expect(
      uploadErrorMessage(
        Object.assign(new Error('network_error'), { name: 'ApiError', error: 'network_error' }),
      ),
    ).toBe('Could not reach the server.');
    expect(
      uploadErrorMessage(
        Object.assign(new Error('cancelled'), { name: 'ApiError', status: 0, error: 'cancelled' }),
      ),
    ).toBe('Upload cancelled.');
    expect(uploadErrorMessage(new Error('Not an image'))).toBe('Not an image');
  });

  it('prefers auth status messages over detail unless it is short plain text', () => {
    expect(
      uploadErrorMessage(
        Object.assign(new Error('unauthenticated'), {
          name: 'ApiError',
          status: 401,
          error: 'unauthenticated',
          detail: 'Session expired — sign in again.',
        }),
      ),
    ).toBe('Session expired — sign in again.');
    expect(
      uploadErrorMessage(
        Object.assign(new Error('forbidden'), {
          name: 'ApiError',
          status: 403,
          error: 'forbidden',
          detail: '<html><body>403 Forbidden by proxy</body></html>',
        }),
      ),
    ).toBe('Request failed (forbidden).');
    expect(
      uploadErrorMessage(
        Object.assign(new Error('forbidden'), {
          name: 'ApiError',
          status: 403,
          error: 'forbidden',
          detail: 'x'.repeat(150),
        }),
      ),
    ).toBe('Request failed (forbidden).');
  });

  it('never renders raw HTML from a proxy error page', () => {
    const message = uploadErrorMessage(
      Object.assign(new Error('request_failed'), {
        name: 'ApiError',
        status: 502,
        error: 'request_failed',
        detail: '<!DOCTYPE html><html><body><h1>502 Bad Gateway</h1></body></html>',
      }),
    );
    expect(message).toBe('Request failed (request_failed).');
    expect(message).not.toContain('<');
  });
});
