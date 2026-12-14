import { useEffect, useState } from 'react';
import type { MediaItem } from '../../lib/media';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';
import Photo from './Photo';

interface Entry {
  item: MediaItem;
  albumTitle: string;
}

interface ViewerParams {
  entries?: Entry[];
  index?: number;
}

export default function PhotoViewerApp({
  windowId,
  params,
}: {
  windowId: string;
  params?: ViewerParams | null;
}) {
  const { closeWindow } = useWindows();
  const entries = (params?.entries ?? []).filter((entry) => entry.item.type === 'image');
  const initial = Math.max(0, Math.min(params?.index ?? 0, Math.max(0, entries.length - 1)));
  const [index, setIndex] = useState(initial);
  const entry = entries[index];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeWindow(windowId);
      if (event.key === 'ArrowLeft') setIndex((current) => (current - 1 + entries.length) % entries.length);
      if (event.key === 'ArrowRight') setIndex((current) => (current + 1) % entries.length);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [closeWindow, entries.length, windowId]);

  if (!entry) {
    return <div className="viewer__status">No photos in this archive.</div>;
  }

  return (
    <div className="viewer">
      <div className="viewer__toolbar">
        <Button
          aria-label="Previous photo"
          disabled={entries.length < 2}
          onClick={() => setIndex((current) => (current - 1 + entries.length) % entries.length)}
        >
          ◀
        </Button>
        <Button
          aria-label="Next photo"
          disabled={entries.length < 2}
          onClick={() => setIndex((current) => (current + 1) % entries.length)}
        >
          ▶
        </Button>
        <span className="viewer__count">
          {index + 1} of {entries.length}
        </span>
      </div>
      <div className="viewer__stage">
        <Photo item={entry.item} variant="full" showCaption />
      </div>
      <div className="viewer__status">
        <Icon name="image" size={16} /> {entry.item.caption || entry.item.title || entry.albumTitle}
      </div>
    </div>
  );
}
