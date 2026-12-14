import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminEmail from './AdminEmail';
import type { UploadOptions } from '../../lib/admin';

const {
  listAdminEvents,
  getAuditLog,
  getOutbox,
  sendBroadcast,
  uploadBroadcastImage,
  sendTestEmail,
  retryOutbox,
  compressEmailImage,
} = vi.hoisted(() => ({
  listAdminEvents: vi.fn(),
  getAuditLog: vi.fn(),
  getOutbox: vi.fn(),
  sendBroadcast: vi.fn(),
  uploadBroadcastImage: vi.fn(),
  sendTestEmail: vi.fn(),
  retryOutbox: vi.fn(),
  compressEmailImage: vi.fn(),
}));

vi.mock('../../lib/admin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/admin')>();
  return {
    ...actual,
    listAdminEvents,
    getAuditLog,
    getOutbox,
    sendBroadcast,
    uploadBroadcastImage,
    sendTestEmail,
    retryOutbox,
  };
});

vi.mock('../../lib/email-image', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/email-image')>();
  return { ...actual, compressEmailImage };
});

vi.mock('./RichTextEditor', () => ({
  default: function MockRichTextEditor({
    label,
    resetSignal,
    onChange,
  }: {
    label: string;
    resetSignal?: number;
    onChange: (value: { html: string; text: string }) => void;
  }) {
    return (
      <textarea
        key={resetSignal}
        aria-label={label}
        onChange={(e) => onChange({ html: `<p>${e.target.value}</p>`, text: e.target.value })}
      />
    );
  },
}));

function apiError(status: number, error: string): Error {
  return Object.assign(new Error(error), { name: 'ApiError', status, error });
}

function Harness({ notify }: { notify: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <AdminEmail busy={busy} setBusy={setBusy} notify={notify} />
      <output data-testid="busy">{busy ? 'busy' : 'idle'}</output>
    </>
  );
}

async function renderEmail(): Promise<{ notify: ReturnType<typeof vi.fn> }> {
  const notify = vi.fn();
  render(<Harness notify={notify} />);
  await screen.findByLabelText('Subject');
  await waitFor(() => expect(getOutbox).toHaveBeenCalled());
  return { notify };
}

function fillDraft(subject: string, body: string): void {
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: subject } });
  fireEvent.change(screen.getByLabelText('Broadcast message body'), { target: { value: body } });
}

function pickImage(name = 'original.png'): File {
  const file = new File(['png-bytes'], name, { type: 'image/png' });
  fireEvent.change(screen.getByLabelText('Broadcast image'), { target: { files: [file] } });
  return file;
}

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(URL, 'createObjectURL', {
    writable: true,
    configurable: true,
    value: vi.fn(() => 'blob:preview'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    writable: true,
    configurable: true,
    value: vi.fn(),
  });
  listAdminEvents.mockResolvedValue({ events: [] });
  getAuditLog.mockResolvedValue({ entries: [] });
  getOutbox.mockResolvedValue({ outbox: [] });
  compressEmailImage.mockResolvedValue(new Blob(['jpeg'], { type: 'image/jpeg' }));
  sendBroadcast.mockResolvedValue({ queued: 1 });
});

describe('AdminEmail upload feedback', () => {
  it('retries a failed image upload from the original snapshot after draft edits', async () => {
    const user = userEvent.setup();
    uploadBroadcastImage
      .mockRejectedValueOnce(apiError(502, 'storage_upload_failed'))
      .mockResolvedValueOnce({ url: 'https://cdn.example/email-assets/original.jpg' });

    await renderEmail();
    fillDraft('Original subject', 'Original body');
    pickImage();
    fireEvent.change(screen.getByLabelText('Image description'), {
      target: { value: 'Original alt' },
    });
    const queue = screen.getByRole('button', { name: 'Queue broadcast' });
    expect(queue).toBeEnabled();
    await user.click(queue);

    expect(await screen.findByText('Request failed (storage_upload_failed).')).toBeInTheDocument();
    expect(sendBroadcast).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled());

    // Edit every field in the live composer; retry must still send the snapshot.
    fillDraft('Edited subject', 'Edited body');
    fireEvent.change(screen.getByLabelText('Image description'), {
      target: { value: 'Edited alt' },
    });
    await user.click(screen.getByRole('radio', { name: 'Per-event' }));

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(sendBroadcast).toHaveBeenCalledTimes(1));
    const payload = sendBroadcast.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      audience: 'all',
      subject: 'Original subject',
      body_html: '<p>Original body</p>',
      body_text: 'Original body',
      image_url: 'https://cdn.example/email-assets/original.jpg',
      image_alt: 'Original alt',
    });
    expect(payload.event_id).toBeUndefined();
    expect(uploadBroadcastImage).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));

    // The retry sent the original snapshot, so the newer live draft stays intact.
    expect(screen.getByLabelText('Subject')).toHaveValue('Edited subject');
    expect(screen.getByLabelText('Broadcast message body')).toHaveValue('Edited body');
    expect(screen.getByLabelText('Image description')).toHaveValue('Edited alt');
    expect(screen.getByRole('button', { name: 'Remove image' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Edited alt' })).toBeInTheDocument();
  });

  it('preserves an audience-only draft edit after retry success', async () => {
    const user = userEvent.setup();
    listAdminEvents.mockResolvedValue({
      events: [{ id: 'evt-1', title: 'Event One' }],
    });
    uploadBroadcastImage
      .mockRejectedValueOnce(apiError(502, 'storage_upload_failed'))
      .mockResolvedValueOnce({ url: 'https://cdn.example/email-assets/original.jpg' });

    await renderEmail();
    fillDraft('Original subject', 'Original body');
    pickImage('audience.png');
    fireEvent.change(screen.getByLabelText('Image description'), {
      target: { value: 'Original alt' },
    });
    await user.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    expect(await screen.findByText('Request failed (storage_upload_failed).')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled());

    // Change only the audience; payload/content fields remain untouched.
    await user.click(screen.getByRole('radio', { name: 'Per-event' }));
    await screen.findByRole('option', { name: 'Event One' });
    await user.selectOptions(screen.getByLabelText('Broadcast event'), 'evt-1');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(sendBroadcast).toHaveBeenCalledTimes(1));
    const payload = sendBroadcast.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      audience: 'all',
      subject: 'Original subject',
      body_html: '<p>Original body</p>',
      body_text: 'Original body',
      image_alt: 'Original alt',
    });
    expect(payload.event_id).toBeUndefined();
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));

    expect(screen.getByLabelText('Subject')).toHaveValue('Original subject');
    expect(screen.getByLabelText('Broadcast message body')).toHaveValue('Original body');
    expect(screen.getByLabelText('Image description')).toHaveValue('Original alt');
    expect(screen.getByRole('button', { name: 'Remove image' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Original alt' })).toBeInTheDocument();
  });

  it('resets the composer and editor after an unedited send succeeds', async () => {
    const user = userEvent.setup();
    uploadBroadcastImage.mockResolvedValueOnce({
      url: 'https://cdn.example/email-assets/reset.jpg',
    });

    await renderEmail();
    fillDraft('Reset subject', 'Reset body');
    pickImage('reset.png');
    fireEvent.change(screen.getByLabelText('Image description'), {
      target: { value: 'Reset alt' },
    });
    await user.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    await waitFor(() => expect(sendBroadcast).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));

    expect(screen.getByLabelText('Subject')).toHaveValue('');
    expect(screen.getByLabelText('Broadcast message body')).toHaveValue('');
    expect(screen.queryByLabelText('Image description')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove image' })).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows in-flight progress text and cancels the upload on abort', async () => {
    const user = userEvent.setup();
    const captured: {
      signal: AbortSignal | null;
      onProgress: ((percent: number | null) => void) | null;
    } = { signal: null, onProgress: null };
    let rejectUpload!: (reason: unknown) => void;
    const upload = new Promise<{ url: string }>((_resolve, reject) => {
      rejectUpload = reject;
    });
    uploadBroadcastImage.mockImplementation((_file: File, options?: UploadOptions) => {
      captured.signal = options?.signal ?? null;
      captured.onProgress = options?.onProgress ?? null;
      options?.signal?.addEventListener('abort', () => rejectUpload(apiError(0, 'cancelled')));
      return upload;
    });

    await renderEmail();
    fillDraft('Subject', 'Body');
    pickImage('progress.png');
    await user.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    await waitFor(() => expect(uploadBroadcastImage).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Uploading…')).toBeInTheDocument();
    act(() => captured.onProgress?.(42));
    expect(screen.getByText('Uploading 42%')).toBeInTheDocument();
    const bar = screen.getByLabelText('Upload progress for progress.png') as HTMLProgressElement;
    expect(bar.value).toBe(42);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(captured.signal).not.toBeNull();
    expect((captured.signal as unknown as AbortSignal).aborted).toBe(true);
    await waitFor(() =>
      expect(screen.queryByLabelText('Broadcast image upload status')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(screen.getByTestId('busy')).toHaveTextContent('idle'));
    expect(sendBroadcast).not.toHaveBeenCalled();
  });

  it('dismisses a failed row when the image is removed', async () => {
    const user = userEvent.setup();
    uploadBroadcastImage.mockRejectedValueOnce(apiError(502, 'storage_upload_failed'));

    await renderEmail();
    fillDraft('Subject', 'Body');
    pickImage();
    await user.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    expect(await screen.findByText('Request failed (storage_upload_failed).')).toBeInTheDocument();

    const remove = screen.getByRole('button', { name: 'Remove image' });
    await waitFor(() => expect(remove).toBeEnabled());
    await user.click(remove);

    await waitFor(() =>
      expect(screen.queryByLabelText('Broadcast image upload status')).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.queryByText('Request failed (storage_upload_failed).')).not.toBeInTheDocument();
  });

  it('dismisses a failed row when a different image is selected', async () => {
    const user = userEvent.setup();
    uploadBroadcastImage.mockRejectedValueOnce(apiError(502, 'storage_upload_failed'));

    await renderEmail();
    fillDraft('Subject', 'Body');
    pickImage('first.png');
    await user.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    expect(await screen.findByText('Request failed (storage_upload_failed).')).toBeInTheDocument();

    pickImage('second.png');
    await waitFor(() =>
      expect(screen.queryByLabelText('Broadcast image upload status')).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });

  it('aborts an in-flight upload and releases shared busy on unmount', async () => {
    const notify = vi.fn();
    const captured: { signal: AbortSignal | null } = { signal: null };
    const setBusy = vi.fn((_busy: boolean) => {});
    uploadBroadcastImage.mockImplementation(
      (_file: File, options?: UploadOptions) =>
        new Promise((_resolve, reject) => {
          captured.signal = options?.signal ?? null;
          options?.signal?.addEventListener('abort', () => reject(apiError(0, 'cancelled')));
        }),
    );

    const { unmount } = render(
      <AdminEmail busy={false} setBusy={setBusy} notify={notify} />,
    );
    await screen.findByLabelText('Subject');
    fillDraft('Subject', 'Body');
    pickImage();
    fireEvent.click(screen.getByRole('button', { name: 'Queue broadcast' }));
    await waitFor(() => expect(uploadBroadcastImage).toHaveBeenCalledTimes(1));
    expect(setBusy).toHaveBeenCalledWith(true);

    unmount();
    expect(captured.signal).not.toBeNull();
    expect((captured.signal as unknown as AbortSignal).aborted).toBe(true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
  });
});
