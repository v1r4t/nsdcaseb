import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, archiveSlides, createItemPhoto, listMedia, updateItemPhoto } from './media';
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

  it('folds item width and height into slide variants', () => {
    const [slide] = archiveSlides([
      album({
        items: [
          {
            ...image('p1', 'https://cdn.example/gallery/p1/photo.webp', {
              thumb: 'https://cdn.example/t.webp',
              full: 'https://cdn.example/f.webp',
            }),
            width: 3200,
            height: 1800,
          },
        ],
      }),
    ]);
    expect(slide.variants).toEqual({
      thumb: 'https://cdn.example/t.webp',
      full: 'https://cdn.example/f.webp',
      width: 3200,
      height: 1800,
      thumbWidth: 640,
      fullWidth: 1600,
    });
  });
});

describe('listMedia dimension mapping', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalises API width/height and variant widths onto items and variants', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          albums: [
            {
              id: 'a1',
              title: 'Album',
              description: '',
              cover_url: null,
              event_id: null,
              sort_order: 0,
              items: [
                {
                  id: 'big',
                  type: 'image',
                  url: 'https://cdn.example/gallery/big/photo.webp',
                  title: 'Big',
                  caption: '',
                  sort_order: 0,
                  width: 3200,
                  height: 1800,
                  variants: { thumb: 't', full: 'f' },
                },
                {
                  id: 'small',
                  type: 'image',
                  url: 'https://cdn.example/gallery/small/photo.webp',
                  title: 'Small',
                  caption: '',
                  sort_order: 1,
                  width: 480,
                  height: 320,
                  variants: { thumb: 'st', full: 'sf', thumbWidth: 480, fullWidth: 480 },
                },
                {
                  id: 'legacy',
                  type: 'image',
                  url: 'https://example.com/legacy.jpg',
                  title: 'Legacy',
                  caption: '',
                  sort_order: 2,
                },
              ],
            },
          ],
        }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await listMedia();
    expect(fetchMock).toHaveBeenCalledWith('/api/media', expect.objectContaining({ method: 'GET' }));
    const [big, small, legacy] = res.albums[0].items;
    expect(big.width).toBe(3200);
    expect(big.height).toBe(1800);
    expect(big.variants).toEqual({
      thumb: 't',
      full: 'f',
      width: 3200,
      height: 1800,
      thumbWidth: 640,
      fullWidth: 1600,
    });
    expect(small.variants).toEqual({
      thumb: 'st',
      full: 'sf',
      width: 480,
      height: 320,
      thumbWidth: 480,
      fullWidth: 480,
    });
    expect(legacy.variants).toBeUndefined();
    expect('width' in legacy).toBe(false);
    expect('height' in legacy).toBe(false);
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
  body: unknown = null;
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

  send(body?: unknown): void {
    this.body = body;
  }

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

  it('appends width and height to the multipart form for create and update', async () => {
    installFakeXhr();
    const create = createItemPhoto(
      { album_id: 'a1', width: 3200, height: 1800 },
      { photo: photoFile() },
    );
    const createXhr = FakeXHR.instances[0];
    const createForm = createXhr.body as FormData;
    expect(createForm.get('width')).toBe('3200');
    expect(createForm.get('height')).toBe('1800');
    createXhr.status = 201;
    createXhr.responseText = JSON.stringify({ id: 'i', url: 'u', variants: null });
    createXhr.onload?.();
    await create;

    const update = updateItemPhoto(
      'item-1',
      { album_id: 'a1', width: 640, height: 480 },
      { photo: photoFile() },
    );
    const updateXhr = FakeXHR.instances[1];
    const updateForm = updateXhr.body as FormData;
    expect(updateXhr.method).toBe('PATCH');
    expect(updateForm.get('width')).toBe('640');
    expect(updateForm.get('height')).toBe('480');
    updateXhr.status = 200;
    updateXhr.responseText = JSON.stringify({ id: 'item-1', url: 'u', variants: null });
    updateXhr.onload?.();
    await update;
  });

  it('omits invalid or unknown dimensions from the multipart form', async () => {
    installFakeXhr();
    const pending = createItemPhoto(
      { album_id: 'a1', width: 0, height: 20_001 },
      { photo: photoFile() },
    );
    const form = FakeXHR.instances[0].body as FormData;
    expect(form.has('width')).toBe(false);
    expect(form.has('height')).toBe(false);
    const xhr = FakeXHR.instances[0];
    xhr.status = 201;
    xhr.responseText = JSON.stringify({ id: 'i', url: 'u', variants: null });
    xhr.onload?.();
    await pending;
  });
});
