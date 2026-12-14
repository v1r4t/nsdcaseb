import { useEffect, useState } from 'react';
import type { MediaItem } from '../../lib/media';
import {
  galleryFullSources,
  galleryTileSources,
  galleryVariantDimensions,
} from '../../lib/image-variants';

interface PhotoProps {
  item: MediaItem;
  variant?: 'thumb' | 'full';
  showCaption?: boolean;
}

const THUMB_SIZES = '(max-width: 720px) 40vw, 160px';
const FULL_SIZES = '(max-width: 900px) 90vw, 720px';

export default function Photo({ item, variant = 'thumb', showCaption = false }: PhotoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.url, item.variants, variant]);

  const sources =
    variant === 'full'
      ? galleryFullSources(item.url, item.variants)
      : galleryTileSources(item.url, item.variants);
  const dimensions = galleryVariantDimensions(item.variants, variant);
  const label = item.caption || item.title || 'NSDC archive photo';
  // The viewer's primary image (full variant) loads eagerly; grid tiles stay lazy.
  const isPrimary = variant === 'full';

  return (
    <div className={`photo photo--${variant} ${failed ? 'photo--fallback' : ''}`}>
      {failed ? (
        <span>{showCaption ? label : 'NSDC'}</span>
      ) : (
        <img
          src={sources.src}
          srcSet={sources.srcSet}
          sizes={isPrimary ? FULL_SIZES : THUMB_SIZES}
          alt={isPrimary ? label : ''}
          loading={isPrimary ? 'eager' : 'lazy'}
          decoding="async"
          width={dimensions?.width}
          height={dimensions?.height}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
