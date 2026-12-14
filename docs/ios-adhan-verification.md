# iOS Adhan Verification Checklist

Manual device tests for the iOS azan notification architecture. Run on a physical iPhone (iOS 16+) with a Release build when validating sound and Focus behavior.

## Global Maghrib policy and rolling months

For every location, the existing country-specific calculation settings are
preserved and Maghrib is exactly 5 minutes after raw API or calculated time.
Remote, cached, and offline schedules share the same adjustment, and iOS
schedules the already-adjusted value without adding another offset. Widget
fallback calculations also apply the global delay; old snapshots are migrated
without double-adjusting locations that already had it.

iOS maintains a rolling 8-day Adhan window, reduced to 4 days when early
reminders are enabled to stay below the 64-notification system limit. The
schedule is topped up on app activation, location changes, timezone changes,
permission changes, and background refresh. A full 90 days of pending iOS
notifications is neither possible nor reliable.

After this version is opened once, the app uploads a 90-day prayer and Hadith
timetable. While the local window is still valid, the phone uses local
notifications. After `local_adhan_until` / `local_hadith_until`, the
`notification-dispatch` function sends Expo pushes for the remaining days, up
to 90. The same prayer or Hadith day is never sent twice because dispatch
skips events still covered locally and records each `event_key`.

Deploy `notification-coverage` and `notification-dispatch` to the live Lovable
project, apply `035_notification_coverage.sql`, and keep the minute cron
running. Until those server pieces are live, coverage after the local window
cannot continue.

iOS does not provide Android's exact-alarm API. Validation therefore checks the
scheduled local-notification timestamp and actual delivery under the user's
permissions and Focus settings.

## Prerequisites

- City selected and notification permission granted
- Ahadith daily notifications enabled (default)
- Optional: calendar Qamari notifications enabled

## 0. Ninety-day coverage after one open

1. Install this version, grant notifications, and open the app once with a city selected.
2. Confirm `notification-coverage` accepted the upload and `horizon_end` is about 90 days ahead.
3. Leave the app closed past the local window.
4. **Expected:** Adhan and daily Hadith still arrive by Expo push, with the CAF Adhan sound, and without a duplicate local notification for the same prayer.

## 1. Pending notification budget

1. Open the app and let scheduling complete.
2. In Xcode debugger or a dev helper, call `Notifications.getAllScheduledNotificationsAsync()` and count results.
3. **Expected:** total pending ≤ 60 (azan ~40 + ahadith ~14 + calendar ≤ 6).

## 2. CAF sound (background / killed)

1. Schedule a system adhan test from Adhan settings, or wait for the next prayer.
2. Background the app (do not force-quit).
3. **Expected:** custom azan CAF plays (~18s), not the default tri-tone.

Repeat with app force-quit before fire time:

4. **Expected:** notification still fires with CAF sound (iOS persists scheduled locals).

## 3. Time-Sensitive / Focus breakthrough

1. Enable Sleep Focus or Do Not Disturb.
2. Trigger adhan test notification.
3. **Expected:** azan notification appears and plays sound (unless user disabled Time Sensitive for عبادت in Settings).

## 4. Foreground — no double audio

1. Keep app in foreground.
2. Trigger adhan test.
3. **Expected:** single azan playback via expo-av; no overlapping system notification sound.

## 5. Reboot survival

1. Confirm pending adhan notifications exist.
2. Reboot device.
3. **Expected:** pending count unchanged; next prayer still fires on time.

## 6. Activation window top-up

1. Note pending adhan count.
2. Change device date forward 2 days (Settings → General → Date & Time), then open app.
3. **Expected:** schedule refresh runs; rolling 8-day window repopulated.

## 7. Timezone change

1. Change device timezone (e.g. Kabul → London).
2. Bring app to foreground.
3. **Expected:** reschedule triggered (`ios-timezone-changed`); prayer times match new zone after city-based calculation.

## 8. Permission onboarding

1. Fresh install (or reset notification permission).
2. Complete first-open city selection.
3. **Expected:** notification explanation step appears on iOS before system prompt; push registration does not show a second prompt.

## 9. Health banner

1. Deny notification permission in iOS Settings.
2. Open prayer tab.
3. **Expected:** `AdhanHealthBanner` shows with link to Settings.

## 10. Background task (debug)

```bash
# In dev client only:
import * as BackgroundTask from 'expo-background-task';
await BackgroundTask.triggerTaskWorkerForTestingAsync();
```

**Expected:** schedule sync runs or pending flag stored for next foreground open.

## 11. Denied notification settings routing

1. Deny notifications during onboarding, open Home, and tap the Adhan status card.
2. **Expected on a physical iOS 15.4+ device:** Apple Settings opens this app's Notifications page with **Allow Notifications** visible.
3. **Simulator note:** iOS 26.3 Simulator may open the Settings root even when the app uses Apple's public app-specific notification URL. Do not replace the public API with private `app-prefs` URLs; use the in-app recovery instructions if the OS reports that the URL could not be opened.
