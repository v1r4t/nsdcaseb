import { useState } from 'react';
import type { MediaItem } from '../../lib/media';
import { galleryFullSources, galleryTileSources } from '../../lib/image-variants';

interface PhotoProps {
  item: MediaItem;
  variant?: 'thumb' | 'full';
  showCaption?: boolean;
}

export default function Photo({ item, variant = 'thumb', showCaption = false }: PhotoProps) {
  const [failed, setFailed] = useState(false);
  const sources =
    variant === 'full'
      ? galleryFullSources(item.url, item.variants)
      : galleryTileSources(item.url, item.variants);
  const label = item.caption || item.title || 'NSDC archive photo';

  return (
    <div className={`photo photo--${variant} ${failed ? 'photo--fallback' : ''}`}>
      {failed ? (
        <span>{showCaption ? label : 'NSDC 96'}</span>
      ) : (
        <img
          src={sources.src}
          srcSet={sources.srcSet}
          sizes={variant === 'thumb' ? '(max-width: 720px) 40vw, 160px' : '(max-width: 900px) 90vw, 720px'}
          alt={variant === 'full' ? label : ''}
          loading={variant === 'thumb' ? 'lazy' : 'eager'}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
