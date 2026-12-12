# Lovable prompt — redeploy `dua-requests` (copy everything below)

> Status 2026-12-11: Lovable fixed the live function in place (kept dashboard reply/archive/reopen).
> Verified: missing name / `name:null` → HTTP 200; short token → `fields`; 6th create/24h → `429 rate_limited`.
> App client omits `name:null`, validates `client_token` shape, and surfaces rate-limit copy.

```text
Build mode. Redeploy ONLY the Edge Function `dua-requests` for project `sifmemjhejnopduwoajr`.

## Confirmed production bug (do not argue with this)
Live endpoint:
POST https://sifmemjhejnopduwoajr.supabase.co/functions/v1/dua-requests

Current deployed behavior:
- create with `"name": null` returns HTTP 400 `{"error":"fields"}`
- create with `name` omitted OR `name: ""` OR `name: "Test"` succeeds
- list works

That means production `dua-requests` is an OLD / DIFFERENT implementation than the repo source.
It is breaking the Android/iOS app create path because the mobile client used to send `name: null` for anonymous requests.

## Required outcome after deploy
1. `action: "create"` MUST accept anonymous payloads even when `name` is missing, null, or blank.
2. Never return `{"error":"fields"}` for null `name`.
3. Persist and return: id, category, gender, responder/responder_id, responder_name, message, reply/response, replied_at/answered_at, status, created_at.
4. Keep `action: "list"` and `action: "register_push"` working.
5. Use service role for DB writes. Do not require end-user JWT auth for create/list/register_push (client_token based).

## Exact create contract the mobile app sends NOW
```json
{
  "action": "create",
  "client_token": "<opaque device token>",
  "category": "dua" | "advice" | "personal" | "other",
  "gender": "male" | "female",
  "responder": "qari_syed_safiullah_shirzadi" | "syed_abdul_baqi_shirzadi" | null,
  "message": "<trimmed text>"
}
```
Notes:
- `name` may be omitted (preferred). If present, only a non-empty string means named; null/blank means anonymous.
- Also accept legacy aliases: `responder_id` as alias of `responder`.

## Exact success response shape expected by mobile
```json
{
  "request": {
    "id": "<uuid>",
    "name": null,
    "category": "dua",
    "gender": "male",
    "responder": "qari_syed_safiullah_shirzadi",
    "responder_name": "قاری سید صفی‌الله شیرزادی",
    "message": "...",
    "reply": null,
    "replied_at": null,
    "status": "pending",
    "created_at": "<iso>"
  }
}
```

## Source of truth
Replace the entire `dua-requests` function body with the repo file:
`supabase/functions/dua-requests/index.ts`
(same content also mirrored at `supabase/imports/lovable-upload/functions/dua-requests/index.ts`).

Key implementation rules from that source:
- CORS allow POST/OPTIONS + authorization/apikey/content-type
- create validates only `client_token` + non-empty `message`
- insert into `dua_requests` with service role
- map DB `response` → client `reply`, `answered_at` → `replied_at`, `responder_id` → `responder`
- status map: answered→replied, closed→archived, else pending
- register_push upserts `user_metadata` with device_token + optional app_language

## Verification after deploy (run these exact curls)
Use the project anon key as Bearer + apikey.

A) MUST succeed (anonymous, no name field):
```bash
curl -sS -X POST "$URL" \
  -H "Authorization: Bearer $ANON" -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"action":"create","client_token":"lovable_verify_1","category":"dua","gender":"male","responder":"qari_syed_safiullah_shirzadi","message":"Lovable verify anonymous create without name field."}'
```
Expect HTTP 200 and `request.id`.

B) MUST succeed (explicit null name — regression guard):
```bash
curl -sS -X POST "$URL" \
  -H "Authorization: Bearer $ANON" -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"action":"create","client_token":"lovable_verify_2","name":null,"category":"advice","gender":"female","responder":"syed_abdul_baqi_shirzadi","message":"Lovable verify null name must not return fields error."}'
```
Expect HTTP 200. MUST NOT return `{"error":"fields"}`.

C) list must include the created rows for that client_token.

## Do NOT
- Do not deploy `dua-autonomous`
- Do not change table schema unless a missing column blocks insert (`gender`, `responder_id`, `responder_name` should already exist)
- Do not require a `name` string
- Do not leave the old function that returns `error: "fields"` for null name

After deploy, paste the three curl results here.
```
