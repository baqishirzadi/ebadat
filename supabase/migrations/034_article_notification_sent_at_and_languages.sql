-- Manual article notifications: track when a push was sent, and allow
-- arabic / turkish / english article languages from the admin composer.

ALTER TABLE public.articles
  ADD COLUMN IF NOT EXISTS notification_sent_at TIMESTAMPTZ;

DO $$
DECLARE
  _constraint RECORD;
BEGIN
  FOR _constraint IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.articles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%language%'
  LOOP
    EXECUTE format('ALTER TABLE public.articles DROP CONSTRAINT IF EXISTS %I', _constraint.conname);
  END LOOP;
END $$;

ALTER TABLE public.articles
  ADD CONSTRAINT articles_language_check
  CHECK (language IN ('dari', 'pashto', 'arabic', 'turkish', 'english'));
