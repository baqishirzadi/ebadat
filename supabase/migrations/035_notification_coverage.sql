-- 90-day Adhan/Hadith coverage uploaded by the app, plus a send log so
-- local notifications and server pushes never double-fire the same event.

CREATE TABLE IF NOT EXISTS notification_coverage (
  user_id TEXT PRIMARY KEY,
  device_token TEXT,
  notification_enabled BOOLEAN NOT NULL DEFAULT true,
  app_language TEXT,
  city_key TEXT,
  timezone TEXT,
  platform TEXT,
  adhan_master_enabled BOOLEAN NOT NULL DEFAULT true,
  adhan_prefs JSONB NOT NULL DEFAULT '{}'::jsonb,
  hadith_enabled BOOLEAN NOT NULL DEFAULT true,
  hadith_hour INTEGER NOT NULL DEFAULT 8,
  hadith_minute INTEGER NOT NULL DEFAULT 0,
  local_adhan_until TIMESTAMPTZ,
  local_hadith_until TIMESTAMPTZ,
  horizon_end TIMESTAMPTZ,
  days JSONB NOT NULL DEFAULT '[]'::jsonb,
  hadith_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  coverage_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_coverage_token
  ON notification_coverage (device_token)
  WHERE device_token IS NOT NULL AND notification_enabled = true;

CREATE TABLE IF NOT EXISTS notification_push_log (
  user_id TEXT NOT NULL,
  event_key TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_notification_push_log_sent_at
  ON notification_push_log (sent_at);

ALTER TABLE notification_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_push_log ENABLE ROW LEVEL SECURITY;

-- Clients upload through the notification-coverage Edge Function (service role).
-- Direct anon writes stay closed.

COMMENT ON TABLE notification_coverage IS
  'Per-device 90-day prayer/hadith timetable and local notification coverage window.';
COMMENT ON TABLE notification_push_log IS
  'Idempotency log for server Adhan/Hadith pushes after the local window expires.';

-- Cron (run in the SQL editor after the function is deployed):
-- select cron.schedule(
--   'notification-dispatch-every-minute',
--   '* * * * *',
--   $$
--   select net.http_post(
--     url := 'https://sifmemjhejnopduwoajr.supabase.co/functions/v1/notification-dispatch',
--     headers := '{"Content-Type":"application/json","Authorization":"Bearer CRON_SECRET"}'::jsonb,
--     body := '{"action":"dispatch"}'::jsonb
--   );
--   $$
-- );
