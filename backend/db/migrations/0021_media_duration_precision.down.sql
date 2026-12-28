-- Back to whole seconds; fractional lengths are rounded.
ALTER TABLE media_assets
  ALTER COLUMN duration_sec TYPE integer USING round(duration_sec)::integer;
