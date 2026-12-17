#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const fail = (message) => {
  console.error(`[verify:android-reliability] ${message}`);
  process.exit(1);
};
const assert = (condition, message) => {
  if (!condition) fail(message);
};

const mufti = read('app/mufti-chat.tsx');
assert(mufti.includes('onLongPress={!isUser'), 'Mufti responses are not copied on long press');
assert(mufti.includes('normalizeMarkdownForClipboard'), 'Mufti copy does not normalize Markdown');
assert(mufti.includes('ToastAndroid') && mufti.includes('AccessibilityInfo'), 'Mufti copy feedback is not non-blocking');
assert(!mufti.includes('mufti-copy-response'), 'Mufti still renders a persistent copy control');

const widgetProvider = read('android/app/src/main/java/com/afghandev/ebadat/widget/PrayerTimesWidget.java');
for (const marker of ['ACTION_DATE_CHANGED', 'ACTION_TIME_CHANGED', 'ACTION_TIMEZONE_CHANGED', 'reloadPrayerWidget', 'WidgetRefreshScheduler']) {
  assert(widgetProvider.includes(marker), `Android widget is missing ${marker} refresh handling`);
}
assert(widgetProvider.includes('WidgetHostStore'), 'Android widget must record host category via WidgetHostStore');
assert(
  widgetProvider.indexOf('WidgetHostStore.INSTANCE.recordAll') < widgetProvider.indexOf('super.onUpdate'),
  'Host category must be recorded before super.onUpdate so the lock-screen layout is ready',
);
assert(widgetProvider.includes('onAppWidgetOptionsChanged'), 'Keyguard host flips must force a redraw when size is unchanged');
const widgetHostStore = read('android/app/src/main/java/com/afghandev/ebadat/WidgetHostStore.kt');
assert(widgetHostStore.includes('ebadat_widget_hosts.json'), 'Widget host map file name is missing');
assert(widgetHostStore.includes('AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD'), 'Widget host store must detect keyguard category');
assert(widgetHostStore.includes('appWidgetSizes'), 'Samsung lock widgets must copy appWidgetSizes into standard size options');
assert(widgetHostStore.includes('ensureRenderableSize'), 'Widget host store must seed zero lock-widget sizes before draw');
assert(
  read('node_modules/react-native-android-widget/android/src/main/java/com/reactnativeandroidwidget/RNWidgetUtil.java').includes('.widget." + widgetName'),
  'Lock widget click registration must resolve the provider class when Samsung hides it from installed providers',
);
assert(widgetHostStore.includes('HOST_KEYGUARD'), 'Widget host store must expose keyguard token');
const widgetRefresh = read('android/app/src/main/java/com/afghandev/ebadat/WidgetRefreshScheduler.kt');
assert(widgetRefresh.includes('WIDGET_PRAYER_ROLLOVER'), 'Widget prayer-boundary alarm action is missing');
assert(widgetRefresh.includes('nextBoundaryMs'), 'Widget refresh scheduler does not derive the next prayer boundary');
assert(widgetRefresh.includes('setExactAndAllowWhileIdle'), 'Widget countdown ticks must use exact alarms when available');
assert(widgetRefresh.includes('TICK_NEAR_MS') && widgetRefresh.includes('TICK_FAR_MS'), 'Widget countdown must use adaptive 1min/5min ticks');
assert(widgetRefresh.includes('NEAR_THRESHOLD_MS'), 'Widget countdown near-hour threshold is missing');
const widgetProviderXml = read('android/app/src/main/res/xml/widgetprovider_prayertimeswidget.xml');
assert(widgetProviderXml.includes('android:minWidth="250dp"'), 'Widget provider must use 250dp minWidth for 4-cell Chinese launchers');
const widgetStore = read('android/app/src/main/java/com/afghandev/ebadat/WidgetDataStore.kt');
assert(widgetStore.includes('.commit()'), 'Widget snapshot save must commit synchronously so reloads see currentPrayer');
const widgetTask = read('widgets/widgetTaskHandler.tsx');
assert(widgetTask.includes('refreshWidgetSnapshot(stored)'), 'Widget task does not refresh the stored snapshot');
assert(widgetTask.includes('readWidgetHostCategory'), 'Widget task must pass host category into the layout');
assert(widgetTask.includes('hostCategory={hostCategory}'), 'Widget task must forward hostCategory to PrayerTimesWidget');
const widgetBridge = read('utils/widgetDataBridge.ts');
assert(widgetBridge.includes('ebadat_widget_hosts.json'), 'Widget bridge must read the host category map file');
assert(widgetBridge.includes("value === 'keyguard'"), 'Widget bridge must recognize keyguard host category');
const widgetSnapshot = read('utils/widgetSnapshot.ts');
assert(widgetSnapshot.includes('version: 7'), 'Widget snapshot schema was not bumped to version 7');
assert(!widgetSnapshot.includes('getWidgetHadithForDateKey'), 'Prayer widget snapshots still select daily Hadith');
const androidWidgetUi = read('widgets/PrayerTimesWidget.tsx');
assert(!androidWidgetUi.includes('snapshot.hadithText') && !androidWidgetUi.includes('حدیث روز'), 'Android widget still renders daily Hadith');
assert(widgetSnapshot.includes('currentPrayer: getCurrentPrayerFromEntries'), 'Widget prayer rollover refresh is missing');
assert(androidWidgetUi.includes('activePrayerKey'), 'Android widget must keep a current-prayer highlight fallback');
assert(androidWidgetUi.includes("hostCategory === 'keyguard'"), 'Android lock-screen layout branch is missing');
assert(androidWidgetUi.includes('LockScreenPrayerGrid'), 'Android lock-screen 2x3 grid is missing');
assert(androidWidgetUi.includes("key: 'sunrise'"), 'Lock-screen grid must include sunrise between fajr and dhuhr');
assert(androidWidgetUi.includes('lockScreenSunriseCaption'), 'Lock-screen sunrise caption helper is missing');
assert(androidWidgetUi.includes('named(\'fajr\')') || androidWidgetUi.includes('named("fajr")'), 'Lock-screen grid must start with fajr');
assert(androidWidgetUi.includes('activePrayerKey') && androidWidgetUi.includes('sunriseText'), 'Home widget date/sunrise strip must remain');
const homeProviderXml = read('android/app/src/main/res/xml/widgetprovider_prayertimeswidget.xml');
assert(homeProviderXml.includes('android:previewImage="@drawable/prayertimeswidget_preview"'), 'Home widget must keep its dedicated previewImage');
assert(homeProviderXml.includes('android:previewLayout="@layout/widget_prayertimes_preview"'), 'Home widget must declare a scalable previewLayout');
const lockProviderXml = read('android/app/src/main/res/xml/widgetprovider_prayertimeslockwidget.xml');
assert(lockProviderXml.includes('app:targetHost="lock_and_aod|cover"'), 'Samsung lock widget must target lock_and_aod');
assert(lockProviderXml.includes('app:widgetSize="small"'), 'Samsung lock widget must use the 2x1 Brief size');
assert(lockProviderXml.includes('app:widgetStyle="monotone"'), 'Samsung lock widget must request monotone style');
assert(lockProviderXml.includes('android:widgetCategory="home_screen"'), 'Samsung lock widget must retain home_screen category for One UI');
assert(lockProviderXml.includes('android:previewImage="@drawable/prayertimeslockwidget_preview"'), 'Lock widget must use a distinct previewImage from the home widget');
assert(lockProviderXml.includes('android:previewLayout="@layout/widget_prayertimeslock_preview"'), 'Lock widget must declare a native RemoteViews previewLayout');
assert(lockProviderXml.includes('android:initialLayout="@layout/widget_prayertimeslock_preview"'), 'Lock widget initialLayout must use the native preview layout instead of blank rn_widget');
assert(fs.existsSync(path.join(root, 'android/app/src/main/res/drawable-nodpi/prayertimeswidget_preview.png')), 'Home widget preview PNG must live in drawable-nodpi');
assert(fs.existsSync(path.join(root, 'android/app/src/main/res/drawable-nodpi/prayertimeslockwidget_preview.png')), 'Lock widget preview PNG must live in drawable-nodpi');
assert(!fs.existsSync(path.join(root, 'android/app/src/main/res/drawable/prayertimeswidget_preview.png')), 'Remove duplicate mdpi home widget preview PNG from drawable/');
const manifest = read('android/app/src/main/AndroidManifest.xml');
assert(manifest.includes('.widget.PrayerTimesLockWidget'), 'Manifest must register the Samsung lock widget receiver');
assert(manifest.includes('android:name="widgetStyle"') && manifest.includes('android:value="complication"'), 'Lock widget receiver must declare Samsung complication style');
assert(widgetTask.includes("PrayerTimesLockWidget"), 'Widget task must render the Samsung lock widget');
assert(read('android/app/src/main/java/com/afghandev/ebadat/WidgetReloadHelper.kt').includes('PrayerTimesLockWidget'), 'Widget reload must refresh the lock widget');
assert(read('android/app/src/main/java/com/afghandev/ebadat/WidgetHostStore.kt').includes('PrayerTimesLockWidget'), 'Lock widget provider must always record keyguard');

const cities = read('utils/cities.ts');
const featuredMatch = cities.match(/AFGHANISTAN_FEATURED_CITY_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/);
assert(featuredMatch, 'Featured Afghan city list is missing');
const featured = [...featuredMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
assert(featured.join('|') === [
  'afghanistan_kabul',
  'afghanistan_herat',
  'afghanistan_mazar',
  'afghanistan_kandahar',
  'afghanistan_jalalabad',
].join('|'), 'Featured Afghan city order is incorrect');
const provinceMatch = cities.match(/AFGHANISTAN_PROVINCE_CAPITAL_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/);
assert(provinceMatch, 'Afghan province-capital list is missing');
assert([...provinceMatch[1].matchAll(/'([^']+)'/g)].length === 34, 'Afghan province-capital list must contain 34 entries');
assert(read('app/onboarding/location.tsx').includes("t('onboarding.location.featuredCities')"), 'First-install featured city section is missing');
assert(read('components/prayer/CitySelectorModal.tsx').includes("isPashto ? 'ډېر کارېدونکي ښارونه' : 'شهرهای پرکاربرد'"), 'Reusable featured city section is missing');

const adhanHealth = read('utils/adhanHealth.ts');
const adhanCard = read('components/home/AdhanStatusCard.tsx');
assert(adhanHealth.includes('homeCardStatusFromReport'), 'Home Adhan readiness helper is missing');
for (const marker of ['notificationsEnabled', 'canScheduleExactAlarms', 'isIgnoringBatteryOptimizations']) {
  assert(adhanHealth.includes(marker), `Adhan readiness helper does not check ${marker}`);
}
assert(adhanCard.includes('homeCardStatusFromReport(report)'), 'Home card does not use the three-gate readiness helper');
assert(adhanCard.includes("'/adhan-health'"), 'Android Adhan card route changed');

const adhanAudio = read('utils/adhanAudio.ts');
assert(adhanAudio.includes('barakatullah_salim_18sec.mp3'), 'Foreground Adhan asset changed');
assert(!/10000/.test(adhanAudio), 'Foreground Adhan still contains a 10-second cutoff');

const prayerEngine = read('android/app/src/main/java/com/afghandev/ebadat/PrayerTimeEngine.kt');
const adhanConfig = read('android/app/src/main/java/com/afghandev/ebadat/AdhanConfig.kt');
assert(
  prayerEngine.includes('results.sortedBy { it.triggerAtMs }.takeIf { it.isNotEmpty() }'),
  'An expired canonical schedule must fall back to the current native rolling schedule',
);
assert(prayerEngine.includes('MAGHRIB_OFFSET_MINUTES = 5'), 'Native fallback lost the global +5 Maghrib policy');
assert(prayerEngine.includes('if (config.policyVersion < 6L) return null'), 'Android must reject stale pre-v6 canonical schedules');
assert(adhanConfig.includes('val maghribOffsetMinutes: Long = 5L'), 'Native config default must use the global +5 policy');
assert(adhanConfig.includes('json.optLong("policyVersion", 0L) < 6L) 5L'), 'Old native configs must migrate to the global +5 policy');

const healthScreen = read('app/adhan-health.tsx');
assert(
  /case 'delivery':\s*await handleLiveTest\(\);/.test(healthScreen),
  'The health screen live-test action must schedule a real system test, not only rebuild alarms',
);

const firedLog = read('android/app/src/main/java/com/afghandev/ebadat/AdhanFiredLogStore.kt');
const healthReporter = read('android/app/src/main/java/com/afghandev/ebadat/AdhanHealthReporter.kt');
assert(
  firedLog.includes('getLastVerifiedDeliveryAtMs') && firedLog.includes('event.type == "system_test"'),
  'The native fired log must treat a successful system test as verified delivery evidence',
);
assert(
  healthReporter.includes('lastVerifiedDeliveryAtMs') && healthReporter.includes('MAINTENANCE_STALE_MS'),
  'Adhan health must not report failed delivery when a recent verified delivery exists',
);

console.log('[verify:android-reliability] OK');
