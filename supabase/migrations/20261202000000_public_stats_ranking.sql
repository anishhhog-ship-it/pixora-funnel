-- Home page "Live numbers": admin-entered "#1 ranked" proof fields.
--
-- The home page shows "Businesses ranked #1 locally" only when all three
-- fields are set, with a footnote naming the search and the check date.
-- Values are edited from /admin/public-numbers (super admin, audited).
--
-- Also removes write privileges that browser roles never needed. RLS already
-- blocked inserts/updates (only a SELECT policy exists), but TRUNCATE bypasses
-- RLS, so revoke it explicitly. All writes go through the service role.

ALTER TABLE public.platform_stats
  ADD COLUMN IF NOT EXISTS ranked_first_count integer,
  ADD COLUMN IF NOT EXISTS ranked_first_search text,
  ADD COLUMN IF NOT EXISTS ranked_first_checked_on date;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_stats_ranked_first_count_check') THEN
    ALTER TABLE public.platform_stats
      ADD CONSTRAINT platform_stats_ranked_first_count_check CHECK (ranked_first_count IS NULL OR ranked_first_count >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_stats_ranked_first_search_check') THEN
    ALTER TABLE public.platform_stats
      ADD CONSTRAINT platform_stats_ranked_first_search_check CHECK (ranked_first_search IS NULL OR char_length(ranked_first_search) BETWEEN 3 AND 200);
  END IF;
END $$;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.platform_stats FROM anon, authenticated;
