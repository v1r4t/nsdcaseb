import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminMedia from './AdminMedia';
import type { GalleryPhotoUpload } from '../../lib/image-variants';
import type { ItemPhotoInput, ItemPhotoResponse, MediaAlbum, UploadOptions } from '../../lib/media';

const {
  listMedia,
  createItemPhoto,
  updateItemPhoto,
  createAlbum,
  updateAlbum,
  deleteAlbum,
  deleteItem,
  updateItem,
  prepareGalleryPhoto,
} = vi.hoisted(() => ({
  listMedia: vi.fn(),
  createItemPhoto: vi.fn(),
  updateItemPhoto: vi.fn(),
  createAlbum: vi.fn(),
  updateAlbum: vi.fn(),
  deleteAlbum: vi.fn(),
  deleteItem: vi.fn(),
  updateItem: vi.fn(),
  prepareGalleryPhoto: vi.fn(),
}));

vi.mock('../../lib/media', () => ({
  listMedia,
  createItemPhoto,
  updateItemPhoto,
  createAlbum,
  updateAlbum,
  deleteAlbum,
  deleteItem,
  updateItem,
}));

vi.mock('../../lib/image-variants', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/image-variants')>();
  return { ...actual, prepareGalleryPhoto };
});

const albums: MediaAlbum[] = [
  {
    id: 'a1',
    title: 'Album One',
    description: '',
    cover_url: null,
    event_id: null,
    sort_order: 0,
    items: [],
  },
  {
    id: 'a2',
    title: 'Album Two',
    description: '',
    cover_url: null,
    event_id: null,
    sort_order: 1,
    items: [],
  },
];

function makePhoto(name = 'photo.jpg'): File {
  return new File(['photo-bytes'], name, { type: 'image/jpeg' });
}

function preparedUpload(source: File): GalleryPhotoUpload {
  return {
    photo: source,
    thumb: new Blob(['thumb'], { type: 'image/webp' }),
    full: new Blob(['full'], { type: 'image/webp' }),
    compressed: false,
    variantError: null,
    width: 640,
    height: 480,
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function apiError(status: number, error: string): Error {
  return Object.assign(new Error(error), { name: 'ApiError', status, error });
}

function Harness({ notify }: { notify: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <AdminMedia busy={busy} setBusy={setBusy} notify={notify} />
      <output data-testid="busy">{busy ? 'busy' : 'idle'}</output>
    </>
  );
}

async function renderMedia(): Promise<{ notify: ReturnType<typeof vi.fn> }> {
  const notify = vi.fn();
  render(<Harness notify={notify} />);
  await screen.findByLabelText('Album to manage');
  await waitFor(() => expect(screen.getByLabelText('Item album')).toHaveValue('a1'));
  return { notify };
}

function submitItemForm(): void {
  const form = screen.getByRole('button', { name: 'Add item' }).closest('form');
  if (!form) throw new Error('missing item form');
  fireEvent.submit(form);
}

beforeEach(() => {
  vi.resetAllMocks();
  listMedia.mockResolvedValue({ albums });
  prepareGalleryPhoto.mockImplementation(async (file: File) => preparedUpload(file));
  createItemPhoto.mockResolvedValue({
    id: 'item-1',
    url: 'https://cdn.example/item-1.webp',
    variants: null,
  });
  updateItemPhoto.mockResolvedValue({
    id: 'item-1',
    url: 'https://cdn.example/item-1.webp',
    variants: null,
  });
});

describe('AdminMedia upload feedback', () => {
  it('shows real upload progress percentage before processing and done', async () => {
    const user = userEvent.setup();
    const source = makePhoto('progress.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    const upload = deferred<ItemPhotoResponse>();
    let progress: ((percent: number | null) => void) | null = null;
    let uploaded: (() => void) | null = null;
    createItemPhoto.mockImplementation(
      (_input: ItemPhotoInput, _files: unknown, options?: UploadOptions) => {
        progress = options?.onProgress ?? null;
        uploaded = options?.onUploaded ?? null;
        return upload.promise;
      },
    );

    await renderMedia();
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();

    await waitFor(() => expect(createItemPhoto).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Uploading…')).toBeInTheDocument();
    act(() => progress?.(37));
    expect(screen.getByText('Uploading 37%')).toBeInTheDocument();
    const bar = screen.getByLabelText('Upload progress for progress.jpg') as HTMLProgressElement;
    expect(bar.value).toBe(37);

    act(() => uploaded?.());
    expect(await screen.findByText('Processing variants…')).toBeInTheDocument();

    await act(async () => {
      upload.resolve({
        id: 'item-1',
        url: 'https://cdn.example/item-1.webp',
        variants: null,
      });
    });
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(screen.queryByText('Uploading 37%')).not.toBeInTheDocument();
    expect(screen.getByTestId('busy')).toHaveTextContent('idle');
  });

  it('cancels an in-flight upload, aborts the signal, and removes the row', async () => {
    const user = userEvent.setup();
    const source = makePhoto('cancel.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    const upload = deferred<ItemPhotoResponse>();
    const captured: { signal: AbortSignal | null } = { signal: null };
    createItemPhoto.mockImplementation(
      (_input: ItemPhotoInput, _files: unknown, options?: UploadOptions) => {
        captured.signal = options?.signal ?? null;
        options?.signal?.addEventListener('abort', () => upload.reject(apiError(0, 'cancelled')));
        return upload.promise;
      },
    );

    await renderMedia();
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    expect(await screen.findByText('Uploading…')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(captured.signal).not.toBeNull();
    expect((captured.signal as unknown as AbortSignal).aborted).toBe(true);
    expect(screen.queryByLabelText('Photo upload status')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));
  });

  it('cancels during photo preparation, clears the notice, and never uploads', async () => {
    const user = userEvent.setup();
    const source = makePhoto('slow.jpg');
    const prepare = deferred<GalleryPhotoUpload>();
    let prepareProgress: ((message: string) => void) | null = null;
    prepareGalleryPhoto.mockImplementation(
      (_file: File, onProgress?: (message: string) => void) => {
        prepareProgress = onProgress ?? null;
        return prepare.promise;
      },
    );

    await renderMedia();
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    expect(await screen.findByText('Preparing photo…')).toBeInTheDocument();
    expect(screen.getByText('Processing variants…')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Preparing photo…')).not.toBeInTheDocument();
    expect(screen.queryByText('Processing variants…')).not.toBeInTheDocument();
    expect(() => prepareProgress?.('Compressing… (800px, quality 0.6)')).toThrow();

    await act(async () => {
      prepare.resolve(preparedUpload(source));
    });
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));
    expect(createItemPhoto).not.toHaveBeenCalled();
    expect(screen.queryByText(/Preparing photo/)).not.toBeInTheDocument();
  });

  it('binds retry to the job snapshot and leaves a switched-album draft untouched', async () => {
    const user = userEvent.setup();
    const source = makePhoto('snapshot.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    const first = deferred<ItemPhotoResponse>();
    const calls: Array<{ input: ItemPhotoInput; options?: UploadOptions }> = [];
    createItemPhoto.mockImplementation(
      (input: ItemPhotoInput, _files: unknown, options?: UploadOptions) => {
        calls.push({ input, options });
        if (calls.length === 1) return first.promise;
        return Promise.resolve({
          id: 'item-2',
          url: 'https://cdn.example/item-2.webp',
          variants: null,
        });
      },
    );

    await renderMedia();
    fireEvent.change(screen.getByLabelText('Item title'), { target: { value: 'Original title' } });
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].input).toMatchObject({ album_id: 'a1', title: 'Original title' });

    // Switch the live draft to album B while the album-A upload is in flight.
    await user.selectOptions(screen.getByLabelText('Item album'), 'a2');
    fireEvent.change(screen.getByLabelText('Item title'), { target: { value: 'Draft B' } });

    await act(async () => {
      first.reject(apiError(502, 'photo_upload_failed'));
    });
    expect(await screen.findByText('Request failed (photo_upload_failed).')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled());

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].input).toMatchObject({ album_id: 'a1', title: 'Original title' });
    expect(await screen.findByText('Done')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));

    expect(screen.getByLabelText('Item album')).toHaveValue('a2');
    expect(screen.getByLabelText('Item title')).toHaveValue('Draft B');
  });

  it('preserves an edited title when retrying a failed upload succeeds', async () => {
    const user = userEvent.setup();
    const source = makePhoto('title-edit.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    const calls: Array<{ input: ItemPhotoInput }> = [];
    createItemPhoto.mockImplementation((input: ItemPhotoInput) => {
      calls.push({ input });
      if (calls.length === 1) return Promise.reject(apiError(502, 'photo_upload_failed'));
      return Promise.resolve({
        id: 'item-title',
        url: 'https://cdn.example/item-title.webp',
        variants: null,
      });
    });

    await renderMedia();
    fireEvent.change(screen.getByLabelText('Item title'), { target: { value: 'Original title' } });
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    expect(await screen.findByText('Request failed (photo_upload_failed).')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled());

    fireEvent.change(screen.getByLabelText('Item title'), { target: { value: 'Edited title' } });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].input).toMatchObject({ album_id: 'a1', title: 'Original title' });
    expect(await screen.findByText('Done')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));

    expect(screen.getByLabelText('Item title')).toHaveValue('Edited title');
  });

  it('dismisses failed rows when the form album or selected photo changes', async () => {
    const user = userEvent.setup();
    const source = makePhoto('failed.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    createItemPhoto.mockRejectedValue(apiError(502, 'photo_upload_failed'));

    await renderMedia();
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    expect(await screen.findByText('Request failed (photo_upload_failed).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Item album'), 'a2');
    await waitFor(() =>
      expect(screen.queryByLabelText('Photo upload status')).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

    // Fail again, then change the selected photo.
    await user.selectOptions(screen.getByLabelText('Item album'), 'a1');
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    expect(await screen.findByText('Request failed (photo_upload_failed).')).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Photo'), makePhoto('replacement.jpg'));
    await waitFor(() =>
      expect(screen.queryByLabelText('Photo upload status')).not.toBeInTheDocument(),
    );
  });

  it('includes prepared photo dimensions on create uploads', async () => {
    const user = userEvent.setup();
    const source = makePhoto('dims.jpg');
    prepareGalleryPhoto.mockResolvedValue({ ...preparedUpload(source), width: 3200, height: 1800 });

    await renderMedia();
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    await waitFor(() => expect(createItemPhoto).toHaveBeenCalledTimes(1));
    expect(createItemPhoto.mock.calls[0][0]).toMatchObject({
      album_id: 'a1',
      width: 3200,
      height: 1800,
    });
    expect(await screen.findByText('Done')).toBeInTheDocument();
  });

  it('includes prepared photo dimensions when replacing a photo on edit', async () => {
    const user = userEvent.setup();
    const source = makePhoto('replacement-dims.jpg');
    prepareGalleryPhoto.mockResolvedValue({ ...preparedUpload(source), width: 1200, height: 800 });
    listMedia.mockResolvedValue({
      albums: [
        {
          ...albums[0],
          items: [
            {
              id: 'item-1',
              type: 'image',
              url: 'https://cdn.example/item-1.webp',
              title: 'Existing',
              caption: '',
              sort_order: 0,
              variants: null,
            },
          ],
        },
        albums[1],
      ],
    });
    updateItemPhoto.mockResolvedValue({
      id: 'item-1',
      url: 'https://cdn.example/item-1.webp',
      variants: null,
    });

    await renderMedia();
    const row = screen.getByText(/Existing/).closest('li');
    if (!row) throw new Error('missing item row');
    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    await user.upload(screen.getByLabelText('Replacement photo'), source);
    const form = screen.getByRole('button', { name: 'Save item' }).closest('form');
    if (!form) throw new Error('missing item form');
    fireEvent.submit(form);

    await waitFor(() => expect(updateItemPhoto).toHaveBeenCalledTimes(1));
    expect(updateItemPhoto.mock.calls[0][0]).toBe('item-1');
    expect(updateItemPhoto.mock.calls[0][1]).toMatchObject({
      album_id: 'a1',
      width: 1200,
      height: 800,
    });
    expect(await screen.findByText('Done')).toBeInTheDocument();
  });

  it('aborts an in-flight upload and releases shared busy on unmount', async () => {
    const user = userEvent.setup();
    const source = makePhoto('unmount.jpg');
    prepareGalleryPhoto.mockResolvedValue(preparedUpload(source));
    const upload = deferred<ItemPhotoResponse>();
    const captured: { signal: AbortSignal | null } = { signal: null };
    const setBusy = vi.fn((_busy: boolean) => {});
    createItemPhoto.mockImplementation(
      (_input: ItemPhotoInput, _files: unknown, options?: UploadOptions) => {
        captured.signal = options?.signal ?? null;
        options?.signal?.addEventListener('abort', () => upload.reject(apiError(0, 'cancelled')));
        return upload.promise;
      },
    );

    const { unmount } = render(
      <AdminMedia busy={false} setBusy={setBusy} notify={vi.fn()} />,
    );
    await screen.findByLabelText('Album to manage');
    await waitFor(() => expect(screen.getByLabelText('Item album')).toHaveValue('a1'));
    await user.upload(screen.getByLabelText('Photo'), source);
    submitItemForm();
    await waitFor(() => expect(createItemPhoto).toHaveBeenCalledTimes(1));
    expect(setBusy).toHaveBeenCalledWith(true);

    unmount();
    expect(captured.signal).not.toBeNull();
    expect((captured.signal as unknown as AbortSignal).aborted).toBe(true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });
});
