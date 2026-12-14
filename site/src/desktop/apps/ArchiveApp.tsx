import { useState } from 'react';
import { listMedia } from '../../lib/media';
import type { MediaAlbum, MediaItem } from '../../lib/media';
import { useAsync } from '../lib/useAsync';
import Explorer from '../os/Explorer';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';
import Photo from './Photo';

interface Entry {
  item: MediaItem;
  albumTitle: string;
}

export default function ArchiveApp({ windowId }: { windowId: string }) {
  const { data, error, loading, reload } = useAsync(listMedia, []);
  const albums: MediaAlbum[] = data?.albums ?? [];
  const [albumId, setAlbumId] = useState<'all' | string>('all');
  const { openApp } = useWindows();

  const entries: Entry[] = albums
    .filter((album) => albumId === 'all' || album.id === albumId)
    .flatMap((album) => album.items.map((item) => ({ item, albumTitle: album.title })));

  const openEntry = (entry: Entry) => {
    if (entry.item.type === 'video') {
      window.open(entry.item.url, '_blank', 'noopener,noreferrer');
      return;
    }
    const photosOnly = entries.filter((candidate) => candidate.item.type === 'image' && candidate.item.url);
    const photoIndex = photosOnly.findIndex((candidate) => candidate.item.id === entry.item.id);
    openApp('photoViewer', {
      params: { entries: photosOnly, index: Math.max(0, photoIndex) },
    });
  };

  return (
    <Explorer
      heading="Archive"
      activeKey="archive"
      windowId={windowId}
      statusLeft={loading ? 'Loading…' : `${entries.length} object(s)`}
      statusMiddle="My Computer"
      toolbarExtra={
        <label className="explorer__filter">
          Show:
          <select
            className="select98"
            aria-label="Filter photos by album"
            value={albumId}
            onChange={(event) => setAlbumId(event.target.value)}
          >
            <option value="all">All albums</option>
            {albums.map((album) => (
              <option key={album.id} value={album.id}>
                {album.title}
              </option>
            ))}
          </select>
        </label>
      }
    >
      {loading ? (
        <p className="placeholder__hint">Loading archive…</p>
      ) : error ? (
        <div>
          <p className="placeholder__hint">The server did not answer. Try again.</p>
          <Button onClick={reload}>Retry</Button>
        </div>
      ) : entries.length === 0 ? (
        <p className="placeholder__hint">No photos in this album yet.</p>
      ) : (
        <div className="thumb-grid" role="group" aria-label="Photos">
          {entries.map((entry) => (
            <button
              key={entry.item.id}
              type="button"
              className="thumb"
              aria-label={`Open ${entry.item.type === 'video' ? 'video' : 'photo'}: ${
                entry.item.caption || entry.item.title || entry.albumTitle
              }`}
              onClick={() => openEntry(entry)}
            >
              {entry.item.type === 'image' ? (
                <Photo item={entry.item} variant="thumb" />
              ) : (
                <span className="photo photo--thumb photo--fallback">
                  <span>{entry.item.title || 'Video'}</span>
                </span>
              )}
              <span className="thumb__caption">
                {entry.item.caption || entry.item.title || 'Untitled'}
              </span>
              <span className="thumb__meta">
                <Icon name={entry.item.type === 'video' ? 'speaker' : 'image'} size={12} />{' '}
                {entry.albumTitle}
              </span>
            </button>
          ))}
        </div>
      )}
    </Explorer>
  );
}
