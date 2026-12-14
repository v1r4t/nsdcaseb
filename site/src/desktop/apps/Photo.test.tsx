import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MediaItem } from '../../lib/media';
import Photo from './Photo';

const variants = {
  thumb: 'https://cdn.example/gallery/p1/photo-thumb.webp',
  full: 'https://cdn.example/gallery/p1/photo-full.webp',
};

function mediaItem(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'p1',
    type: 'image',
    url: 'https://cdn.example/gallery/p1/photo.webp',
    title: 'Photo title',
    caption: 'Photo caption',
    sort_order: 0,
    variants: null,
    ...overrides,
  };
}

function image(container: HTMLElement): HTMLImageElement {
  const node = container.querySelector('img');
  if (!node) throw new Error('Expected a rendered image');
  return node;
}

describe('Photo', () => {
  it('renders responsive tile attributes with lazy loading and async decoding', () => {
    const item = mediaItem({ variants });
    const { container } = render(<Photo item={item} />);

    const img = image(container);
    expect(img).toHaveAttribute('src', variants.thumb);
    expect(img).toHaveAttribute(
      'srcset',
      `${variants.thumb} 640w, ${variants.full} 1600w`,
    );
    expect(img).toHaveAttribute('sizes', '(max-width: 720px) 40vw, 160px');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('alt', '');
    expect(img).not.toHaveAttribute('width');
    expect(img).not.toHaveAttribute('height');
  });

  it('renders the viewer image eagerly with full sizes and caption alt', () => {
    const item = mediaItem({ variants });
    const { container } = render(<Photo item={item} variant="full" showCaption />);

    const img = image(container);
    expect(img).toHaveAttribute('src', variants.full);
    expect(img).toHaveAttribute(
      'srcset',
      `${variants.thumb} 640w, ${variants.full} 1600w`,
    );
    expect(img).toHaveAttribute('sizes', '(max-width: 900px) 90vw, 720px');
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('alt', 'Photo caption');
  });

  it('sets width and height from variant metadata, preferring per-variant dimensions', () => {
    const item = mediaItem({
      variants: {
        ...variants,
        width: 1600,
        height: 900,
        thumbWidth: 640,
        thumbHeight: 360,
      },
    });
    const { container, rerender } = render(<Photo item={item} />);

    expect(image(container)).toHaveAttribute('width', '640');
    expect(image(container)).toHaveAttribute('height', '360');

    rerender(<Photo item={item} variant="full" showCaption />);
    expect(image(container)).toHaveAttribute('width', '1600');
    expect(image(container)).toHaveAttribute('height', '900');
  });

  it('falls back to a text placeholder when the image fails to load', () => {
    const item = mediaItem({ variants });
    const { container, rerender } = render(<Photo item={item} />);
    fireEvent.error(image(container));

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.photo--fallback')).toHaveTextContent('NSDC');

    rerender(<Photo item={item} variant="full" showCaption />);
    fireEvent.error(image(container));

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.photo--fallback')).toHaveTextContent('Photo caption');
  });

  it('resets the failure state when url, variants, or variant changes', () => {
    const first = mediaItem({ variants });
    const { container, rerender } = render(<Photo item={first} />);
    fireEvent.error(image(container));
    expect(container.querySelector('img')).toBeNull();

    const changedUrl = { ...first, url: 'https://cdn.example/gallery/p1/new.webp' };
    rerender(<Photo item={changedUrl} />);
    expect(image(container)).toHaveAttribute('src', variants.thumb);

    fireEvent.error(image(container));
    expect(container.querySelector('img')).toBeNull();

    const changedVariants = {
      ...changedUrl,
      variants: { thumb: 'https://cdn.example/t2.webp', full: 'https://cdn.example/f2.webp' },
    };
    rerender(<Photo item={changedVariants} />);
    expect(image(container)).toHaveAttribute('src', 'https://cdn.example/t2.webp');

    fireEvent.error(image(container));
    expect(container.querySelector('img')).toBeNull();

    rerender(<Photo item={changedVariants} variant="full" showCaption />);
    expect(image(container)).toHaveAttribute('src', 'https://cdn.example/f2.webp');
  });
});
