/**
 * 90-day Adhan/Hadith coverage for iPhone.
 * Local notifications only cover the iOS rolling window. After that window ends,
 * the server sends Expo pushes from the uploaded timetable until day 90.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { AppLanguage } from '@/types/quran';
import type { AhadithNotificationPreferences } from '@/types/hadith';
import {
  DEFAULT_ADHAN_PREFERENCES,
  getJummahNotificationContent,
  getNotificationContent,
  loadAdhanPreferences,
  type AdhanPreferences,
  type PrayerName,
} from '@/utils/adhanManager';
import { getContextTitle } from '@/utils/ahadith/labels';
import { resolveCanonicalDailyHadith } from '@/utils/ahadith/daily';
import { KABUL_TIME_ZONE, getKabulDateKey } from '@/utils/afghanistanCalendar';
import { translateUi } from '@/utils/i18n/catalog';
import {
  ANDROID_ADHAN_ROLLING_DAYS,
} from '@/utils/adhanSchedulePolicy';
import {
  getIosAzanRollingDays,
  IOS_AHADITH_DAYS_AHEAD,
} from '@/utils/notificationBudget';
import { getPrayerTimesForDateRange } from '@/utils/prayerTimesAgent';
import type { Location } from '@/utils/prayerTimes';
import {
  addDaysToDateKey,
  buildDateFromLocalTimeInTimezone,
  getDateKeyInTimezone,
} from '@/utils/prayerTimezone';
import { getSupabaseRequestHeaders, getSupabaseUrl, isSupabaseConfigured } from '@/utils/supabase';
import * as duaStorage from '@/utils/duaStorage';

export const NOTIFICATION_COVERAGE_DAYS = 90;
export const NOTIFICATION_COVERAGE_VERSION = 1;

const PENDING_UPLOAD_KEY = '@ebadat/notification_coverage_pending_v1';
const LAST_UPLOAD_HASH_KEY = '@ebadat/notification_coverage_hash_v1';

export interface CoveragePrayerDay {
  dateKey: string;
  fajr: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  isFriday: boolean;
  titles: Record<PrayerName, string>;
  bodies: Record<PrayerName, string>;
  jummahTitle: string;
  jummahBody: string;
}

export interface CoverageHadithDay {
  dateKey: string;
  fireAtMs: number;
  title: string;
  body: string;
  hadithId: number;
}

export interface NotificationCoveragePayload {
  version: number;
  userId: string;
  deviceToken: string | null;
  notificationEnabled: boolean;
  appLanguage: AppLanguage;
  cityKey: string;
  timezone: string;
  platform: string;
  adhanMasterEnabled: boolean;
  adhanPrefs: Record<PrayerName, { enabled: boolean; playSound: boolean }>;
  hadithEnabled: boolean;
  hadithHour: number;
  hadithMinute: number;
  localAdhanUntilMs: number;
  localHadithUntilMs: number;
  horizonEndMs: number;
  days: CoveragePrayerDay[];
  hadithDays: CoverageHadithDay[];
}

export interface CoverageSyncInput {
  cityKey: string;
  location: Location;
  adhanPreferences: AdhanPreferences;
  hadithPreferences: AhadithNotificationPreferences;
  appLanguage: AppLanguage;
  notificationEnabled: boolean;
  deviceToken?: string | null;
}

function truncatePreview(text: string, maxLength = 84): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function weekdayInTimezone(dateKey: string, timeZone: string): number {
  const noon = buildDateFromLocalTimeInTimezone(dateKey, '12:00', timeZone);
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }).format(noon);
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
  } catch {
    return noon.getDay();
  }
}

export function localRollingDays(platform: string, earlyReminder: boolean): number {
  if (platform === 'ios') return getIosAzanRollingDays(earlyReminder);
  return ANDROID_ADHAN_ROLLING_DAYS;
}

export function computeLocalAdhanUntilMs(params: {
  days: CoveragePrayerDay[];
  adhanPreferences: AdhanPreferences;
  platform: string;
  nowMs?: number;
}): number {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.adhanPreferences.masterEnabled) return nowMs;
  const rollingDays = localRollingDays(params.platform, params.adhanPreferences.earlyReminder);
  const window = params.days.slice(0, rollingDays);
  let until = nowMs;
  for (const day of window) {
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]) {
      if (!params.adhanPreferences[prayer].enabled) continue;
      const fireAt = day[prayer];
      if (fireAt > until) until = fireAt;
    }
  }
  return until;
}

export function computeLocalHadithUntilMs(params: {
  hadithDays: CoverageHadithDay[];
  enabled: boolean;
  platform: string;
  nowMs?: number;
}): number {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.enabled) return nowMs;
  const ahead = params.platform === 'ios' ? IOS_AHADITH_DAYS_AHEAD : 30;
  const upcoming = params.hadithDays.filter((day) => day.fireAtMs > nowMs).slice(0, ahead);
  if (upcoming.length === 0) return nowMs;
  return upcoming[upcoming.length - 1].fireAtMs;
}

export async function buildNotificationCoveragePayload(
  input: CoverageSyncInput,
): Promise<NotificationCoveragePayload> {
  const timezone = input.location.timezone || 'Asia/Kabul';
  const startKey = getDateKeyInTimezone(new Date(), timezone);
  const bundles = await getPrayerTimesForDateRange({
    cityKey: input.cityKey,
    location: input.location,
    startDate: new Date(),
    days: NOTIFICATION_COVERAGE_DAYS,
    allowNetwork: false,
  });

  const language = input.appLanguage;
  const jummah = getJummahNotificationContent(language);
  const days: CoveragePrayerDay[] = bundles.map((bundle) => {
    const titles = {} as Record<PrayerName, string>;
    const bodies = {} as Record<PrayerName, string>;
    for (const prayer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]) {
      const content = getNotificationContent(prayer, true, language);
      titles[prayer] = content.title;
      bodies[prayer] = content.body;
    }
    return {
      dateKey: bundle.dateKey,
      fajr: bundle.times.fajr.getTime(),
      dhuhr: bundle.times.dhuhr.getTime(),
      asr: bundle.times.asr.getTime(),
      maghrib: bundle.times.maghrib.getTime(),
      isha: bundle.times.isha.getTime(),
      isFriday: weekdayInTimezone(bundle.dateKey, bundle.timezone || timezone) === 5,
      titles,
      bodies,
      jummahTitle: jummah.title,
      jummahBody: jummah.body,
    };
  });

  const kabulToday = getKabulDateKey(new Date());
  const hadithDays: CoverageHadithDay[] = [];
  for (let offset = 0; offset < NOTIFICATION_COVERAGE_DAYS; offset += 1) {
    const dateKey = addDaysToDateKey(kabulToday, offset);
    const selection = resolveCanonicalDailyHadith(dateKey, language);
    const fireAt = buildDateFromLocalTimeInTimezone(
      dateKey,
      `${String(input.hadithPreferences.hour).padStart(2, '0')}:${String(input.hadithPreferences.minute).padStart(2, '0')}`,
      KABUL_TIME_ZONE,
    );
    hadithDays.push({
      dateKey,
      fireAtMs: fireAt.getTime(),
      title: getContextTitle(selection.context, language),
      body: language === 'arabic'
        ? translateUi('hadith.daily', language)
        : truncatePreview(selection.text),
      hadithId: selection.hadith.id,
    });
  }

  const userId = await duaStorage.getOrCreateUserId();
  const deviceToken = input.deviceToken ?? (await duaStorage.getDeviceToken());
  const lastDay = days[days.length - 1];
  const horizonEndMs = lastDay
    ? Math.max(lastDay.isha, hadithDays[hadithDays.length - 1]?.fireAtMs ?? 0)
    : Date.now();

  return {
    version: NOTIFICATION_COVERAGE_VERSION,
    userId,
    deviceToken,
    notificationEnabled: input.notificationEnabled,
    appLanguage: language,
    cityKey: input.cityKey || startKey,
    timezone,
    platform: Platform.OS,
    adhanMasterEnabled: input.adhanPreferences.masterEnabled,
    adhanPrefs: {
      fajr: { enabled: input.adhanPreferences.fajr.enabled, playSound: input.adhanPreferences.fajr.playSound },
      dhuhr: { enabled: input.adhanPreferences.dhuhr.enabled, playSound: input.adhanPreferences.dhuhr.playSound },
      asr: { enabled: input.adhanPreferences.asr.enabled, playSound: input.adhanPreferences.asr.playSound },
      maghrib: { enabled: input.adhanPreferences.maghrib.enabled, playSound: input.adhanPreferences.maghrib.playSound },
      isha: { enabled: input.adhanPreferences.isha.enabled, playSound: input.adhanPreferences.isha.playSound },
    },
    hadithEnabled: input.hadithPreferences.enabled,
    hadithHour: input.hadithPreferences.hour,
    hadithMinute: input.hadithPreferences.minute,
    localAdhanUntilMs: computeLocalAdhanUntilMs({
      days,
      adhanPreferences: input.adhanPreferences,
      platform: Platform.OS,
    }),
    localHadithUntilMs: computeLocalHadithUntilMs({
      hadithDays,
      enabled: input.hadithPreferences.enabled,
      platform: Platform.OS,
    }),
    horizonEndMs,
    days,
    hadithDays,
  };
}

function coverageUrl(): string {
  const base = getSupabaseUrl();
  return base ? `${base}/functions/v1/notification-coverage` : '';
}

function hashPayload(payload: NotificationCoveragePayload): string {
  const fingerprint = JSON.stringify({
    userId: payload.userId,
    deviceToken: payload.deviceToken,
    cityKey: payload.cityKey,
    timezone: payload.timezone,
    language: payload.appLanguage,
    adhan: payload.adhanPrefs,
    master: payload.adhanMasterEnabled,
    hadith: [payload.hadithEnabled, payload.hadithHour, payload.hadithMinute],
    localAdhanUntilMs: payload.localAdhanUntilMs,
    localHadithUntilMs: payload.localHadithUntilMs,
    firstDay: payload.days[0]?.dateKey,
    lastDay: payload.days[payload.days.length - 1]?.dateKey,
    maghrib0: payload.days[0]?.maghrib,
  });
  let hash = 2166136261;
  for (let i = 0; i < fingerprint.length; i += 1) {
    hash ^= fingerprint.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

async function postCoverage(payload: NotificationCoveragePayload): Promise<void> {
  const url = coverageUrl();
  if (!url || !isSupabaseConfigured()) {
    throw new Error('NOTIFICATION_COVERAGE_URL_MISSING');
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: getSupabaseRequestHeaders(url),
    body: JSON.stringify({ action: 'upsert', coverage: payload }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(text || `NOTIFICATION_COVERAGE_HTTP_${response.status}`);
  }
}

export async function syncNotificationCoverage(input: CoverageSyncInput): Promise<boolean> {
  try {
    const payload = await buildNotificationCoveragePayload(input);
    const hash = hashPayload(payload);
    const previous = await AsyncStorage.getItem(LAST_UPLOAD_HASH_KEY);
    if (previous === hash) {
      await AsyncStorage.removeItem(PENDING_UPLOAD_KEY);
      return true;
    }
    await postCoverage(payload);
    await AsyncStorage.setItem(LAST_UPLOAD_HASH_KEY, hash);
    await AsyncStorage.removeItem(PENDING_UPLOAD_KEY);
    return true;
  } catch (error) {
    await AsyncStorage.setItem(PENDING_UPLOAD_KEY, '1').catch(() => undefined);
    if (__DEV__) {
      console.warn('[NotificationCoverage] upload failed', error);
    }
    return false;
  }
}

export async function retryPendingNotificationCoverage(input: CoverageSyncInput): Promise<void> {
  const pending = await AsyncStorage.getItem(PENDING_UPLOAD_KEY);
  if (!pending) return;
  await syncNotificationCoverage(input);
}

async function readHadithPreferences(): Promise<AhadithNotificationPreferences> {
  try {
    const raw = await AsyncStorage.getItem('@ebadat/ahadith_notification_prefs');
    if (!raw) return { enabled: true, hour: 8, minute: 0 };
    const parsed = JSON.parse(raw) as Partial<AhadithNotificationPreferences>;
    return {
      enabled: parsed.enabled !== false,
      hour: Number.isInteger(parsed.hour) ? Number(parsed.hour) : 8,
      minute: Number.isInteger(parsed.minute) ? Number(parsed.minute) : 0,
    };
  } catch {
    return { enabled: true, hour: 8, minute: 0 };
  }
}

export async function syncNotificationCoverageFromStorage(): Promise<boolean> {
  try {
    const [locationRaw, cityKey, languageRaw, adhanPreferences, hadithPreferences] = await Promise.all([
      AsyncStorage.getItem('@ebadat/location'),
      AsyncStorage.getItem('selected_city'),
      AsyncStorage.getItem('@ebadat/preferences'),
      loadAdhanPreferences().catch(() => DEFAULT_ADHAN_PREFERENCES),
      readHadithPreferences(),
    ]);
    if (!locationRaw || !cityKey) return false;
    const parsedLocation = JSON.parse(locationRaw) as { location?: Location };
    if (!parsedLocation.location) return false;
    let appLanguage: AppLanguage = 'dari';
    try {
      const prefs = languageRaw ? JSON.parse(languageRaw) as { appLanguage?: AppLanguage } : {};
      if (prefs.appLanguage) appLanguage = prefs.appLanguage;
    } catch {
      // Keep Dari when preferences are missing.
    }

    let notificationEnabled = true;
    try {
      const Notifications = await import('expo-notifications');
      const permission = await Notifications.getPermissionsAsync();
      notificationEnabled = permission.status === 'granted';
    } catch {
      notificationEnabled = false;
    }

    return syncNotificationCoverage({
      cityKey,
      location: parsedLocation.location,
      adhanPreferences,
      hadithPreferences,
      appLanguage,
      notificationEnabled,
    });
  } catch (error) {
    if (__DEV__) {
      console.warn('[NotificationCoverage] storage sync failed', error);
    }
    return false;
  }
}

export function shouldServerPushEvent(params: {
  fireAtMs: number;
  localUntilMs: number;
  horizonEndMs: number;
  nowMs: number;
  graceMs?: number;
}): boolean {
  const graceMs = params.graceMs ?? 3 * 60 * 1000;
  if (params.fireAtMs <= params.localUntilMs) return false;
  if (params.fireAtMs > params.horizonEndMs) return false;
  if (params.fireAtMs > params.nowMs + 60 * 1000) return false;
  if (params.fireAtMs < params.nowMs - graceMs) return false;
  return true;
}
