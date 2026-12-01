# Backend + iOS App Store readiness

Cloud: `https://sifmemjhejnopduwoajr.supabase.co`  
Last live smoke: run `ADMIN_PIN=0852 npm run smoke:backend-live`  
Maestro dua UI: `npm run test:ios:dua` (iPhone Simulator)

Treat root [`PRODUCTION_READINESS_CHECK.md`](../PRODUCTION_READINESS_CHECK.md) as **stale** (Firebase-era). Use this doc + [`ios-testflight-setup.md`](ios-testflight-setup.md) + [`ios-adhan-verification.md`](ios-adhan-verification.md).

## Simulator vs physical device

| Capability | iPhone Simulator | Physical iPhone / TestFlight |
|---|---|---|
| Edge HTTP (dua create/list, mufti, dream, naat, hadith) | Yes | Yes |
| Maestro UI (onboarding, dua form, tabs) | Yes | Yes |
| Expo push token + APNs delivery | **No** (`Device.isDevice` false) | **Required** |
| Dua admin reply → push → tap opens `/dua-request/{id}` | API reply path live | Full E2E gate on device |
| Adhan CAF / Focus / reboot | Limited | Required — see ios-adhan-verification |

---

## How to re-run

```bash
# Static contracts
npm run verify:dua-bridge
npm run verify:dream-interpreter
npm run verify:support
npm run verify:ai-quota-madhhab
npm run lovable:deploy-bundle

# Live edge smoke (P0 fails exit 1)
ADMIN_PIN=0852 npm run smoke:backend-live

# Simulator Maestro
npm run test:ios:ui
npm run test:ios:dua
```

---

## P0 — block App Store submit if failing

| Check | Status (2026-12-01 smoke) | Notes |
|---|---|---|
| Project reachable + anon key | PASS | Auth health 200 |
| `dua-requests` create | PASS | Round-trip id returned |
| `dua-requests` list | PASS | Created row visible |
| `dua-requests` register_push | PASS | `user_metadata` upsert |
| `dua-client` deployed | PASS | `metadata` ok |
| `dua-admin` deployed | PASS | reply stored with `ADMIN_PIN`; Expo push needs real device token |
| `hanafi-mufti` SSE | PASS | HTTP 200 SSE |
| `dream-interpreter` SSE | PASS | HTTP 200 SSE |
| Apple Push + Time Sensitive + App Groups | Manual | [`ios-testflight-setup.md`](ios-testflight-setup.md) |
| Physical device: dua reply push + tap | Not run here | API path live; APNs E2E still needs a real iPhone |
| EAS production build (not Expo Go) | Manual | Push/Adhan need native build |

### Deploy note

`dua-client` and `dua-admin` are live on Lovable (smoke 2026-12-01). Keep sources in sync via `npm run lovable:deploy-bundle` if they change. Do **not** deploy `dua-autonomous`.

Also live: `dua-requests`, `support-admin`, `hadith-client`, `hanafi-mufti`, `dream-interpreter`, `naat-catalog`.

---

## P1 — high (user-visible cloud)

| Check | Status | Notes |
|---|---|---|
| Mufti SSE | PASS | |
| Dream SSE | PASS | `dreamInterpreterUrl` now in `app.json` / `.env` |
| Naat catalog | PASS | 1+ rows |
| Hadith `list_published` | PASS | 130 rows |
| Broadcast / article / hadith publish notify | Device | Needs admin + physical push |
| Maestro iOS suite + `ios-dua-smoke` | Flow added; **run blocked this session** | See Maestro notes below |

---

## P2 — ops / hygiene

| Check | Notes |
|---|---|
| Support-admin PIN reject without header | PASS (401) |
| Offline dua queue flush | Code path in `utils/duaSync.ts` — manual network toggle |
| Ignore Firebase leftovers | Stale `PRODUCTION_READINESS_CHECK.md` |
| Tafsir packs stay retired | `verify:anwar-tafsir` / mokhtasar scripts |

---

## Dua wiring (code map)

1. `client_token` — `utils/duaStorage.ts` (SecureStore)
2. Create / list — `utils/duaService.ts` → `POST …/dua-requests`
3. Push register — `utils/pushRegistry.ts` → `dua-client` metadata **and** `register_push`
4. Admin reply + Expo — `supabase/functions/dua-admin` → `type: "dua_reply"`
5. Tap route — `app/_layout.tsx` + `utils/duaNotifications.ts` → `/dua-request/{id}`

Simulator proves steps 1–4 APIs (and UI). Step 5 (APNs delivery + tap) needs a real device token.

---

## Device-only release gates (not Simulator)

- [ ] TestFlight install with Push capability
- [ ] Grant notifications; confirm Expo token lands in `user_metadata`
- [ ] Submit dua → admin reply → push arrives → tap opens request with reply
- [ ] Adhan CAF under Focus / reboot ([`ios-adhan-verification.md`](ios-adhan-verification.md))
- [ ] Killed-state push tap
- [ ] Real GPS / Qibla spot-check

---

## Maestro notes (2026-12-01 session)

- Added [`.maestro/ios-dua-smoke.yaml`](../.maestro/ios-dua-smoke.yaml) and `npm run test:ios:dua`.
- Live attempts on iPhone 17 Pro Max Simulator hit environment issues, not missing testIDs:
  1. Debug launch without Metro → stuck on native splash / main-thread busy for Maestro snapshots.
  2. XCTest driver disconnect / `MAESTRO_DRIVER_STARTUP_TIMEOUT`.
  3. Simulator entered **Shutting Down** mid-flow.
  4. Maestro reported **0 devices connected** despite `simctl` showing Booted.
- Re-run when: Simulator stable + Metro on `:8081` (or Release binary) + `npm run test:ios:dua`.
- Baseline `npm run test:ios:ui` failed the same splash/driver way in this session.

## Verdict

**Cloud P0 edges are green** (`dua-requests`, `dua-client`, `dua-admin`, naat, AI, hadith). **Not App Store push-ready yet** until physical iPhone dua-reply push + tap is verified. Maestro dua flow is in-repo; green Simulator run still needs a stable driver session.
