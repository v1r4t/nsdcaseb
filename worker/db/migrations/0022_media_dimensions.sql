-- Intrinsic pixel dimensions of the uploaded gallery photo's original.
-- Both columns are nullable: URL-based and legacy rows stay NULL, so the
-- client falls back to the natural image size. Additive only.

ALTER TABLE media_items ADD COLUMN width INTEGER;
ALTER TABLE media_items ADD COLUMN height INTEGER;
