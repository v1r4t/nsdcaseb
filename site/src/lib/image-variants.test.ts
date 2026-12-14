import { describe, expect, it } from 'vitest';
import {
  buildSrcSet,
  GALLERY_DIMENSION_STEPS,
  GALLERY_FULL_WIDTH,
  GALLERY_MIN_WIDTH,
  GALLERY_QUALITIES,
  GALLERY_SOURCE_MAX_BYTES,
  galleryCompressionPlan,
  galleryFullSources,
  galleryNeedsCompression,
  galleryPhotoFilename,
  galleryTileSources,
  galleryVariantDimensions,
  galleryVariantSrcSet,
  GalleryPhotoError,
  generatePosterVariants,
  posterSources,
  posterVariantSrcSet,
  PosterVariantError,
  prepareGalleryPhoto,
  scaledSize,
} from './image-variants';

const variants = {
  thumb: 'https://cdn.example/events/e1/poster-thumb.webp',
  full: 'https://cdn.example/events/e1/poster-full.webp',
};

describe('scaledSize', () => {
  it('caps wide images at the target width, preserving aspect', () => {
    expect(scaledSize(3200, 1600, 640)).toEqual({ width: 640, height: 320 });
  });

  it('never upscales a small source', () => {
    expect(scaledSize(480, 270, 640)).toEqual({ width: 480, height: 270 });
  });

  it('keeps a ratio correct for tall posters', () => {
    expect(scaledSize(1000, 1500, 640)).toEqual({ width: 640, height: 960 });
  });
});

describe('buildSrcSet', () => {
  it('orders candidates from smallest to largest width', () => {
    expect(
      buildSrcSet([
        { url: 'https://cdn.example/full.webp', width: 1600 },
        { url: 'https://cdn.example/thumb.webp', width: 640 },
      ]),
    ).toBe('https://cdn.example/thumb.webp 640w, https://cdn.example/full.webp 1600w');
  });

  it('dedupes repeated URLs, keeping the largest declared width', () => {
    expect(
      buildSrcSet([
        { url: 'https://cdn.example/photo.webp', width: 640 },
        { url: 'https://cdn.example/photo.webp', width: 1600 },
        { url: 'https://cdn.example/photo.webp', width: 640 },
      ]),
    ).toBe('https://cdn.example/photo.webp 1600w');
  });

  it('skips missing or invalid candidates and returns undefined when none remain', () => {
    expect(buildSrcSet([])).toBeUndefined();
    expect(
      buildSrcSet([
        null,
        undefined,
        { url: '', width: 640 },
        { url: 'https://cdn.example/no-width.webp' },
        { url: 'https://cdn.example/zero.webp', width: 0 },
        { url: 'https://cdn.example/negative.webp', width: -10 },
        { url: 'https://cdn.example/nan.webp', width: Number.NaN },
      ]),
    ).toBeUndefined();
    expect(
      buildSrcSet([
        null,
        { url: '  https://cdn.example/only.webp  ', width: 640 },
        { url: '', width: 1600 },
      ]),
    ).toBe('https://cdn.example/only.webp 640w');
  });

  it('rejects Infinity, NaN, and non-number widths or URLs', () => {
    expect(
      buildSrcSet([
        { url: 'https://cdn.example/inf.webp', width: Number.POSITIVE_INFINITY },
        { url: 'https://cdn.example/ninf.webp', width: Number.NEGATIVE_INFINITY },
        { url: 'https://cdn.example/nan.webp', width: Number.NaN },
        { url: 'https://cdn.example/string.webp', width: '640' as unknown as number },
        { url: 123 as unknown as string, width: 640 },
      ]),
    ).toBeUndefined();
  });

  it('rounds fractional widths before sorting descriptors', () => {
    expect(
      buildSrcSet([
        { url: 'https://cdn.example/large.webp', width: 1600.4 },
        { url: 'https://cdn.example/small.webp', width: 640.6 },
      ]),
    ).toBe('https://cdn.example/small.webp 641w, https://cdn.example/large.webp 1600w');
  });
});

describe('galleryVariantDimensions', () => {
  it('is undefined when the metadata carries no usable size', () => {
    expect(galleryVariantDimensions(null, 'thumb')).toBeUndefined();
    expect(galleryVariantDimensions({ thumb: 't', full: 'f' }, 'thumb')).toBeUndefined();
    expect(
      galleryVariantDimensions({ thumb: 't', full: 'f', width: 0, height: 480 }, 'full'),
    ).toBeUndefined();
  });

  it('prefers per-variant dimensions and falls back to shared metadata', () => {
    const meta = {
      thumb: 't',
      full: 'f',
      width: 1600,
      height: 900,
      thumbWidth: 640,
      thumbHeight: 360,
    };
    expect(galleryVariantDimensions(meta, 'thumb')).toEqual({ width: 640, height: 360 });
    expect(galleryVariantDimensions(meta, 'full')).toEqual({ width: 1600, height: 900 });
  });
});

describe('posterVariantSrcSet', () => {
  it('emits 640w and 1600w candidates', () => {
    expect(posterVariantSrcSet(variants)).toBe(`${variants.thumb} 640w, ${variants.full} 1600w`);
  });

  it('is undefined without variants', () => {
    expect(posterVariantSrcSet(null)).toBeUndefined();
    expect(posterVariantSrcSet(undefined)).toBeUndefined();
  });

  it('uses provided widths and falls back for invalid widths', () => {
    expect(posterVariantSrcSet({ ...variants, thumbWidth: 480, fullWidth: 1200 })).toBe(
      `${variants.thumb} 480w, ${variants.full} 1200w`,
    );
    expect(posterVariantSrcSet({ ...variants, thumbWidth: 0, fullWidth: Number.NaN })).toBe(
      `${variants.thumb} 640w, ${variants.full} 1600w`,
    );
  });

  it('dedupes identical URLs and ignores blank URLs', () => {
    expect(posterVariantSrcSet({ thumb: variants.full, full: variants.full })).toBe(
      `${variants.full} 1600w`,
    );
    expect(posterVariantSrcSet({ thumb: '   ', full: variants.full })).toBeUndefined();
    expect(posterVariantSrcSet({ thumb: variants.thumb, full: '  ' })).toBeUndefined();
  });
});

describe('posterSources', () => {
  it('returns null without a poster', () => {
    expect(posterSources(null, variants)).toBeNull();
    expect(posterSources('', variants)).toBeNull();
  });

  it('falls back to the original when an old poster has no variants', () => {
    expect(posterSources('https://cdn.example/events/e1/poster.webp', null)).toEqual({
      src: 'https://cdn.example/events/e1/poster.webp',
      srcSet: undefined,
    });
  });

  it('keeps the original as src and lists variants in srcSet', () => {
    expect(posterSources('https://cdn.example/events/e1/poster.webp', variants)).toEqual({
      src: 'https://cdn.example/events/e1/poster.webp',
      srcSet: posterVariantSrcSet(variants),
    });
  });
});

describe('galleryVariantSrcSet', () => {
  const gallery = {
    thumb: 'https://cdn.example/gallery/g1/photo-thumb.webp',
    full: 'https://cdn.example/gallery/g1/photo-full.webp',
  };

  it('emits 640w and 1600w candidates', () => {
    expect(galleryVariantSrcSet(gallery)).toBe(`${gallery.thumb} 640w, ${gallery.full} 1600w`);
  });

  it('is undefined when either half is missing', () => {
    expect(galleryVariantSrcSet(null)).toBeUndefined();
    expect(galleryVariantSrcSet({ thumb: gallery.thumb, full: '' })).toBeUndefined();
  });

  it('uses provided widths and falls back for invalid widths', () => {
    expect(galleryVariantSrcSet({ ...gallery, thumbWidth: 480, fullWidth: 1200 })).toBe(
      `${gallery.thumb} 480w, ${gallery.full} 1200w`,
    );
    expect(galleryVariantSrcSet({ ...gallery, thumbWidth: 0, fullWidth: Number.POSITIVE_INFINITY })).toBe(
      `${gallery.thumb} 640w, ${gallery.full} 1600w`,
    );
  });

  it('dedupes identical URLs and ignores blank URLs', () => {
    expect(galleryVariantSrcSet({ thumb: gallery.full, full: gallery.full })).toBe(
      `${gallery.full} 1600w`,
    );
    expect(galleryVariantSrcSet({ thumb: '   ', full: gallery.full })).toBeUndefined();
    expect(galleryVariantSrcSet({ thumb: gallery.thumb, full: '   ' })).toBeUndefined();
  });
});

describe('galleryTileSources', () => {
  const original = 'https://cdn.example/gallery/g1/photo.webp';

  it('uses the thumb as src so a no-srcset browser never pulls the original', () => {
    expect(galleryTileSources(original, variants)).toEqual({
      src: variants.thumb,
      srcSet: galleryVariantSrcSet(variants),
    });
  });

  it('falls back to the original for URL-based or legacy items', () => {
    expect(galleryTileSources(original, undefined)).toEqual({ src: original, srcSet: undefined });
    expect(galleryTileSources(original, null)).toEqual({ src: original, srcSet: undefined });
  });
});

describe('galleryFullSources', () => {
  const original = 'https://cdn.example/gallery/g1/photo.webp';

  it('uses the capped-1600w full variant as src', () => {
    expect(galleryFullSources(original, variants)).toEqual({
      src: variants.full,
      srcSet: galleryVariantSrcSet(variants),
    });
  });

  it('falls back to the original when there are no variants', () => {
    expect(galleryFullSources(original, null)).toEqual({ src: original, srcSet: undefined });
  });
});

describe('generatePosterVariants', () => {
  it('rejects non-image input before touching canvas', async () => {
    const file = new Blob(['not an image'], { type: 'text/plain' });
    const err = await generatePosterVariants(file).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PosterVariantError);
    expect((err as PosterVariantError).code).toBe('not_an_image');
  });
});

describe('galleryNeedsCompression', () => {
  it('only compresses sources above the 10 MB cap', () => {
    expect(GALLERY_SOURCE_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(galleryNeedsCompression(GALLERY_SOURCE_MAX_BYTES - 1)).toBe(false);
    expect(galleryNeedsCompression(GALLERY_SOURCE_MAX_BYTES)).toBe(false);
    expect(galleryNeedsCompression(GALLERY_SOURCE_MAX_BYTES + 1)).toBe(true);
  });
});

describe('galleryCompressionPlan', () => {
  it('tries quality 0.82, 0.7, 0.6 at the capped width before stepping down', () => {
    const plan = galleryCompressionPlan(2400);
    expect(plan.slice(0, 4)).toEqual([
      { width: GALLERY_FULL_WIDTH, quality: 0.82 },
      { width: GALLERY_FULL_WIDTH, quality: 0.7 },
      { width: GALLERY_FULL_WIDTH, quality: 0.6 },
      { width: 1280, quality: 0.82 },
    ]);
    expect(plan[plan.length - 1]).toEqual({ width: GALLERY_MIN_WIDTH, quality: 0.6 });
  });

  it('steps through the explicit dimension ladder', () => {
    const widths = [...new Set(galleryCompressionPlan(4000).map((attempt) => attempt.width))];
    expect(widths).toEqual([...GALLERY_DIMENSION_STEPS]);
  });

  it('starts at the source width when it sits between steps and never upscales', () => {
    const plan = galleryCompressionPlan(1200);
    expect(plan[0]).toEqual({ width: 1200, quality: 0.82 });
    expect(plan.every((attempt) => attempt.width <= 1200)).toBe(true);
    expect(plan[plan.length - 1]?.width).toBe(GALLERY_MIN_WIDTH);
  });

  it('keeps a source below the floor at its native width for every quality', () => {
    const plan = galleryCompressionPlan(400);
    expect(new Set(plan.map((attempt) => attempt.width))).toEqual(new Set([400]));
    expect(plan.map((attempt) => attempt.quality)).toEqual([...GALLERY_QUALITIES]);
  });

  it('handles a degenerate zero width without upscaling', () => {
    const plan = galleryCompressionPlan(0);
    expect(plan).toHaveLength(GALLERY_QUALITIES.length);
    expect(plan.every((attempt) => attempt.width === 1)).toBe(true);
  });
});

describe('galleryPhotoFilename', () => {
  it('replaces the extension with .webp but keeps dots in the stem', () => {
    expect(galleryPhotoFilename('IMG 1234.JPG')).toBe('IMG 1234.webp');
    expect(galleryPhotoFilename('a.b.png')).toBe('a.b.webp');
    expect(galleryPhotoFilename('photo')).toBe('photo.webp');
  });
});

describe('prepareGalleryPhoto', () => {
  it('rejects a non-image before attempting compression', async () => {
    const file = new File(['not an image'], 'notes.txt', { type: 'text/plain' });
    const err = await prepareGalleryPhoto(file).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GalleryPhotoError);
    expect((err as GalleryPhotoError).code).toBe('not_an_image');
  });
});
