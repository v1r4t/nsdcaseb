import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { galleryFullSources } from '../../lib/image-variants';
import type { MediaItem } from '../../lib/media';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';
import Photo from './Photo';
import '../styles/archive-lightbox.css';

interface Entry {
  item: MediaItem;
  albumTitle: string;
}

interface ViewerParams {
  entries?: Entry[];
  index?: number;
  photoId?: string;
  openerId?: string;
  fallbackId?: string;
}

interface Pan {
  x: number;
  y: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

function normalizeIndex(value: number | undefined, length: number): number {
  if (length <= 0) return 0;
  const numeric = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 0;
  return Math.min(Math.max(numeric, 0), length - 1);
}

function measurePanBounds(stage: HTMLElement | null, zoom: number): Pan {
  if (!stage) return { x: 0, y: 0 };
  const rect = stage.getBoundingClientRect();
  const stageWidth = stage.clientWidth || rect.width;
  const stageHeight = stage.clientHeight || rect.height;
  if (stageWidth <= 0 || stageHeight <= 0) return { x: 0, y: 0 };
  const image = stage.querySelector('img');
  let imageWidth = 0;
  let imageHeight = 0;
  if (image) {
    const imageRect = image.getBoundingClientRect();
    imageWidth = image.offsetWidth || image.clientWidth || imageRect.width / Math.max(1, zoom);
    imageHeight = image.offsetHeight || image.clientHeight || imageRect.height / Math.max(1, zoom);
  }
  if (imageWidth <= 0) imageWidth = stageWidth;
  if (imageHeight <= 0) imageHeight = stageHeight;
  return {
    x: Math.max(0, (imageWidth * zoom - stageWidth) / 2),
    y: Math.max(0, (imageHeight * zoom - stageHeight) / 2),
  };
}

function clampPanToBounds(pan: Pan, bounds: Pan): Pan {
  const x = Math.min(bounds.x, Math.max(-bounds.x, pan.x));
  const y = Math.min(bounds.y, Math.max(-bounds.y, pan.y));
  if (x === pan.x && y === pan.y) return pan;
  return { x, y };
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable]'));
}

function downloadUrlFor(entry: Entry): string | null {
  const raw = entry.item.url || entry.item.variants?.full || entry.item.variants?.thumb || '';
  if (!raw) return null;
  try {
    const parsed = new URL(raw, window.location.href);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'blob:') {
      return raw;
    }
  } catch {
    return null;
  }
  return null;
}

function isDirectDownload(href: string): boolean {
  try {
    const parsed = new URL(href, window.location.href);
    return parsed.origin === window.location.origin || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

function downloadFilename(entry: Entry): string {
  const rawUrl = entry.item.url || entry.item.variants?.full || entry.item.variants?.thumb || '';
  let extension = '';
  try {
    const pathname = new URL(rawUrl, window.location.href).pathname;
    const match = /\.([a-zA-Z0-9]{2,5})$/.exec(pathname);
    if (match) extension = `.${match[1].toLowerCase()}`;
  } catch {
    // Fall back to the default extension below.
  }
  if (!extension) extension = entry.item.variants?.full ? '.webp' : '.jpg';
  const base =
    (entry.item.caption || entry.item.title || entry.albumTitle || 'nsdc-photo')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'nsdc-photo';
  return `${base}${extension}`;
}

export default function PhotoViewerApp({
  windowId,
  params,
}: {
  windowId: string;
  params?: ViewerParams | null;
}) {
  const { closeWindow, activeId } = useWindows();
  const entries = (params?.entries ?? []).filter((entry) => entry.item.type === 'image');
  const initial = normalizeIndex(params?.index, entries.length);
  const [index, setIndex] = useState(initial);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const openerRef = useRef<string | null>(params?.openerId ?? null);
  openerRef.current = params?.openerId ?? null;
  const fallbackRef = useRef<string | null>(params?.fallbackId ?? null);
  fallbackRef.current = params?.fallbackId ?? null;
  const entry = entries[index];
  const itemId = entry?.item.id;

  const finishDrag = (pointerId?: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (pointerId !== undefined && drag.pointerId !== pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  // The window can be reused for a new thumbnail click; follow the new params.
  useEffect(() => {
    setIndex(initial);
  }, [params, initial]);

  // Reset zoom and pan whenever the displayed photo changes.
  useEffect(() => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setDragging(false);
    dragRef.current = null;
  }, [itemId]);

  // Keep pan inside the visible bounds as the zoom level changes.
  useEffect(() => {
    if (zoom <= MIN_ZOOM) {
      setPan((current) => (current.x === 0 && current.y === 0 ? current : { x: 0, y: 0 }));
      return;
    }
    const bounds = measurePanBounds(stageRef.current, zoom);
    setPan((current) => clampPanToBounds(current, bounds));
  }, [zoom]);

  // Keep the page from scrolling while a pan drag is active.
  useEffect(() => {
    if (!dragging || typeof document === 'undefined') return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [dragging]);

  // Fallback teardown when pointer capture is lost outside the stage.
  useEffect(() => {
    if (!dragging || typeof window === 'undefined') return;
    const onPointerEnd = (event: PointerEvent) => finishDrag(event.pointerId);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    return () => {
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
    };
    // finishDrag only reads refs and stable state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  const nextEntry = entries.length > 1 && entry ? entries[(index + 1) % entries.length] : null;
  const nextUrl = nextEntry?.item.url;
  const nextThumb = nextEntry?.item.variants?.thumb;
  const nextFull = nextEntry?.item.variants?.full;

  // Warm the browser cache for the next photo in the filtered set.
  useEffect(() => {
    if (!nextUrl || typeof Image === 'undefined') return;
    const sources = galleryFullSources(
      nextUrl,
      nextThumb && nextFull ? { thumb: nextThumb, full: nextFull } : null,
    );
    const image = new Image();
    if (sources.srcSet) image.srcset = sources.srcSet;
    image.src = sources.src;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [nextUrl, nextThumb, nextFull]);

  // Closing the viewer returns keyboard focus to the opener tile, then to a
  // stable Archive control if that tile is gone.
  useEffect(() => {
    return () => {
      const attempt = () => {
        // A remounted viewer on another photo owns the lightbox; do not steal focus.
        if (document.querySelector('.viewer')) return;
        const openerId = openerRef.current;
        const fallbackId = fallbackRef.current;
        const opener = openerId ? document.getElementById(openerId) : null;
        const fallback = fallbackId
          ? document.getElementById(fallbackId)
          : document.querySelector<HTMLElement>('.explorer__filter select');
        const target =
          opener instanceof HTMLElement
            ? opener
            : fallback instanceof HTMLElement
              ? fallback
              : null;
        target?.focus();
      };
      attempt();
      if (typeof queueMicrotask === 'function') queueMicrotask(attempt);
      window.setTimeout(attempt, 0);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (activeId !== windowId) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target) || isTypingTarget(document.activeElement)) return;

      switch (event.key) {
        case 'Escape':
          event.preventDefault();
          closeWindow(windowId);
          break;
        case 'ArrowLeft':
          if (entries.length === 0) return;
          event.preventDefault();
          setIndex((current) => (current - 1 + entries.length) % entries.length);
          break;
        case 'ArrowRight':
          if (entries.length === 0) return;
          event.preventDefault();
          setIndex((current) => (current + 1) % entries.length);
          break;
        case '+':
        case '=':
          event.preventDefault();
          setZoom((current) => clampZoom(current + ZOOM_STEP));
          break;
        case '-':
        case '_':
          event.preventDefault();
          setZoom((current) => clampZoom(current - ZOOM_STEP));
          break;
        case '0':
          event.preventDefault();
          setZoom(MIN_ZOOM);
          setPan({ x: 0, y: 0 });
          break;
        default:
          break;
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeId, closeWindow, entries.length, windowId]);

  if (!entry) {
    return <div className="viewer__status">No photos in this archive.</div>;
  }

  const step = (delta: number) => {
    if (entries.length === 0) return;
    setIndex((current) => (current + delta + entries.length) % entries.length);
  };

  const setZoomLevel = (next: number) => {
    const clamped = clampZoom(next);
    setZoom(clamped);
    if (clamped === MIN_ZOOM) setPan({ x: 0, y: 0 });
  };

  const resetZoom = () => {
    setZoom(MIN_ZOOM);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (zoom <= MIN_ZOOM || event.button !== 0) return;
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const bounds = measurePanBounds(stageRef.current, zoom);
    setPan(
      clampPanToBounds(
        {
          x: drag.originX + (event.clientX - drag.startX),
          y: drag.originY + (event.clientY - drag.startY),
        },
        bounds,
      ),
    );
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    finishDrag(event.pointerId);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  const handleLostPointerCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    finishDrag(event.pointerId);
  };

  const downloadHref = downloadUrlFor(entry);
  const downloadName = downloadFilename(entry);
  const handleDownloadClick = async (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (!downloadHref || isDirectDownload(downloadHref)) return;
    event.preventDefault();
    try {
      const response = await fetch(downloadHref, { credentials: 'omit' });
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      if (typeof URL.createObjectURL !== 'function') throw new Error('Blob URLs unavailable');
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 0);
    } catch {
      window.open(downloadHref, '_blank', 'noopener,noreferrer');
    }
  };

  const caption = entry.item.caption || entry.item.title || entry.albumTitle;

  return (
    <div className="viewer">
      <div className="viewer__toolbar">
        <Button aria-label="Previous photo" disabled={entries.length < 2} onClick={() => step(-1)}>
          ◀
        </Button>
        <Button aria-label="Next photo" disabled={entries.length < 2} onClick={() => step(1)}>
          ▶
        </Button>
        <span className="viewer__sep" aria-hidden="true" />
        <Button
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => setZoomLevel(zoom - ZOOM_STEP)}
        >
          −
        </Button>
        <span className="viewer__zoom-level" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoomLevel(zoom + ZOOM_STEP)}
        >
          +
        </Button>
        <Button
          aria-label="Reset zoom"
          disabled={zoom <= MIN_ZOOM && pan.x === 0 && pan.y === 0}
          onClick={resetZoom}
        >
          Reset
        </Button>
        <span className="viewer__count">
          {index + 1} of {entries.length}
        </span>
        {downloadHref ? (
          <a
            className="btn98 viewer__download"
            href={downloadHref}
            download={downloadName}
            onClick={handleDownloadClick}
          >
            Download
          </a>
        ) : null}
      </div>
      <div
        ref={stageRef}
        className={[
          'viewer__stage',
          zoom > MIN_ZOOM ? 'viewer__stage--zoomed' : '',
          dragging ? 'viewer__stage--dragging' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handleLostPointerCapture}
        onDragStart={(event) => event.preventDefault()}
      >
        <div
          className="viewer__zoom"
          data-zoom={zoom}
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <Photo key={entry.item.id} item={entry.item} variant="full" showCaption />
        </div>
      </div>
      <div className="viewer__status" aria-live="polite">
        <Icon name="image" size={16} />
        <span className="viewer__caption">{caption}</span>
        {entry.albumTitle && entry.albumTitle !== caption ? (
          <span className="viewer__album">{entry.albumTitle}</span>
        ) : null}
      </div>
    </div>
  );
}
