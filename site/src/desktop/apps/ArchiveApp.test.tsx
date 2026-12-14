import { useEffect, useRef } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAlbum, MediaItem } from '../../lib/media';
import { WindowManagerProvider, useWindows } from '../os/WindowManager';
import type { WindowApp } from '../os/WindowManager';
import ArchiveApp from './ArchiveApp';
import PhotoViewerApp from './PhotoViewerApp';

const { listMedia } = vi.hoisted(() => ({ listMedia: vi.fn() }));

vi.mock('../../lib/media', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/media')>();
  return { ...actual, listMedia };
});

const testApps: Record<string, WindowApp> = {
  archive: {
    title: 'Archive',
    icon: 'image',
    route: '/archive',
    width: 860,
    height: 540,
    Component: ArchiveApp as WindowApp['Component'],
  },
  photoViewer: {
    title: 'Picture and Fax Viewer',
    icon: 'image',
    route: null,
    width: 720,
    height: 560,
    dialog: true,
    Component: PhotoViewerApp as WindowApp['Component'],
  },
};

function TestWindows() {
  const { openApp, focusWindow, windows } = useWindows();
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    openApp('archive');
  }, [openApp]);

  return (
    <>
      {windows.map((win) => {
        const app = testApps[win.appKey];
        const Component = app.Component;
        const photoId = (win.params as { photoId?: string } | null)?.photoId;
        return (
          <div
            key={win.id}
            role={app.dialog ? 'dialog' : 'region'}
            aria-label={app.title}
            onPointerDown={() => focusWindow(win.id)}
          >
            <Component key={photoId ?? win.id} windowId={win.id} params={win.params} />
          </div>
        );
      })}
    </>
  );
}

function renderArchive() {
  return render(
    <MemoryRouter initialEntries={['/archive']}>
      <WindowManagerProvider apps={testApps}>
        <TestWindows />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

interface ViewerEntry {
  item: MediaItem;
  albumTitle: string;
}

function renderViewer(params: { entries: ViewerEntry[]; index?: number }) {
  return render(
    <MemoryRouter>
      <WindowManagerProvider apps={testApps}>
        <PhotoViewerApp windowId="viewer-direct" params={params} />
      </WindowManagerProvider>
    </MemoryRouter>,
  );
}

function mediaItem(overrides: Partial<MediaItem> & Pick<MediaItem, 'id' | 'caption' | 'url'>): MediaItem {
  return {
    type: 'image',
    title: overrides.caption,
    sort_order: 0,
    variants: null,
    ...overrides,
  };
}

function album(id: string, title: string, items: MediaItem[]): MediaAlbum {
  return {
    id,
    title,
    description: '',
    cover_url: null,
    event_id: null,
    sort_order: 0,
    items,
  };
}

function viewerDialog() {
  return screen.getByRole('dialog', { name: 'Picture and Fax Viewer' });
}

function zoomWrapper(dialog: HTMLElement, name = 'First caption'): HTMLElement {
  const image = within(dialog).getByRole('img', { name });
  const wrapper = image.closest('.viewer__zoom');
  if (!(wrapper instanceof HTMLElement)) throw new Error('Missing zoom wrapper');
  return wrapper;
}

afterEach(() => {
  document.querySelectorAll('[data-test-modal]').forEach((node) => node.remove());
  document.body.style.overflow = '';
});

beforeEach(() => {
  window.localStorage.clear();
  listMedia.mockReset();
  listMedia.mockResolvedValue({
    albums: [
      album('a1', 'Campus', [
        mediaItem({ id: 'p1', caption: 'First caption', url: '/media/first.jpg', sort_order: 0 }),
        mediaItem({ id: 'p2', caption: 'Second caption', url: '/media/second.jpg', sort_order: 1 }),
        mediaItem({ id: 'p3', caption: 'Third caption', url: '/media/third.jpg', sort_order: 2 }),
      ]),
      album('a2', 'Workshop', [
        mediaItem({ id: 'p4', caption: 'Other caption', url: '/media/other.jpg', sort_order: 0 }),
      ]),
    ],
  });
});

describe('ArchiveApp with PhotoViewerApp', () => {
  it('opens the clicked photo and moves to the next caption and image with ArrowRight', async () => {
    const user = userEvent.setup();
    renderArchive();

    const filter = await screen.findByLabelText('Filter photos by album');
    await user.selectOptions(filter, 'a1');

    const tile = await screen.findByRole('button', { name: /Open photo: Second caption/ });
    await user.click(tile);

    const dialog = viewerDialog();
    expect(within(dialog).getByRole('img', { name: 'Second caption' })).toBeInTheDocument();
    expect(within(dialog).getByText('Second caption')).toBeInTheDocument();
    const download = within(dialog).getByRole('link', { name: 'Download' });
    expect(download).toHaveAttribute('href', '/media/second.jpg');
    expect(download).toHaveAttribute('download', 'second-caption.jpg');

    await user.keyboard('{ArrowRight}');
    expect(within(dialog).getByRole('img', { name: 'Third caption' })).toBeInTheDocument();
    expect(within(dialog).getByText('Third caption')).toBeInTheDocument();

    await user.keyboard('{ArrowLeft}');
    expect(within(dialog).getByRole('img', { name: 'Second caption' })).toBeInTheDocument();
  });

  it('closes on Escape, returns focus to the triggering tile, and keeps the album filter', async () => {
    const user = userEvent.setup();
    renderArchive();

    const filter = await screen.findByLabelText('Filter photos by album');
    await user.selectOptions(filter, 'a1');
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    expect(viewerDialog()).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: 'Picture and Fax Viewer' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Filter photos by album')).toHaveValue('a1');
    await waitFor(() => expect(tile).toHaveFocus());
  });

  it('zooms in and out with the keyboard and resets on the next photo', async () => {
    const user = userEvent.setup();
    renderArchive();

    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();

    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);

    fireEvent.keyDown(document, { key: '+' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\.5\)/);

    fireEvent.keyDown(document, { key: '+' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(2\)/);

    fireEvent.keyDown(document, { key: '-' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\.5\)/);

    fireEvent.keyDown(document, { key: '0' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);
    expect(zoomWrapper(dialog).style.transform).toMatch(/translate\(0px,\s*0px\)/);

    fireEvent.keyDown(document, { key: '+' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\.5\)/);
    await user.keyboard('{ArrowRight}');

    expect(within(dialog).getByRole('img', { name: 'Second caption' })).toBeInTheDocument();
    expect(zoomWrapper(dialog, 'Second caption').style.transform).toMatch(/scale\(1\)/);
  });

  it('ignores keys while a modal is open', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();

    const modal = document.createElement('div');
    modal.setAttribute('role', 'alertdialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('data-test-modal', 'true');
    document.body.appendChild(modal);

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: '+' });

    expect(viewerDialog()).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'First caption' })).toBeInTheDocument();
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);

    modal.remove();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Picture and Fax Viewer' })).not.toBeInTheDocument(),
    );
  });

  it('ignores keys when another window is active', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();

    await user.click(screen.getByRole('region', { name: 'Archive' }));

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: '+' });
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(viewerDialog()).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'First caption' })).toBeInTheDocument();
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);
  });

  it('ignores repeated keys', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();

    fireEvent.keyDown(document, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document, { key: '+', repeat: true });

    expect(within(dialog).getByRole('img', { name: 'First caption' })).toBeInTheDocument();
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);
  });

  it('ignores viewer keys while typing in an input or select', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();

    const input = document.createElement('input');
    const select = document.createElement('select');
    dialog.appendChild(input);
    dialog.appendChild(select);

    input.focus();
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    fireEvent.keyDown(input, { key: '+' });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(viewerDialog()).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'First caption' })).toBeInTheDocument();
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(1\)/);

    select.focus();
    fireEvent.keyDown(select, { key: 'ArrowRight' });
    fireEvent.keyDown(select, { key: 'Escape' });

    expect(viewerDialog()).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'First caption' })).toBeInTheDocument();
  });

  it('clamps pointer pan to the visible bounds and re-clamps when zooming out', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();
    const stage = dialog.querySelector('.viewer__stage') as HTMLElement;
    Object.defineProperty(stage, 'clientWidth', { configurable: true, value: 400 });
    Object.defineProperty(stage, 'clientHeight', { configurable: true, value: 300 });

    fireEvent.keyDown(document, { key: '+' });
    fireEvent.keyDown(document, { key: '+' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/scale\(2\)/);

    fireEvent.pointerDown(stage, { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 1000, clientY: 1000 });
    fireEvent.pointerUp(stage, { pointerId: 1 });

    expect(zoomWrapper(dialog).style.transform).toMatch(/translate\(200px,\s*150px\) scale\(2\)/);

    fireEvent.keyDown(document, { key: '-' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/translate\(100px,\s*75px\) scale\(1\.5\)/);

    fireEvent.keyDown(document, { key: '-' });
    expect(zoomWrapper(dialog).style.transform).toMatch(/translate\(0px,\s*0px\) scale\(1\)/);
  });

  it('restores drag state and scroll lock when pointer capture is lost', async () => {
    const user = userEvent.setup();
    renderArchive();
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    const dialog = viewerDialog();
    const stage = dialog.querySelector('.viewer__stage') as HTMLElement;
    Object.defineProperty(stage, 'clientWidth', { configurable: true, value: 400 });
    Object.defineProperty(stage, 'clientHeight', { configurable: true, value: 300 });
    document.body.style.overflow = 'scroll';

    fireEvent.keyDown(document, { key: '+' });
    fireEvent.pointerDown(stage, { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
    expect(document.body.style.overflow).toBe('hidden');
    expect(stage).toHaveClass('viewer__stage--dragging');

    fireEvent(stage, new Event('lostpointercapture', { bubbles: true }));

    expect(document.body.style.overflow).toBe('scroll');
    expect(stage).not.toHaveClass('viewer__stage--dragging');
  });

  it('falls back to the album filter when the opener tile is gone on close', async () => {
    const user = userEvent.setup();
    renderArchive();
    const filter = await screen.findByLabelText('Filter photos by album');
    const tile = await screen.findByRole('button', { name: /Open photo: First caption/ });
    await user.click(tile);
    expect(viewerDialog()).toBeInTheDocument();

    fireEvent.change(filter, { target: { value: 'a2' } });
    expect(screen.queryByRole('button', { name: /Open photo: First caption/ })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Picture and Fax Viewer' })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(filter).toHaveFocus());
  });

  it('renders an empty archive gracefully', () => {
    renderViewer({ entries: [] });
    expect(screen.getByText('No photos in this archive.')).toBeInTheDocument();
  });

  it('normalizes NaN and fractional indexes to a valid photo', () => {
    const entries: ViewerEntry[] = [
      {
        item: mediaItem({ id: 'p1', caption: 'First caption', url: '/media/first.jpg' }),
        albumTitle: 'Campus',
      },
      {
        item: mediaItem({ id: 'p2', caption: 'Second caption', url: '/media/second.jpg' }),
        albumTitle: 'Campus',
      },
    ];
    const first = renderViewer({ entries, index: Number.NaN });
    expect(screen.getByRole('img', { name: 'First caption' })).toBeInTheDocument();
    first.unmount();

    renderViewer({ entries, index: 1.9 });
    expect(screen.getByRole('img', { name: 'Second caption' })).toBeInTheDocument();
  });

  it.each([
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:image/png;base64,AAAA'],
    ['file:', 'file:///C:/photos/archive.jpg'],
  ])('rejects %s download URLs', (_label, url) => {
    renderViewer({
      entries: [
        {
          item: mediaItem({ id: 'bad', caption: 'Bad URL', url }),
          albumTitle: 'Campus',
        },
      ],
    });
    expect(screen.queryByRole('link', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('sanitizes download filenames', () => {
    renderViewer({
      entries: [
        {
          item: mediaItem({
            id: 'p1',
            caption: '../../My <Photo> "one"\\two: *?',
            url: '/media/My%20Photo.JPG?size=large',
          }),
          albumTitle: 'Campus',
        },
      ],
    });
    const download = screen.getByRole('link', { name: 'Download' });
    expect(download).toHaveAttribute('download', 'my-photo-one-two.jpg');
    expect(download.getAttribute('download')).not.toMatch(/[\\/:*?"<>|]/);
  });
});
