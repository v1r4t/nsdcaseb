/**
 * Unit tests for the pure delivery-result mapping in site/src/lib/admin.ts.
 * No network: these cover only how the Email tab explains a worker envelope.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, describeEmailTest, uploadBroadcastImage } from './admin';

describe('describeEmailTest', () => {
  it('reports the Resend message id on delivery', () => {
    const copy = describeEmailTest({ ok: true, delivered: true, detail: 'abc-123' });
    expect(copy.tone).toBe('delivered');
    expect(copy.text).toBe('Sent (id abc-123). Check the inbox.');
  });

  it('falls back to a plain sent message when the provider returned no id', () => {
    const copy = describeEmailTest({ ok: true, delivered: true, detail: 'sent' });
    expect(copy.tone).toBe('delivered');
    expect(copy.text).toBe('Sent. Check the inbox.');
  });

  it('explains a missing RESEND_API_KEY without calling it a provider error', () => {
    const copy = describeEmailTest({ ok: true, delivered: false, detail: 'not-configured' });
    expect(copy.tone).toBe('not-configured');
    expect(copy.text).toContain('Not configured');
    expect(copy.text).toContain('RESEND_API_KEY');
  });

  it('surfaces a provider 4xx with the likely domain/sender cause', () => {
    const copy = describeEmailTest({ ok: true, delivered: false, detail: 'resend:403' });
    expect(copy.tone).toBe('error');
    expect(copy.text).toContain('HTTP 403');
    expect(copy.text).toContain('MAIL_FROM');
  });

  it('separates a transport failure from a provider rejection', () => {
    const copy = describeEmailTest({ ok: true, delivered: false, detail: 'send-failed' });
    expect(copy.tone).toBe('error');
    expect(copy.text).toContain('Could not reach');
  });

  it('keeps an unknown detail visible instead of hiding it', () => {
    const copy = describeEmailTest({ ok: true, delivered: false, detail: 'weird' });
    expect(copy.tone).toBe('error');
    expect(copy.text).toBe('Not delivered (weird).');
  });
});

type ProgressHandler = ((event: {
  lengthComputable: boolean;
  loaded: number;
  total: number;
}) => void) | null;

class FakeXHR {
  static instances: FakeXHR[] = [];
  method = '';
  url = '';
  withCredentials = false;
  timeout = 0;
  status = 0;
  responseText = '';
  aborted = false;
  upload: { onprogress: ProgressHandler; onload: (() => void) | null } = {
    onprogress: null,
    onload: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXHR.instances.push(this);
  }

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  send(): void {}

  abort(): void {
    this.aborted = true;
    this.onabort?.();
  }
}

function broadcastFile(): File {
  return new File(['image'], 'broadcast.png', { type: 'image/png' });
}

function installFakeXhr(): void {
  FakeXHR.instances = [];
  vi.stubGlobal('XMLHttpRequest', FakeXHR);
}

describe('uploadBroadcastImage transport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeXHR.instances = [];
  });

  it('uses XHR, reports real progress, and announces upload completion', async () => {
    installFakeXhr();
    const progress: (number | null)[] = [];
    const uploaded = vi.fn();
    const pending = uploadBroadcastImage(broadcastFile(), {
      onProgress: (percent) => progress.push(percent),
      onUploaded: uploaded,
    });
    const xhr = FakeXHR.instances[0];
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('/api/admin/email/image');
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.timeout).toBe(60_000);

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 40, total: 100 });
    expect(progress).toEqual([40]);
    xhr.upload.onload?.();
    expect(progress).toEqual([40, 100]);
    expect(uploaded).toHaveBeenCalledTimes(1);

    xhr.status = 201;
    xhr.responseText = JSON.stringify({ url: 'https://cdn.example/email-assets/a.jpg' });
    xhr.onload?.();
    await expect(pending).resolves.toEqual({
      url: 'https://cdn.example/email-assets/a.jpg',
    });
  });

  it('reports null progress when upload length is not computable', async () => {
    installFakeXhr();
    const progress: (number | null)[] = [];
    const pending = uploadBroadcastImage(broadcastFile(), {
      onProgress: (percent) => progress.push(percent),
    });
    const xhr = FakeXHR.instances[0];
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
    expect(progress).toEqual([null]);
    xhr.upload.onload?.();
    expect(progress).toEqual([null, 100]);
    xhr.status = 201;
    xhr.responseText = JSON.stringify({ url: 'https://cdn.example/email-assets/a.jpg' });
    xhr.onload?.();
    await pending;
  });

  it('surfaces the JSON error text from a failed upload', async () => {
    installFakeXhr();
    const pending = uploadBroadcastImage(broadcastFile());
    const xhr = FakeXHR.instances[0];
    xhr.status = 400;
    xhr.responseText = JSON.stringify({ error: 'invalid_image' });
    xhr.onload?.();
    await expect(pending).rejects.toMatchObject({ status: 400, error: 'invalid_image' });
  });

  it('keeps the raw response text as the detail when no error envelope exists', async () => {
    installFakeXhr();
    const pending = uploadBroadcastImage(broadcastFile());
    const xhr = FakeXHR.instances[0];
    xhr.status = 502;
    xhr.responseText = '  Bad Gateway from edge  ';
    xhr.onload?.();
    const err: unknown = await pending.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 502,
      error: 'request_failed',
      detail: 'Bad Gateway from edge',
    });
  });

  it('aborts the in-flight XHR through the signal', async () => {
    installFakeXhr();
    const controller = new AbortController();
    const pending = uploadBroadcastImage(broadcastFile(), { signal: controller.signal });
    const xhr = FakeXHR.instances[0];
    controller.abort();
    expect(xhr.aborted).toBe(true);
    await expect(pending).rejects.toMatchObject({ status: 0, error: 'cancelled' });
  });

  it('maps an XHR timeout to network_error', async () => {
    installFakeXhr();
    const pending = uploadBroadcastImage(broadcastFile());
    const xhr = FakeXHR.instances[0];
    xhr.ontimeout?.();
    await expect(pending).rejects.toMatchObject({ status: 0, error: 'network_error' });
  });

  it('rejects a malformed success envelope instead of returning an empty URL', async () => {
    installFakeXhr();
    const pending = uploadBroadcastImage(broadcastFile());
    const xhr = FakeXHR.instances[0];
    xhr.status = 201;
    xhr.responseText = JSON.stringify({ ok: true });
    xhr.onload?.();
    await expect(pending).rejects.toMatchObject({ status: 0, error: 'invalid_response' });
  });
});
