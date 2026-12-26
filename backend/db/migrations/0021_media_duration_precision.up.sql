-- 0021_media_duration_precision (DEC-0037): store video length to the
-- millisecond. Cloudinary reports fractional seconds (e.g. 4.871), which the
-- integer column rejected, so no video could be registered. The 30-second
-- limit (with 0.5 s tolerance) also needs the exact value: a 30.4 s clip is
-- accepted and a 30.6 s clip is not.
ALTER TABLE media_assets
  ALTER COLUMN duration_sec TYPE numeric(8, 3) USING duration_sec::numeric(8, 3);
