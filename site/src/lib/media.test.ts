import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, archiveSlides, createItemPhoto } from './media';
import type { MediaAlbum } from './media';

function album(overrides: Partial<MediaAlbum> = {}): MediaAlbum {
  return {
    id: 'a1',
    title: 'NextMind Meet 2.0',
    description: '',
    cover_url: null,
    event_id: 'evt-nextmind-2',
    sort_order: 0,
    items: [],
    ...overrides,
  };
}

function image(
  id: string,
  url = `https://example.com/${id}.jpg`,
  variants: { thumb: string; full: string } | null = null,
) {
  return { id, type: 'image' as const, url, title: `Photo ${id}`, caption: '', sort_order: 0, variants };
}

describe('archiveSlides', () => {
  it('caps each album at six images', () => {
    const items = Array.from({ length: 9 }, (_, i) => image(`p${i}`));
    const slides = archiveSlides([album({ items })]);
    expect(slides).toHaveLength(6);
    expect(slides.map((s) => s.url)).toEqual(items.slice(0, 6).map((i) => i.url));
  });

  it('keeps the album title and event id for captions', () => {
    const [slide] = archiveSlides([album({ items: [image('p1')] })]);
    expect(slide.albumTitle).toBe('NextMind Meet 2.0');
    expect(slide.eventId).toBe('evt-nextmind-2');
  });

  it('skips videos and empty urls', () => {
    const slides = archiveSlides([
      album({
        items: [
          { ...image('video'), type: 'video' },
          image('empty', ''),
          image('ok'),
        ],
      }),
    ]);
    expect(slides.map((s) => s.url)).toEqual(['https://example.com/ok.jpg']);
  });

  it('concatenates multiple albums in album order', () => {
    const slides = archiveSlides([
      album({ id: 'a1', title: 'One', items: [image('one')] }),
      album({ id: 'a2', title: 'Two', items: [image('two')] }),
    ]);
    expect(slides.map((s) => s.albumTitle)).toEqual(['One', 'Two']);
  });

  it('carries upload variants through to the carousel', () => {
    const variants = { thumb: 'https://cdn.example/t.webp', full: 'https://cdn.example/f.webp' };
    const [slide] = archiveSlides([
      album({ items: [image('p1', 'https://cdn.example/p1.webp', variants)] }),
    ]);
    expect(slide.variants).toEqual(variants);
  });

  it('leaves variants null for URL-based items', () => {
    const [slide] = archiveSlides([album({ items: [image('p1')] })]);
    expect(slide.variants).toBeNull();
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

function photoFile(): File {
  return new File(['photo'], 'photo.jpg', { type: 'image/jpeg' });
}

function installFakeXhr(): void {
  FakeXHR.instances = [];
  vi.stubGlobal('XMLHttpRequest', FakeXHR);
}

describe('media upload transport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    FakeXHR.instances = [];
  });

  it('uses XHR, reports real progress, and announces upload completion', async () => {
    installFakeXhr();
    const progress: (number | null)[] = [];
    const uploaded = vi.fn();
    const pending = createItemPhoto(
      { album_id: 'a1', title: 'Title' },
      { photo: photoFile() },
      { onProgress: (percent) => progress.push(percent), onUploaded: uploaded },
    );
    const xhr = FakeXHR.instances[0];
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('/api/media/items');
    expect(xhr.withCredentials).toBe(true);

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 30, total: 100 });
    expect(progress).toEqual([30]);
    xhr.upload.onload?.();
    expect(progress).toEqual([30, 100]);
    expect(uploaded).toHaveBeenCalledTimes(1);

    xhr.status = 201;
    xhr.responseText = JSON.stringify({
      id: 'item-1',
      url: 'https://cdn.example/item-1.webp',
      variants: { thumb: 't', full: 'f' },
    });
    xhr.onload?.();
    await expect(pending).resolves.toEqual({
      id: 'item-1',
      url: 'https://cdn.example/item-1.webp',
      variants: { thumb: 't', full: 'f' },
    });
  });

  it('reports null progress when upload length is not computable', async () => {
    installFakeXhr();
    const progress: (number | null)[] = [];
    const pending = createItemPhoto(
      { album_id: 'a1' },
      { photo: photoFile() },
      { onProgress: (percent) => progress.push(percent) },
    );
    const xhr = FakeXHR.instances[0];
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });
    expect(progress).toEqual([null]);
    xhr.upload.onload?.();
    expect(progress).toEqual([null, 100]);
    xhr.status = 201;
    xhr.responseText = JSON.stringify({ id: 'i', url: 'u', variants: null });
    xhr.onload?.();
    await pending;
  });

  it('surfaces the JSON error text from a failed upload', async () => {
    installFakeXhr();
    const pending = createItemPhoto({ album_id: 'a1' }, { photo: photoFile() });
    const xhr = FakeXHR.instances[0];
    xhr.status = 413;
    xhr.responseText = JSON.stringify({ error: 'photo_too_large' });
    xhr.onload?.();
    await expect(pending).rejects.toMatchObject({ status: 413, error: 'photo_too_large' });
  });

  it('keeps the raw response text as the detail when no error envelope exists', async () => {
    installFakeXhr();
    const pending = createItemPhoto({ album_id: 'a1' }, { photo: photoFile() });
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
    const pending = createItemPhoto(
      { album_id: 'a1' },
      { photo: photoFile() },
      { signal: controller.signal },
    );
    const xhr = FakeXHR.instances[0];
    controller.abort();
    expect(xhr.aborted).toBe(true);
    await expect(pending).rejects.toMatchObject({ status: 0, error: 'cancelled' });
  });

  it('maps an XHR timeout to network_error', async () => {
    installFakeXhr();
    const pending = createItemPhoto({ album_id: 'a1' }, { photo: photoFile() });
    const xhr = FakeXHR.instances[0];
    xhr.ontimeout?.();
    await expect(pending).rejects.toMatchObject({ status: 0, error: 'network_error' });
  });
});
