# Lovable prompt — dua reply push (copy everything below)

```text
Build mode. Verify and harden Expo push for Dua reply notifications on project `sifmemjhejnopduwoajr`.

## Goal
When an admin/scholar replies to a dua request, the phone user must get a heads-up notification (sound + vibration), same urgency feel as prayer alerts — not a silent database update.

## Required send path
Every dashboard Reply / Answer action MUST go through Edge Function `dua-admin` with `action: "update"` (do not write `dua_requests.response` from the dashboard UI alone).

After a successful update, `dua-admin` must:
1. Load `dua_requests.user_id`
2. Load `user_metadata` for that `user_id` (`device_token`, `notification_enabled`, `app_language`)
3. If `device_token` exists and notifications are enabled, POST to `https://exp.host/--/api/v2/push/send` with:

```json
{
  "to": "<device_token>",
  "title": "<localized title>",
  "body": "<localized body>",
  "sound": "default",
  "priority": "high",
  "channelId": "dua-replies",
  "ttl": 604800,
  "data": {
    "type": "dua_reply",
    "id": "<request uuid>",
    "requestId": "<request uuid>",
    "userId": "<client token>",
    "playSound": true
  }
}
```

## Android FCM
Remote push only works if Expo/EAS Android credentials include FCM (`google-services.json` / FCM server key). Local debug APKs without FCM cannot obtain `ExponentPushToken`. Confirm production/preview builds have FCM configured in EAS credentials.

## Do NOT
- Do not deploy `dua-autonomous`
- Do not drop `channelId: "dua-replies"`
- Do not omit `playSound: true` in data
- Do not skip push silently without logging when token is missing (log `no device token` with user_id)

## Source of truth
Repo file: `supabase/functions/dua-admin/index.ts`
(mirrored at `supabase/imports/lovable-upload/functions/dua-admin/index.ts`)

If the live dashboard replies through a different function, either:
A) route replies through `dua-admin` update, or
B) copy the same Expo push block into that reply path.

## Verification
1. Pick a request whose `user_metadata.device_token` is non-null for that `user_id`.
2. Reply from the dashboard.
3. Confirm Expo push API returns ok / ticket in function logs.
4. Phone should show heads-up on channel `dua-replies`.

Paste: (a) which function sends the reply, (b) one Expo push log line, (c) whether `playSound: true` is in the payload.
```
