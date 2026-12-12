# Lovable prompt — article of the day push (copy everything below)

```text
Build mode. Update Expo push for the manual “article of the day” on project `sifmemjhejnopduwoajr`.

## Goal
When an admin publishes an article from the app (Edge Function `article-admin`, action `publish_article`), every user with notifications enabled must receive a heads-up push.

Lock-screen title (exact Dari): مقاله روز رسید
Lock-screen body: the article title.
Tapping the push opens the article. Keep data.type = "article_published" and data.articleId.

Still allow only one article push per Asia/Kabul calendar day. A second publish the same day must stay published and return dailyLimitReached without sending another push.

## SQL first
Run this on the live database before deploying the function. Without `notification_sent_at`, publish marks the article published and then fails the push.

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

## Function
Replace Edge Function `article-admin` with the repo file `supabase/functions/article-admin/index.ts`.

Secret `ARTICLE_ADMIN_PIN` must stay set (same value as today, `0852` if that is the current admin PIN).

`publish_article` and `retry_article_notification` must:
1. Set published=true, draft=false, and published_at if it was null.
2. Skip the push when notification_sent is already true.
3. Skip the push when another article already has notification_sent=true and notification_sent_at on today’s Asia/Kabul date.
4. Load every user_metadata row where notification_enabled = true and device_token is not null. Page with range() in batches of 1000 until a short page. Dedupe tokens. Do not stop at the default 1000-row cap.
5. POST to https://exp.host/--/api/v2/push/send in batches of 100:

{
  "to": "<device_token>",
  "title": "مقاله روز رسید",
  "body": "<article title>",
  "sound": "default",
  "priority": "high",
  "ttl": 604800,
  "data": {
    "type": "article_published",
    "articleId": "<article uuid>",
    "writerName": "<author name>"
  }
}

6. Set notification_sent=true and notification_sent_at=now() only when Expo did not fail the request and at least one ticket is ok.
7. If the token list is empty, do not set notification_sent. Return emptyAudience so the admin can retry later.

## Do NOT
- Do not add a new Android channelId. Current installs have not created that channel, and Android drops those notifications.
- Do not filter recipients by article language or app_language. Everyone gets the same Dari title.
- Do not send the push from create_article. Only publish_article and retry_article_notification send it.
- Do not remove the one-push-per-Kabul-day limit.

## Verification
1. Confirm articles.notification_sent_at exists.
2. Publish one article from the app admin screen (PIN, then انتشار).
3. Function logs show Expo tickets and a sent count equal to the opted-in token count, not capped at 1000.
4. A phone with notification_enabled=true shows title مقاله روز رسید and the article title, with sound.
5. A second publish on the same Kabul day returns dailyLimitReached and does not send another push.

Paste back: (a) confirmation the SQL ran, (b) one Expo push log line, (c) sent count versus user_metadata token count.
```
