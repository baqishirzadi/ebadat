#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const budget = read('utils/notificationBudget.ts');
const coverage = read('utils/notificationCoverage.ts');
const health = read('utils/iosScheduleHealth.ts');
const background = read('utils/backgroundRefresh.ts');
const hadith = read('utils/ahadith/notifications.ts');
const hadithContext = read('context/AhadithContext.tsx');
const prayer = read('context/PrayerContext.tsx');
const layout = read('app/_layout.tsx');
const entitlements = read('ios/abadt/abadt.entitlements');
const infoPlist = read('ios/abadt/Info.plist');
const appJson = read('app.json');
const dispatch = read('supabase/functions/notification-dispatch/index.ts');
const upload = read('supabase/functions/notification-coverage/index.ts');
const migration = read('supabase/migrations/035_notification_coverage.sql');
const deployBundle = read('scripts/print-lovable-deploy-bundle.js');

assert(/IOS_PENDING_NOTIFICATION_LIMIT\s*=\s*64/.test(budget), 'iOS pending limit must stay 64');
assert(/IOS_AZAN_ROLLING_DAYS\s*=\s*8/.test(budget), 'iOS Adhan rolling window must stay 8 days');
assert(/IOS_AZAN_ROLLING_DAYS_WITH_REMINDER\s*=\s*4/.test(budget), 'iOS reminder window must stay 4 days');
assert(/IOS_AHADITH_DAYS_AHEAD\s*=\s*14/.test(budget), 'iOS Hadith local window must stay 14 days');
assert(/NOTIFICATION_COVERAGE_DAYS\s*=\s*90/.test(coverage), 'coverage horizon must be 90 days');
assert(coverage.includes('localAdhanUntilMs'), 'coverage upload must include local Adhan coverage');
assert(coverage.includes('localHadithUntilMs'), 'coverage upload must include local Hadith coverage');
assert(coverage.includes('shouldServerPushEvent'), 'coverage module must expose the no-duplicate push rule');
assert(/expectedNext24hAdhanCount \* 3/.test(health), 'iOS health must refill when the rolling window shrinks');
assert(background.includes('waitForPrayerScheduleCallback'), 'background refresh must wait for the prayer scheduler');
assert(background.includes('triggerHadithScheduleFromBackground'), 'background refresh must also refill Hadith');
assert(background.includes('BackgroundTaskResult.Failed'), 'background refresh must report Failed when refill cannot run');
assert(hadith.includes("permission.status !== 'granted'"), 'Hadith scheduling must require notification permission');
assert(hadith.includes('playSound: true'), 'Hadith notifications must request foreground sound');
assert(hadith.includes('allowAlert: true'), 'Hadith permission prompt must request iOS alert/sound');
assert(hadithContext.includes('registerHadithScheduleCallback'), 'Hadith provider must register background refill');
assert(hadithContext.includes("nextState !== 'active'"), 'Hadith provider must reschedule on resume');
assert(prayer.includes('enforceIosNotificationBudget'), 'Adhan scheduling must enforce the iOS budget');
assert(prayer.includes('syncNotificationCoverageFromStorage'), 'successful Adhan scheduling must upload 90-day coverage');
assert(prayer.includes('isHadithType'), 'foreground Hadith notifications must be allowed to play sound');
assert(layout.includes('dateKey'), 'daily Hadith tap must keep the notification date');
assert(entitlements.includes('aps-environment'), 'iOS entitlements must include push');
assert(infoPlist.includes('remote-notification'), 'Info.plist must allow remote notifications');
assert(appJson.includes('aps-environment'), 'app.json must declare the iOS push entitlement');
assert(dispatch.includes('local_adhan_until'), 'dispatch must skip events still covered locally');
assert(dispatch.includes('notification_push_log'), 'dispatch must be idempotent');
assert(dispatch.includes('barakatullah_salim_18sec.caf'), 'Adhan push must use the CAF sound');
assert(upload.includes('notification_coverage'), 'coverage function must persist the 90-day timetable');
assert(migration.includes('notification_coverage'), 'migration must create the coverage table');
assert(migration.includes('notification_push_log'), 'migration must create the push log');
assert(deployBundle.includes('notification-coverage'), 'Lovable deploy bundle must include coverage upload');
assert(deployBundle.includes('notification-dispatch'), 'Lovable deploy bundle must include dispatch cron');

console.log('[verify:ios-90-day-notifications] OK');
