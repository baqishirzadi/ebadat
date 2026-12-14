/**
 * Prayer & Location Context
 * Manages prayer times, location, Qibla direction, and Adhan notifications
 */

import type { AppLanguage } from '@/types/quran';
import { playAdhan, preloadAdhanAudio } from '@/utils/adhanAudio';
import { registerAdhanBackgroundRefresh } from '@/utils/backgroundRefresh';
import {
  evaluateAndroidActivationReschedule,
  shouldRescheduleFromSettingsHealth,
} from '@/utils/androidScheduleHealth';
import {
  evaluateIOSActivationReschedule,
  getDeviceTimezoneSnapshot,
  isIOSScheduleHealthPlatform,
  loadIOSScheduleSyncMetadata,
  saveIOSScheduleSyncMetadata,
} from '@/utils/iosScheduleHealth';
import {
  getAdhanSoundFilename,
  getIosAzanRollingDays,
} from '@/utils/notificationBudget';
import { enforceIosNotificationBudget } from '@/utils/iosNotificationBudget';
import { syncNotificationCoverageFromStorage } from '@/utils/notificationCoverage';
import {
  ANDROID_ADHAN_ROLLING_DAYS,
  buildAdhanScheduleFingerprint,
} from '@/utils/adhanSchedulePolicy';
import {
  registerPrayerScheduleCallback,
  runPendingBackgroundPrayerSchedule,
  unregisterPrayerScheduleCallback,
} from '@/utils/prayerScheduleCoordinator';
import {
  AdhanPreferences,
  DEFAULT_ADHAN_PREFERENCES,
  getEarlyReminderContent,
  getJummahNotificationContent,
  getNotificationContent,
  getNotificationHeading,
  loadAdhanPreferences,
  PrayerName,
  saveAdhanPreferences
} from '@/utils/adhanManager';
import {
  loadCalendarNotificationPreferences,
  scheduleCalendarNotifications,
} from '@/utils/calendarNotifications';
import { getCalendarTruth } from '@/utils/calendarTruth';
import { getCity, isAfghanCityKey, normalizeCityKey } from '@/utils/cities';
import { preloadRegionForCityKey } from '@/utils/cityDatabase';
import { detectLocationAndFindCity } from '@/utils/gpsLocation';
import { clampHijriOffsetDays, setUserHijriOffsetDays } from '@/utils/hijriOffset';
import { HijriDate } from '@/utils/islamicCalendar';
import {
  AFGHAN_CITIES,
  AsrMethod,
  calculatePrayerTimes,
  getDisplayQiblaBearing,
  CalculationMethods,
  DEFAULT_LOCATION,
  Location as LocationType,
  PrayerTimes,
} from '@/utils/prayerTimes';
import { getPrayerTimesForDate, getPrayerTimesForDateRange } from '@/utils/prayerTimesAgent';
import { applyPrayerTimeOffsets } from '@/utils/prayerOffsets';
import { resolvePrayerCalculationPolicy } from '@/utils/prayerCalculationPolicy';
import { getActiveMadhhab, isHanafiMadhhab, subscribeActiveMadhhab } from '@/utils/madhhab';
import { hydrateMadhhab } from '@/utils/madhhabStorage';
import { addDaysToDateKey, buildDateFromLocalTimeInTimezone as buildZonedLocalTime, getDateKeyInTimezone } from '@/utils/prayerTimezone';
import { isFirstOpenAdhanSetupDone } from '@/utils/prayerOnboarding';
import { pushWidgetSnapshot } from '@/utils/pushWidgetSnapshot';
import {
  canUseNativeAdhanScheduler,
  cancelNativeExactAdhanAlarms,
  getNativeAdhanHealth,
  getNativeExactAdhanAlarms,
  NativeAdhanConfigInput,
  runNativeAdhanMaintenance,
  scheduleNativeSystemTestAlarm,
  stableNativeAdhanConfigVersion,
  syncNativeAdhanConfig,
} from '@/utils/nativeAdhanScheduler';
import { openNotificationSettings as openSystemNotificationSettings } from '@/utils/adhanHealth';
import { translateUi } from '@/utils/i18n/catalog';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { Alert, AppState, InteractionManager, Linking, NativeModules, Platform } from 'react-native';
import { useStartupPhase } from '@/context/StartupPhaseContext';
import { useApp } from '@/context/AppContext';

// Conditional imports - only load on native platforms
// Skip notifications entirely in Expo Go to avoid SDK 53 error
let Location: typeof import('expo-location') | null = null;
let locationLoadAttempted = false;
let Notifications: typeof import('expo-notifications') | null = null;

// Detect if running in Expo Go
const isExpoGo = (): boolean => {
  try {
    const Constants = require('expo-constants').default;
    return Constants.appOwnership === 'expo' ||
      Constants.executionEnvironment === Constants.ExecutionEnvironment?.StoreClient;
  } catch {
    return false;
  }
};

function getExpoLocation(): typeof import('expo-location') | null {
  if (locationLoadAttempted) return Location;
  locationLoadAttempted = true;
  if (Platform.OS === 'web') return null;
  try {
    Location = require('expo-location');
  } catch (error) {
    console.warn('expo-location unavailable:', error);
    Location = null;
  }
  return Location;
}

// Helper function to safely load Notifications (async to avoid SDK 53 error in Expo Go)
async function loadNotificationsIfAvailable(): Promise<typeof import('expo-notifications') | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  if (isExpoGo()) {
    console.log('Skipping expo-notifications: Expo Go detected (SDK 53+ does not support remote push)');
    return null;
  }

  if (Notifications) {
    return Notifications;
  }

  try {
    Notifications = await import('expo-notifications');
    return Notifications;
  } catch (error) {
    console.warn('expo-notifications unavailable:', error);
    return null;
  }
}

// Storage keys
const STORAGE_KEYS = {
  LOCATION: '@ebadat/location',
  SETTINGS: '@ebadat/prayer_settings',
  SELECTED_CITY: 'selected_city',
  EXACT_ALARM_PROMPT_SHOWN: '@ebadat/exact_alarm_prompt_shown',
  LAST_ADHAN_DELAY_SECONDS: '@ebadat/last_adhan_delay_seconds',
  ADHAN_CHANNELS_V7_MIGRATED: '@ebadat/adhan_channels_v7_migrated',
};

const PRAYER_SCHEDULE_MIN_INTERVAL_MS = 2000;
const STARTUP_MIGRATION_DELAY_MS = 1500;

const ANDROID_ADHAN_SOUND_FILENAME = getAdhanSoundFilename('android');
const CHANNEL_IDS = {
  ADHAN_FAJR: 'adhan-fajr-v8-fa',
  ADHAN_REGULAR: 'adhan-regular-v8-fa',
  ADHAN_FAJR_PASHTO: 'adhan-fajr-v8-ps',
  ADHAN_REGULAR_PASHTO: 'adhan-regular-v8-ps',
  ADHAN_FAJR_ENGLISH: 'adhan-fajr-v8-en',
  ADHAN_REGULAR_ENGLISH: 'adhan-regular-v8-en',
  ADHAN_FAJR_TURKISH: 'adhan-fajr-v8-tr',
  ADHAN_REGULAR_TURKISH: 'adhan-regular-v8-tr',
  ADHAN_FAJR_ARABIC: 'adhan-fajr-v8-ar',
  ADHAN_REGULAR_ARABIC: 'adhan-regular-v8-ar',
  PRAYER_SILENT: 'prayer-silent-v2',
  PRAYER_REMINDER: 'prayer-reminder-v3-fa',
  PRAYER_REMINDER_PASHTO: 'prayer-reminder-v3-ps',
  PRAYER_REMINDER_ENGLISH: 'prayer-reminder-v3-en',
  PRAYER_REMINDER_TURKISH: 'prayer-reminder-v3-tr',
  PRAYER_REMINDER_ARABIC: 'prayer-reminder-v3-ar',
  CALENDAR_QAMARI: 'calendar-qamari',
  JUMMAH_REMINDER: 'jummah-reminder-v2',
} as const;

/**
 * Android bakes a channel's name into the system at creation time, so each
 * language gets its own channel rather than one channel we cannot rename.
 */
function adhanChannelIds(language: AppLanguage) {
  switch (language) {
    case 'pashto':
      return {
        fajr: CHANNEL_IDS.ADHAN_FAJR_PASHTO,
        regular: CHANNEL_IDS.ADHAN_REGULAR_PASHTO,
        reminder: CHANNEL_IDS.PRAYER_REMINDER_PASHTO,
      };
    case 'english':
      return {
        fajr: CHANNEL_IDS.ADHAN_FAJR_ENGLISH,
        regular: CHANNEL_IDS.ADHAN_REGULAR_ENGLISH,
        reminder: CHANNEL_IDS.PRAYER_REMINDER_ENGLISH,
      };
    case 'turkish':
      return {
        fajr: CHANNEL_IDS.ADHAN_FAJR_TURKISH,
        regular: CHANNEL_IDS.ADHAN_REGULAR_TURKISH,
        reminder: CHANNEL_IDS.PRAYER_REMINDER_TURKISH,
      };
    case 'arabic':
      return {
        fajr: CHANNEL_IDS.ADHAN_FAJR_ARABIC,
        regular: CHANNEL_IDS.ADHAN_REGULAR_ARABIC,
        reminder: CHANNEL_IDS.PRAYER_REMINDER_ARABIC,
      };
    default:
      return {
        fajr: CHANNEL_IDS.ADHAN_FAJR,
        regular: CHANNEL_IDS.ADHAN_REGULAR,
        reminder: CHANNEL_IDS.PRAYER_REMINDER,
      };
  }
}

function buildNativeAdhanConfig(
  location: LocationType,
  cityKey: string,
  adhanPreferences: AdhanPreferences,
  scheduleJson?: string,
  language: AppLanguage = 'dari',
): NativeAdhanConfigInput {
  const fajrContent = getNotificationContent('fajr', true, language);
  const dhuhrContent = getNotificationContent('dhuhr', true, language);
  const asrContent = getNotificationContent('asr', true, language);
  const maghribContent = getNotificationContent('maghrib', true, language);
  const ishaContent = getNotificationContent('isha', true, language);
  const jummahContent = getJummahNotificationContent(language);
  const policy = resolvePrayerCalculationPolicy(cityKey, location);
  const scheduleFingerprint = buildAdhanScheduleFingerprint({
    policyVersion: policy.policyVersion,
    cityKey,
    countryCode: policy.countryCode,
    timezoneId: location.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    scheduleJson: scheduleJson || '',
  });

  const base = {
    latitude: location.latitude,
    longitude: location.longitude,
    timezoneId: location.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    cityKey,
    countryCode: policy.countryCode,
    calculationMethod: policy.adhanJsMethod,
    madhab: policy.madhab,
    policyVersion: policy.policyVersion,
    scheduleFingerprint,
    maghribOffsetMinutes: policy.maghribOffsetMinutes,
    scheduleJson: scheduleJson || '',
    masterEnabled: adhanPreferences.masterEnabled,
    fajrEnabled: adhanPreferences.fajr.enabled,
    dhuhrEnabled: adhanPreferences.dhuhr.enabled,
    asrEnabled: adhanPreferences.asr.enabled,
    maghribEnabled: adhanPreferences.maghrib.enabled,
    ishaEnabled: adhanPreferences.isha.enabled,
    voice: adhanPreferences.globalVoice,
    fajrTitle: fajrContent.title,
    fajrBody: fajrContent.body,
    dhuhrTitle: dhuhrContent.title,
    dhuhrBody: dhuhrContent.body,
    asrTitle: asrContent.title,
    asrBody: asrContent.body,
    maghribTitle: maghribContent.title,
    maghribBody: maghribContent.body,
    ishaTitle: ishaContent.title,
    ishaBody: ishaContent.body,
    jummahTitle: jummahContent.title,
    jummahBody: jummahContent.body,
    fajrChannelId: adhanChannelIds(language).fajr,
    regularChannelId: adhanChannelIds(language).regular,
  };

  return {
    ...base,
    configVersion: stableNativeAdhanConfigVersion(base),
  };
}

async function buildCanonicalNativeScheduleJson(
  cityKey: string,
  location: LocationType,
  days: number,
): Promise<string> {
  const bundles = await getPrayerTimesForDateRange({
    cityKey,
    location,
    startDate: new Date(),
    days,
    // Never block alarm sync on Diyanet district/month network I/O.
    allowNetwork: false,
  });
  return JSON.stringify({
    policyVersion: bundles[0]?.policyVersion ?? 0,
    source: bundles[0]?.sourceLabel ?? 'unknown',
    days: bundles.map((bundle) => ({
      dateKey: bundle.dateKey,
      fajr: bundle.times.fajr.getTime(),
      dhuhr: bundle.times.dhuhr.getTime(),
      asr: bundle.times.asr.getTime(),
      maghrib: bundle.times.maghrib.getTime(),
      isha: bundle.times.isha.getTime(),
    })),
  });
}

function prayerTimesEqual(a: PrayerTimes | null | undefined, b: PrayerTimes | null | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    a.fajr.getTime() === b.fajr.getTime() &&
    a.sunrise.getTime() === b.sunrise.getTime() &&
    a.dhuhr.getTime() === b.dhuhr.getTime() &&
    a.asr.getTime() === b.asr.getTime() &&
    a.maghrib.getTime() === b.maghrib.getTime() &&
    a.isha.getTime() === b.isha.getTime()
  );
}

type ExpectedNotificationType = 'adhan' | 'reminder';

interface ExpectedPrayerNotification {
  id: string;
  type: ExpectedNotificationType;
  prayerKey: PrayerName;
  dayKey: string;
  triggerDate: Date;
  channelId: string;
  title: string;
  subtitle?: string;
  body: string;
  sound: string | boolean;
  interruptionLevel?: 'timeSensitive';
  data: Record<string, unknown>;
}

// Settings
interface PrayerSettings {
  calculationMethod: keyof typeof CalculationMethods;
  asrMethod: AsrMethod;
  use24Hour: boolean;
  notificationsEnabled: boolean;
  notificationMinutesBefore: number;
  selectedCity: string | null;
  hijriOffsetDays: number;
}

type ExactAlarmStatus = 'granted' | 'missing' | 'unknown' | 'not_applicable';

type PrayerScheduleBlocker =
  | 'notifications_module_unavailable'
  | 'prayer_times_unavailable'
  | 'city_unresolved'
  | 'notification_blocked'
  | 'notification_denied'
  | 'master_disabled'
  | 'native_module_unavailable';

type PrayerScheduleWarning =
  | 'exact_alarm_missing'
  | 'exact_alarm_unknown';

interface ExactAlarmDebugState {
  sdkInt: number;
  canScheduleExactAlarms: boolean;
  notificationsEnabled: boolean;
  nativeModuleAvailable: boolean;
  exactAlarmStatus: ExactAlarmStatus;
}

interface AdhanTestStatus {
  scheduledAt: number | null;
  expectedAt: number | null;
  receivedAt: number | null;
  playbackAttemptedAt: number | null;
  playbackOk: boolean | null;
  error: string | null;
}

const PRAYER_BLOCKER_MESSAGES: Record<PrayerScheduleBlocker, string> = {
  notifications_module_unavailable: 'هسته اعلان در دسترس نیست. لطفاً اپ را دوباره نصب کنید.',
  prayer_times_unavailable: 'اوقات شرعی هنوز آماده نیست؛ لطفاً چند لحظه بعد دوباره بازبینی کنید.',
  city_unresolved: 'برای فعال شدن اذان، اول شهر را انتخاب یا موقعیت را فعال کنید.',
  notification_blocked: 'اعلان‌ها بلاک شده‌اند. لطفاً در تنظیمات دستگاه اجازه دهید.',
  notification_denied: 'اجازه اعلان داده نشد. لطفاً در تنظیمات دستگاه اجازه دهید.',
  master_disabled: 'یادآوری اذان غیرفعال است.',
  native_module_unavailable: 'هسته زمان‌بندی دقیق اذان در دسترس نیست. لطفاً اپ را دوباره نصب کنید.',
};

interface PrayerScheduleAudit {
  generatedAt: number;
  reason: string;
  scheduleMode: 'exact' | 'fallback';
  schedulerBackend: 'native_exact_android' | 'expo';
  blockers: PrayerScheduleBlocker[];
  warnings: PrayerScheduleWarning[];
  expectedCount: number;
  expectedAdhanCount: number;
  scheduledCount: number;
  scheduledAdhanCount: number;
  scheduledAdhanNativeCount: number;
  scheduledReminderExpoCount: number;
  nativeExactScheduledCount: number;
  nativeExactMismatchCount: number;
  duplicateCount: number;
  maxDriftSeconds: number;
  nextTriggerByPrayer: Partial<Record<PrayerName, number>>;
  exactDebugState?: ExactAlarmDebugState | null;
}

const DEFAULT_SETTINGS: PrayerSettings = {
  calculationMethod: 'Karachi',
  asrMethod: 'Hanafi',
  use24Hour: false,
  notificationsEnabled: true,
  notificationMinutesBefore: 15,
  selectedCity: null,
  hijriOffsetDays: 0,
};

// State
interface PrayerState {
  location: LocationType;
  locationName: string;
  prayerTimes: PrayerTimes | null;
  qiblaDirection: number;
  hijriDate: HijriDate | null;
  settings: PrayerSettings;
  adhanPreferences: AdhanPreferences;
  isLoading: boolean;
  locationPermission: 'granted' | 'denied' | 'undetermined';
  notificationPermission: 'granted' | 'denied' | 'blocked' | 'undetermined';
  exactAlarmStatus: ExactAlarmStatus;
  scheduleAudit: PrayerScheduleAudit | null;
  adhanTestStatus: AdhanTestStatus;
  lastAdhanDelaySeconds: number | null;
  isScheduling: boolean;
  error: string | null;
}

// Actions
type PrayerAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_LOCATION'; payload: { location: LocationType; name: string } }
  | { type: 'SET_PRAYER_TIMES'; payload: PrayerTimes }
  | { type: 'SET_QIBLA'; payload: number }
  | { type: 'SET_HIJRI_DATE'; payload: HijriDate }
  | { type: 'SET_SETTINGS'; payload: Partial<PrayerSettings> }
  | { type: 'SET_ADHAN_PREFERENCES'; payload: AdhanPreferences }
  | { type: 'UPDATE_ADHAN_PREFERENCES'; payload: Partial<AdhanPreferences> }
  | { type: 'SET_PERMISSION'; payload: 'granted' | 'denied' | 'undetermined' }
  | { type: 'SET_NOTIFICATION_PERMISSION'; payload: 'granted' | 'denied' | 'blocked' | 'undetermined' }
  | { type: 'SET_EXACT_ALARM_STATUS'; payload: ExactAlarmStatus }
  | { type: 'SET_SCHEDULE_AUDIT'; payload: PrayerScheduleAudit | null }
  | { type: 'SET_ADHAN_TEST_STATUS'; payload: Partial<AdhanTestStatus> }
  | { type: 'SET_LAST_ADHAN_DELAY_SECONDS'; payload: number | null }
  | { type: 'SET_IS_SCHEDULING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'INITIALIZE'; payload: { location: LocationType; settings: PrayerSettings; adhanPreferences: AdhanPreferences; name: string } };

// Reducer
function nextTriggerSummary(next: Partial<Record<PrayerName, number>>): string {
  return (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[])
    .map((prayer) => next[prayer] ?? '')
    .join('|');
}

function scheduleAuditContentKey(audit: PrayerScheduleAudit | null): string {
  if (!audit) return '';
  return [
    audit.scheduleMode,
    audit.scheduledCount,
    audit.blockers.join(','),
    audit.warnings.join(','),
    nextTriggerSummary(audit.nextTriggerByPrayer),
  ].join('::');
}

function prayerReducer(state: PrayerState, action: PrayerAction): PrayerState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_LOCATION':
      return { ...state, location: action.payload.location, locationName: action.payload.name };
    case 'SET_PRAYER_TIMES':
      if (prayerTimesEqual(state.prayerTimes, action.payload)) {
        return state;
      }
      return { ...state, prayerTimes: action.payload };
    case 'SET_QIBLA':
      return { ...state, qiblaDirection: action.payload };
    case 'SET_HIJRI_DATE':
      return { ...state, hijriDate: action.payload };
    case 'SET_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.payload } };
    case 'SET_ADHAN_PREFERENCES':
      return { ...state, adhanPreferences: action.payload };
    case 'UPDATE_ADHAN_PREFERENCES':
      return { ...state, adhanPreferences: { ...state.adhanPreferences, ...action.payload } };
    case 'SET_PERMISSION':
      return { ...state, locationPermission: action.payload };
    case 'SET_NOTIFICATION_PERMISSION':
      return { ...state, notificationPermission: action.payload };
    case 'SET_EXACT_ALARM_STATUS':
      return { ...state, exactAlarmStatus: action.payload };
    case 'SET_SCHEDULE_AUDIT': {
      const nextAudit = action.payload;
      if (scheduleAuditContentKey(state.scheduleAudit) === scheduleAuditContentKey(nextAudit)) {
        return state;
      }
      return { ...state, scheduleAudit: nextAudit };
    }
    case 'SET_ADHAN_TEST_STATUS':
      return { ...state, adhanTestStatus: { ...state.adhanTestStatus, ...action.payload } };
    case 'SET_LAST_ADHAN_DELAY_SECONDS':
      return { ...state, lastAdhanDelaySeconds: action.payload };
    case 'SET_IS_SCHEDULING':
      return { ...state, isScheduling: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'INITIALIZE':
      return {
        ...state,
        location: action.payload.location,
        locationName: action.payload.name,
        settings: action.payload.settings,
        adhanPreferences: action.payload.adhanPreferences,
        isLoading: false,
      };
    default:
      return state;
  }
}

// Initial state
const initialState: PrayerState = {
  location: DEFAULT_LOCATION,
  locationName: 'کابل',
  prayerTimes: null,
  qiblaDirection: 0,
  hijriDate: null,
  settings: DEFAULT_SETTINGS,
  adhanPreferences: DEFAULT_ADHAN_PREFERENCES,
  isLoading: true,
  locationPermission: 'undetermined',
  notificationPermission: 'undetermined',
  exactAlarmStatus: Platform.OS === 'android' ? 'unknown' : 'not_applicable',
  scheduleAudit: null,
  adhanTestStatus: {
    scheduledAt: null,
    expectedAt: null,
    receivedAt: null,
    playbackAttemptedAt: null,
    playbackOk: null,
    error: null,
  },
  lastAdhanDelaySeconds: null,
  isScheduling: false,
  error: null,
};

// Context
interface PrayerContextType {
  state: PrayerState;
  refreshPrayerTimes: () => void;
  setCity: (cityKey: string) => void;
  setCustomLocation: (location: LocationType, name: string, cityKey?: string) => void;
  updateSettings: (settings: Partial<PrayerSettings>) => void;
  updateAdhanPreferences: (preferences: Partial<AdhanPreferences>) => Promise<void>;
  requestLocationPermission: () => Promise<boolean>;
  detectLocation: () => Promise<void>;
  scheduleAdhanNotifications: () => Promise<void>;
  requestPrayerSchedule: (reason?: string) => Promise<void>;
  refreshAdhanSettingsSchedule: () => Promise<void>;
  scheduleAdhanSystemTest: () => Promise<boolean>;
  openNotificationSettings: () => Promise<void>;
}

const PrayerContext = createContext<PrayerContextType | undefined>(undefined);

// Provider
export function PrayerProvider({ children }: { children: ReactNode }) {
  const { isInteractiveReady, isAdhanSettled, markAdhanSettled } = useStartupPhase();
  const { state: appState } = useApp();
  const [state, dispatch] = useReducer(prayerReducer, initialState);
  const scheduleRunIdRef = useRef(0);
  const scheduleInFlightRef = useRef(false);
  const schedulePendingRef = useRef(false);
  const schedulePendingReasonRef = useRef<string | null>(null);
  const requestPrayerScheduleRef = useRef<(reason?: string) => Promise<void>>(async () => { });
  const scheduleAdhanNotificationsRef = useRef<() => Promise<void>>(async () => { });
  const scheduleJummahNotificationsRef = useRef<() => Promise<void>>(async () => { });
  const adhanChannelMigrationDoneRef = useRef(false);
  const startupScheduleBootstrappedRef = useRef(Platform.OS !== 'android');
  /** True after AsyncStorage prefs/settings hydrate via INITIALIZE. */
  const prayerPrefsHydratedRef = useRef(false);
  const lastScheduleRef = useRef<{ dateKey: string; locationKey: string } | null>(null);
  const lastPrayerScheduleAtRef = useRef(0);
  const lastSuccessfulScheduleAtRef = useRef(0);
  const scheduleDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKnownExactStatusRef = useRef<ExactAlarmStatus>(
    Platform.OS === 'android' ? 'unknown' : 'not_applicable'
  );

  const getExactAlarmModule = useCallback(() => {
    const module = (NativeModules as {
      ExactAlarmModule?: {
        canScheduleExactAlarms?: () => Promise<boolean>;
        openExactAlarmSettings?: () => Promise<boolean>;
        getExactAlarmDebugState?: () => Promise<{
          sdkInt?: number;
          canScheduleExactAlarms?: boolean;
          notificationsEnabled?: boolean;
        }>;
      };
    }).ExactAlarmModule;
    return module || null;
  }, []);

  const checkExactAlarmCapability = useCallback(async (): Promise<ExactAlarmStatus> => {
    if (Platform.OS !== 'android') return 'not_applicable';
    if (typeof Platform.Version !== 'number' || Platform.Version < 31) return 'granted';
    try {
      const module = getExactAlarmModule();
      if (!module?.canScheduleExactAlarms) return 'unknown';
      const canSchedule = await module.canScheduleExactAlarms();
      return canSchedule ? 'granted' : 'missing';
    } catch {
      return 'unknown';
    }
  }, [getExactAlarmModule]);

  // Safety: never block deferred idle work forever if schedule is stuck/skipped.
  // Must not fire while a schedule is in-flight (would stampede mid-sync on A17).
  useEffect(() => {
    if (!isInteractiveReady || isAdhanSettled) return;
    const timer = setTimeout(() => {
      if (scheduleInFlightRef.current) return;
      markAdhanSettled();
    }, 45_000);
    return () => clearTimeout(timer);
  }, [isInteractiveReady, isAdhanSettled, markAdhanSettled]);

  // Initialize prayer state after the app becomes interactive so cold-start taps
  // are not competing with prayer-time hydration and calculation work.
  useEffect(() => {
    if (!isInteractiveReady) {
      return;
    }

    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      if (!cancelled) {
        void loadSavedData();
      }
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [isInteractiveReady]);

  useEffect(() => {
    if (!isInteractiveReady) return;

    let isMounted = true;
    const run = async () => {
      const status = await checkExactAlarmCapability();
      if (isMounted) {
        lastKnownExactStatusRef.current = status;
        dispatch({ type: 'SET_EXACT_ALARM_STATUS', payload: status });
      }
    };
    run().catch(() => {
      if (isMounted) {
        lastKnownExactStatusRef.current = Platform.OS === 'android' ? 'unknown' : 'not_applicable';
        dispatch({ type: 'SET_EXACT_ALARM_STATUS', payload: Platform.OS === 'android' ? 'unknown' : 'not_applicable' });
      }
    });
    return () => {
      isMounted = false;
    };
  }, [checkExactAlarmCapability, isInteractiveReady]);

  const getExactAlarmDebugState = useCallback(
    async (
      exactStatus: ExactAlarmStatus,
      notificationStatus: PrayerState['notificationPermission'],
      nativeModuleAvailable: boolean
    ): Promise<ExactAlarmDebugState | null> => {
      if (Platform.OS !== 'android') return null;
      const fallback: ExactAlarmDebugState = {
        sdkInt: typeof Platform.Version === 'number' ? Platform.Version : 0,
        canScheduleExactAlarms:
          exactStatus === 'granted' ||
          (typeof Platform.Version === 'number' && Platform.Version < 31),
        notificationsEnabled: notificationStatus === 'granted',
        nativeModuleAvailable,
        exactAlarmStatus: exactStatus,
      };

      try {
        const module = getExactAlarmModule();
        if (!module?.getExactAlarmDebugState) {
          return fallback;
        }
        const nativeState = await module.getExactAlarmDebugState();
        return {
          sdkInt:
            typeof nativeState?.sdkInt === 'number'
              ? nativeState.sdkInt
              : fallback.sdkInt,
          canScheduleExactAlarms:
            typeof nativeState?.canScheduleExactAlarms === 'boolean'
              ? nativeState.canScheduleExactAlarms
              : fallback.canScheduleExactAlarms,
          notificationsEnabled:
            typeof nativeState?.notificationsEnabled === 'boolean'
              ? nativeState.notificationsEnabled
              : fallback.notificationsEnabled,
          nativeModuleAvailable,
          exactAlarmStatus: exactStatus,
        };
      } catch {
        return fallback;
      }
    },
    [getExactAlarmModule]
  );

  // Update prayer times when location or settings change
  useEffect(() => {
    if (!state.isLoading) {
      updatePrayerTimes().catch((error) => {
        console.warn('updatePrayerTimes failed:', error);
      });
      updateQibla();
      updateHijriDate();
    }
  }, [state.location, state.settings.selectedCity, state.settings.calculationMethod, state.settings.asrMethod, state.isLoading]);

  // Configure notifications (only for native platforms)
  useEffect(() => {
    const setupNotifications = async () => {
      const NotificationsModule = await loadNotificationsIfAvailable();
      if (!NotificationsModule) {
        console.log('Notifications not available (Expo Go or web), skipping setup');
        return;
      }

      NotificationsModule.setNotificationHandler({
        handleNotification: async (notification) => {
          const { playSound, type } = notification.request.content.data || {};
          const isAdhanType = type === 'adhan' || type === 'adhan_test';
          const isDuaReply = type === 'dua_reply' || type === 'dua_response';
          // Foreground adhan: expo-av plays full audio; suppress system sound to avoid double playback.
          // Dua replies (and other remote pushes) must chime so the user notices like prayer alerts.
          const isHadithType = type === 'ahadith_daily' || type === 'hadith_published';
          const shouldPlaySound = isAdhanType
            ? false
            : isDuaReply || isHadithType
              ? true
              : playSound === true;

          return {
            shouldShowAlert: true,
            shouldPlaySound,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
          };
        },
      });

      console.log('Notification handler configured');
    };

    setupNotifications();
  }, []);

  // One-time migration on app open: cancel prayer-related notifications, recreate channels, reschedule (Android)
  useEffect(() => {
    if (!isInteractiveReady || Platform.OS !== 'android' || adhanChannelMigrationDoneRef.current || !state.prayerTimes) return;
    adhanChannelMigrationDoneRef.current = true;

    let cancelled = false;
    let migrationTimer: ReturnType<typeof setTimeout> | null = null;

    const run = async () => {
      const NotificationsModule = await loadNotificationsIfAvailable();
      if (!NotificationsModule) {
        startupScheduleBootstrappedRef.current = true;
        return;
      }
      try {
        const channelsMigrated = await AsyncStorage.getItem(STORAGE_KEYS.ADHAN_CHANNELS_V7_MIGRATED);
        if (!channelsMigrated) {
          await cancelScheduledNotificationsByPredicate(
            NotificationsModule,
            (notification, identifier) => {
              const dataType = (notification as any)?.content?.data?.type;
              return (
                identifier.startsWith('adhan-') ||
                dataType === 'adhan' ||
                dataType === 'reminder' ||
                identifier.startsWith('jummah-') ||
                dataType === 'jummah'
              );
            }
          );
          await configureAndroidNotificationChannels(NotificationsModule, true);
          await AsyncStorage.setItem(STORAGE_KEYS.ADHAN_CHANNELS_V7_MIGRATED, '1');
        } else {
          await configureAndroidNotificationChannels(NotificationsModule, false);
        }
        await requestPrayerScheduleRef.current('startup-migration');
      } finally {
        startupScheduleBootstrappedRef.current = true;
      }
    };

    const task = InteractionManager.runAfterInteractions(() => {
      migrationTimer = setTimeout(() => {
        if (!cancelled) {
          run().catch((e) => console.warn('Adhan channel migration failed:', e));
        }
      }, STARTUP_MIGRATION_DELAY_MS);
    });

    return () => {
      cancelled = true;
      task.cancel();
      if (migrationTimer) {
        clearTimeout(migrationTimer);
      }
    };
  }, [isInteractiveReady, state.prayerTimes]);

  useEffect(() => {
    if (!isInteractiveReady || !isAdhanSettled) {
      return;
    }

    const timer = setTimeout(() => {
      void preloadAdhanAudio();
    }, 12_000);
    return () => clearTimeout(timer);
  }, [isInteractiveReady, isAdhanSettled]);

  // Listen for notification received events (foreground) and play Adhan audio
  useEffect(() => {
    let subscription: any = null;

    const setupListener = async () => {
      const NotificationsModule = await loadNotificationsIfAvailable();
      if (!NotificationsModule) return;

      subscription = NotificationsModule.addNotificationReceivedListener(async (notification: any) => {
        const { prayer, playSound, voice, type, expectedFireAtMs } = notification.request.content.data || {};

        console.log('Notification received (foreground):', { prayer, playSound, voice, type });

        if (type === 'adhan' && typeof expectedFireAtMs === 'number') {
          const delaySeconds = Math.max(0, Math.round((Date.now() - expectedFireAtMs) / 1000));
          dispatch({ type: 'SET_LAST_ADHAN_DELAY_SECONDS', payload: delaySeconds });
          void AsyncStorage.setItem(STORAGE_KEYS.LAST_ADHAN_DELAY_SECONDS, String(delaySeconds)).catch(() => {
            // ignore storage errors
          });
          if (delaySeconds > 90 && __DEV__) {
            console.warn(`[AdhanDelay] expected=${expectedFireAtMs} actual=${Date.now()} delaySeconds=${delaySeconds}`);
          }
        }

        // Play Adhan audio for real prayer notifications and the foreground system test.
        if ((type === 'adhan' || type === 'adhan_test') && playSound) {
          try {
            const prayerName = (prayer || 'fajr') as PrayerName;
            const selectedVoice = (voice as any) || 'barakatullah';
            if (type === 'adhan_test') {
              dispatch({
                type: 'SET_ADHAN_TEST_STATUS',
                payload: {
                  receivedAt: Date.now(),
                  playbackAttemptedAt: Date.now(),
                  playbackOk: null,
                  error: null,
                },
              });
            }
            const played = await playAdhan(selectedVoice, prayerName);
            if (type === 'adhan_test') {
              dispatch({
                type: 'SET_ADHAN_TEST_STATUS',
                payload: {
                  playbackOk: played,
                  error: played ? null : 'playback-unavailable',
                },
              });
            }
          } catch (error) {
            if (type === 'adhan_test') {
              dispatch({
                type: 'SET_ADHAN_TEST_STATUS',
                payload: {
                  playbackOk: false,
                  error: error instanceof Error ? error.message : 'playback-error',
                },
              });
            }
            if (__DEV__) {
              console.log('[PrayerNotifications] Foreground Adhan playback skipped:', error);
            }
          }
        }
      });
    };

    setupListener();

    return () => {
      if (subscription) {
        subscription.remove();
      }
    };
  }, []);

  const prayerTimesScheduleKey = useMemo(() => {
    if (!state.prayerTimes) return null;
    const times = state.prayerTimes;
    return `${times.fajr}|${times.dhuhr}|${times.asr}|${times.maghrib}|${times.isha}`;
  }, [state.prayerTimes]);

  const adhanPreferencesScheduleKey = useMemo(() => {
    const prefs = state.adhanPreferences;
    return [
      prefs.masterEnabled,
      prefs.globalVoice,
      prefs.earlyReminder,
      prefs.earlyReminderMinutes,
      prefs.fajr.enabled,
      prefs.fajr.playSound,
      prefs.dhuhr.enabled,
      prefs.dhuhr.playSound,
      prefs.asr.enabled,
      prefs.asr.playSound,
      prefs.maghrib.enabled,
      prefs.maghrib.playSound,
      prefs.isha.enabled,
      prefs.isha.playSound,
    ].join('|');
  }, [state.adhanPreferences]);

  // Schedule prayer notifications when prayer times or preferences change
  useEffect(() => {
    if (!isInteractiveReady || !prayerTimesScheduleKey) {
      return;
    }

    if (Platform.OS === 'android' && !startupScheduleBootstrappedRef.current) {
      return;
    }

    const task = InteractionManager.runAfterInteractions(() => {
      requestPrayerScheduleRef.current('state-change').catch((error) => {
        console.warn('Failed to schedule prayer/Jummah notifications:', error);
      });
    });

    return () => {
      task.cancel();
    };
  }, [isInteractiveReady, prayerTimesScheduleKey, adhanPreferencesScheduleKey]);

  // Schedule calendar (Qamari) notifications well after adhan sync.
  useEffect(() => {
    if (!isInteractiveReady || !isAdhanSettled || state.isLoading) {
      return;
    }

    let cancelled = false;
    let interactionTask: { cancel: () => void } | null = null;
    const timer = setTimeout(() => {
      interactionTask = InteractionManager.runAfterInteractions(() => {
        if (cancelled) return;
        loadCalendarNotificationPreferences().then((prefs) => {
          scheduleCalendarNotifications(prefs.enabled).catch((err) => {
            if (__DEV__) console.warn('Calendar notification schedule:', err);
          });
        });
      });
    }, 18_000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      interactionTask?.cancel();
    };
  }, [isInteractiveReady, isAdhanSettled, state.isLoading]);

async function configureAndroidNotificationChannels(
    NotificationsModule: typeof import('expo-notifications'),
    migrateLegacyChannels = false,
  ) {
    if (Platform.OS !== 'android') return;

    try {
      const deleteChannel = (NotificationsModule as unknown as {
        deleteNotificationChannelAsync?: (channelId: string) => Promise<void>;
      }).deleteNotificationChannelAsync;

      const getChannel = (NotificationsModule as unknown as {
        getNotificationChannelAsync?: (channelId: string) => Promise<{ sound?: string | null } | null>;
      }).getNotificationChannelAsync;

      const normalizeSound = (value?: string | null): string => {
        return (value || '')
          .toLowerCase()
          .trim()
          .replace(/\.mp3$/, '');
      };

      const ensureChannel = async (
        channelId: string,
        config: Parameters<typeof NotificationsModule.setNotificationChannelAsync>[1],
        expectedSound: string | null,
      ) => {
        if (typeof getChannel === 'function') {
          try {
            const existing = await getChannel(channelId);
            if (existing && typeof deleteChannel === 'function') {
              const existingSound = normalizeSound(existing.sound);
              const expectedNormalized = normalizeSound(expectedSound);
              if (existingSound !== expectedNormalized) {
                await deleteChannel(channelId);
              }
            }
          } catch {
            // Continue and recreate channel below.
          }
        }

        await NotificationsModule.setNotificationChannelAsync(channelId, config);
      };

      // Channel for Fajr Adhan (custom sound)
      await ensureChannel(CHANNEL_IDS.ADHAN_FAJR, {
        name: 'اذان صبح',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      // Channel for other Adhans (custom sound)
      await ensureChannel(CHANNEL_IDS.ADHAN_REGULAR, {
        name: 'اذان (سایر نمازها)',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_FAJR_PASHTO, {
        name: 'د سهار اذان',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_REGULAR_PASHTO, {
        name: 'د نورو لمونځونو اذان',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_FAJR_ENGLISH, {
        name: 'Fajr adhan',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_FAJR_TURKISH, {
        name: 'Sabah ezanı',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_REGULAR_TURKISH, {
        name: 'Ezan (diğer namazlar)',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_FAJR_ARABIC, {
        name: 'أذان الفجر',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_REGULAR_ARABIC, {
        name: 'الأذان (سائر الصلوات)',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      await ensureChannel(CHANNEL_IDS.ADHAN_REGULAR_ENGLISH, {
        name: 'Adhan (other prayers)',
        importance: NotificationsModule.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1a4d3e',
        sound: ANDROID_ADHAN_SOUND_FILENAME,
        enableVibrate: true,
        showBadge: true,
      }, ANDROID_ADHAN_SOUND_FILENAME);

      // Channel for silent prayer notifications
      await ensureChannel(CHANNEL_IDS.PRAYER_SILENT, {
        name: 'یادآوری نماز (بی‌صدا)',
        importance: NotificationsModule.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 100],
        lightColor: '#1a4d3e',
        sound: null,
        enableVibrate: true,
        showBadge: true,
      }, null);

      // Channel for early reminders
      await ensureChannel(CHANNEL_IDS.PRAYER_REMINDER, {
        name: 'یادآوری قبل از نماز',
        importance: NotificationsModule.AndroidImportance.LOW,
        vibrationPattern: [0, 50],
        lightColor: '#D4AF37',
        sound: null,
        enableVibrate: true,
        showBadge: false,
      }, null);

      await ensureChannel(CHANNEL_IDS.PRAYER_REMINDER_PASHTO, {
        name: 'د لمانځه مخکینۍ یادونه',
        importance: NotificationsModule.AndroidImportance.LOW,
        vibrationPattern: [0, 50],
        lightColor: '#D4AF37',
        sound: null,
        enableVibrate: true,
        showBadge: false,
      }, null);

      await ensureChannel(CHANNEL_IDS.PRAYER_REMINDER_TURKISH, {
        name: 'Namaz öncesi hatırlatma',
        importance: NotificationsModule.AndroidImportance.LOW,
        vibrationPattern: [0, 50],
        lightColor: '#D4AF37',
        sound: null,
        enableVibrate: true,
        showBadge: false,
      }, null);

      await ensureChannel(CHANNEL_IDS.PRAYER_REMINDER_ARABIC, {
        name: 'تذكير قبل الصلاة',
        importance: NotificationsModule.AndroidImportance.LOW,
        vibrationPattern: [0, 50],
        lightColor: '#D4AF37',
        sound: null,
        enableVibrate: true,
        showBadge: false,
      }, null);

      await ensureChannel(CHANNEL_IDS.PRAYER_REMINDER_ENGLISH, {
        name: 'Pre-prayer reminder',
        importance: NotificationsModule.AndroidImportance.LOW,
        vibrationPattern: [0, 50],
        lightColor: '#D4AF37',
        sound: null,
        enableVibrate: true,
        showBadge: false,
      }, null);

      // Channel for calendar (Qamari) event notifications
      await ensureChannel(CHANNEL_IDS.CALENDAR_QAMARI, {
        name: 'مناسبت‌های قمری',
        importance: NotificationsModule.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 100],
        enableVibrate: true,
        showBadge: true,
      }, null);

      // Channel for weekly Jummah reminder
      await ensureChannel(CHANNEL_IDS.JUMMAH_REMINDER, {
        name: 'یادآوری نماز جمعه',
        importance: NotificationsModule.AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 120, 180],
        lightColor: '#1a4d3e',
        sound: null,
        enableVibrate: true,
        showBadge: true,
      }, null);

      if (migrateLegacyChannels && typeof deleteChannel === 'function') {
        await Promise.allSettled([
          deleteChannel('adhan-fajr'),
          deleteChannel('adhan-regular'),
          deleteChannel('adhan-fajr-v1'),
          deleteChannel('adhan-regular-v1'),
          deleteChannel('adhan-fajr-v2'),
          deleteChannel('adhan-regular-v2'),
          deleteChannel('adhan-fajr-v3'),
          deleteChannel('adhan-regular-v3'),
          deleteChannel('adhan-fajr-v4'),
          deleteChannel('adhan-regular-v4'),
          deleteChannel('adhan-fajr-v5'),
          deleteChannel('adhan-regular-v5'),
          deleteChannel('adhan-fajr-v6'),
          deleteChannel('adhan-regular-v6'),
          deleteChannel('prayer-silent'),
          deleteChannel('prayer-silent-v1'),
          deleteChannel('prayer-reminder'),
          deleteChannel('prayer-reminder-v1'),
          deleteChannel('jummah-reminder'),
          deleteChannel('jummah-reminder-v1'),
        ]);
      }
    } catch (error) {
      console.error('Failed to configure notification channels:', error);
    }
  }

  function toCityKey(selectedCity: string | null): string | undefined {
    return normalizeCityKey(selectedCity);
  }

  /** Preload region first so world city keys resolve (e.g. central-asia_*). */
  async function resolveCityKey(selectedCity: string | null): Promise<string | undefined> {
    if (!selectedCity) return undefined;
    try {
      await preloadRegionForCityKey(selectedCity);
    } catch {
      // Keep going; normalize may still succeed for bundled cities.
    }
    return normalizeCityKey(selectedCity);
  }

  async function loadPrayerTimesFor(
    location: LocationType,
    selectedCity: string | null,
    settings: PrayerSettings,
    options?: { allowNetwork?: boolean },
  ) {
    try {
      const cityKey = await resolveCityKey(selectedCity);
      const result = await getPrayerTimesForDate({
        cityKey,
        location,
        date: new Date(),
        // First paint / hydrate must not block on Diyanet; warm later if needed.
        allowNetwork: options?.allowNetwork ?? false,
      });
      dispatch({
        type: 'SET_PRAYER_TIMES',
        payload: result.times,
      });
      dispatch({ type: 'SET_ERROR', payload: null });
    } catch (error) {
      console.error('Failed to load prayer times (agent):', error);
      const fallbackBase = calculatePrayerTimes(
        new Date(),
        location,
        settings.calculationMethod,
        isHanafiMadhhab(getActiveMadhhab()) ? settings.asrMethod : 'Standard',
      );
      const fallback = applyPrayerTimeOffsets(
        fallbackBase,
        await resolveCityKey(selectedCity),
        location
      );
      dispatch({ type: 'SET_PRAYER_TIMES', payload: fallback });
    }
  }

  async function loadSavedData() {
    try {
      const [locationJson, settingsJson, adhanPrefs, globallySelectedCity, lastDelaySecondsRaw] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.LOCATION),
        AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
        loadAdhanPreferences(),
        AsyncStorage.getItem(STORAGE_KEYS.SELECTED_CITY),
        AsyncStorage.getItem(STORAGE_KEYS.LAST_ADHAN_DELAY_SECONDS),
      ]);

      const parsedSettings = settingsJson ? { ...DEFAULT_SETTINGS, ...JSON.parse(settingsJson) } : DEFAULT_SETTINGS;
      const hijriOffsetDays = clampHijriOffsetDays(parsedSettings.hijriOffsetDays);
      const settings = { ...parsedSettings, hijriOffsetDays };
      setUserHijriOffsetDays(hijriOffsetDays);
      let effectiveSettings = settings;
      let shouldPersistSettings = parsedSettings.hijriOffsetDays !== hijriOffsetDays;

      let location = DEFAULT_LOCATION;
      let name = 'کابل';

      // Preload from raw keys before normalize — world DB is lazy.
      const rawCityCandidate = settings.selectedCity || globallySelectedCity;
      if (rawCityCandidate) {
        await preloadRegionForCityKey(rawCityCandidate).catch(() => undefined);
      }

      const normalizedSettingsCityKey = toCityKey(settings.selectedCity);
      const normalizedGlobalCityKey = toCityKey(globallySelectedCity);
      const resolvedCityKey = normalizedSettingsCityKey || normalizedGlobalCityKey;

      if (resolvedCityKey) {
        await preloadRegionForCityKey(resolvedCityKey).catch(() => undefined);
        const selected = getCity(resolvedCityKey);
        if (selected) {
          location = {
            latitude: selected.lat,
            longitude: selected.lon,
            altitude: selected.altitude || 0,
            timezone: selected.timezone,
          };
          name = selected.name;

          if (settings.selectedCity !== resolvedCityKey) {
            effectiveSettings = { ...effectiveSettings, selectedCity: resolvedCityKey };
            shouldPersistSettings = true;
          }
        }
      } else if (locationJson) {
        const saved = JSON.parse(locationJson);
        location = saved.location;
        name = saved.name;
      }

      prayerPrefsHydratedRef.current = true;
      dispatch({ type: 'INITIALIZE', payload: { location, settings: effectiveSettings, adhanPreferences: adhanPrefs, name } });
      const parsedDelay = Number.parseInt(lastDelaySecondsRaw || '', 10);
      if (Number.isFinite(parsedDelay) && parsedDelay >= 0) {
        dispatch({ type: 'SET_LAST_ADHAN_DELAY_SECONDS', payload: parsedDelay });
      }
      await loadPrayerTimesFor(location, effectiveSettings.selectedCity, effectiveSettings);
      if (shouldPersistSettings) {
        await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(effectiveSettings));
      }

      const qibla = getDisplayQiblaBearing(location, resolvedCityKey ?? effectiveSettings.selectedCity);
      dispatch({ type: 'SET_QIBLA', payload: qibla });

      const hijri = getCalendarTruth().hijri;
      dispatch({ type: 'SET_HIJRI_DATE', payload: hijri });
    } catch (error) {
      console.error('Failed to load prayer data:', error);
      const fallbackSettings: PrayerSettings = {
        ...DEFAULT_SETTINGS,
        selectedCity: 'afghanistan_kabul',
      };
      setUserHijriOffsetDays(0);
      prayerPrefsHydratedRef.current = true;
      dispatch({
        type: 'INITIALIZE',
        payload: {
          location: DEFAULT_LOCATION,
          settings: fallbackSettings,
          adhanPreferences: DEFAULT_ADHAN_PREFERENCES,
          name: 'کابل',
        },
      });
      await loadPrayerTimesFor(DEFAULT_LOCATION, 'afghanistan_kabul', fallbackSettings);

      const qibla = getDisplayQiblaBearing(DEFAULT_LOCATION, 'afghanistan_kabul');
      dispatch({ type: 'SET_QIBLA', payload: qibla });

      const hijri = getCalendarTruth().hijri;
      dispatch({ type: 'SET_HIJRI_DATE', payload: hijri });
    }
  }

  function getCityName(key: string): string {
    const names: Record<string, string> = {
      kabul: 'کابل',
      herat: 'هرات',
      mazar: 'مزارشریف',
      kandahar: 'قندهار',
      jalalabad: 'جلال‌آباد',
      kunduz: 'قندوز',
      ghazni: 'غزنی',
      bamiyan: 'بامیان',
      farah: 'فراه',
      badakhshan: 'بدخشان',
    };
    return names[key] || key;
  }

  const updatePrayerTimes = useCallback(async () => {
    await loadPrayerTimesFor(state.location, state.settings.selectedCity, state.settings, {
      allowNetwork: true,
    });
  }, [state.location, state.settings]);

  const getDateKey = useCallback((date: Date, timeZone?: string) => {
    return getDateKeyInTimezone(date, timeZone || state.location.timezone);
  }, [state.location.timezone]);

  const getTimezoneOffsetMinutes = useCallback((timeZone: string | undefined, date: Date): number => {
    if (!timeZone) return date.getTimezoneOffset() * -1;
    try {
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      const parts = dtf.formatToParts(date);
      const lookup = (type: string) => parts.find((p) => p.type === type)?.value || '00';
      const y = lookup('year');
      const m = lookup('month');
      const d = lookup('day');
      const hh = lookup('hour');
      const mm = lookup('minute');
      const ss = lookup('second');
      const asUTC = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`);
      return Math.round((asUTC.getTime() - date.getTime()) / 60000);
    } catch {
      return date.getTimezoneOffset() * -1;
    }
  }, []);

  const buildDateFromLocalTimeInTimezone = useCallback(
    (anchorDate: Date, time: string, timeZone: string | undefined): Date => {
      const [hh, mm] = time.split(':').map((v) => parseInt(v, 10));
      const tzOffsetMinutes = getTimezoneOffsetMinutes(timeZone, anchorDate);
      const utcMillis =
        Date.UTC(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), hh, mm) -
        tzOffsetMinutes * 60 * 1000;
      return new Date(utcMillis);
    },
    [getTimezoneOffsetMinutes]
  );

  const isFridayInTimezone = useCallback((date: Date, timeZone: string | undefined): boolean => {
    try {
      const weekday = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short',
      }).format(date);
      return weekday === 'Fri';
    } catch {
      return date.getDay() === 5;
    }
  }, []);

  const getLocationKey = useCallback(() => {
    const cityKey = state.settings.selectedCity;
    if (cityKey) return `city:${cityKey}`;
    const { latitude, longitude } = state.location;
    return `gps:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  }, [state.location, state.settings.selectedCity]);

  const isAfghanistanCityKey = useCallback((cityKey?: string | null) => {
    return (normalizeCityKey(cityKey) ?? '').startsWith('afghanistan_');
  }, []);

  async function cancelScheduledNotificationsByPredicate(
    NotificationsModule: typeof import('expo-notifications'),
    shouldCancel: (notification: any, identifier: string) => boolean
  ) {
    const scheduled = await NotificationsModule.getAllScheduledNotificationsAsync();
    for (const notification of scheduled) {
      const identifier = (notification as any)?.identifier || '';
      if (!identifier) continue;
      if (shouldCancel(notification, identifier)) {
        await NotificationsModule.cancelScheduledNotificationAsync(identifier);
      }
    }
  }

  function updateQibla() {
    const qibla = getDisplayQiblaBearing(state.location, state.settings.selectedCity);
    dispatch({ type: 'SET_QIBLA', payload: qibla });
  }

  function updateHijriDate() {
    const hijri = getCalendarTruth().hijri;
    dispatch({ type: 'SET_HIJRI_DATE', payload: hijri });
  }

  const refreshPrayerTimes = useCallback(() => {
    updatePrayerTimes().catch((error) => {
      console.warn('updatePrayerTimes failed:', error);
    });
    updateHijriDate();
  }, [updatePrayerTimes]);

  const updatePrayerTimesRef = useRef(updatePrayerTimes);
  updatePrayerTimesRef.current = updatePrayerTimes;

  useEffect(() => {
    const unsubscribe = subscribeActiveMadhhab(() => {
      updatePrayerTimesRef.current().catch((error) => {
        console.warn('updatePrayerTimes failed:', error);
      });
      void requestPrayerScheduleRef.current('madhhab');
    });
    void hydrateMadhhab();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isInteractiveReady || !state.prayerTimes) return;
    // Force so language/font flips are not dropped by the 15s throttle
    // when the user switches Pashto ↔ Dari quickly.
    void pushWidgetSnapshot(state.prayerTimes, state.locationName, {
      force: true,
      cityKey: toCityKey(state.settings.selectedCity),
      location: state.location,
      timezone: state.location.timezone,
      appLanguage: appState.preferences.appLanguage,
      dariFont: appState.preferences.dariFont,
      pashtoFont: appState.preferences.pashtoFont,
      themeMode: appState.preferences.theme,
      horizonDays: 30,
    });
    // Multi-day only after adhan schedule settles — avoids racing 7-day native JSON.
    if (!isAdhanSettled) return;
    let cancelled = false;
    let interactionTask: { cancel: () => void } | null = null;
    const timer = setTimeout(() => {
      if (cancelled) return;
      interactionTask = InteractionManager.runAfterInteractions(() => {
        if (cancelled) return;
        void pushWidgetSnapshot(state.prayerTimes, state.locationName, {
          force: true,
          cityKey: toCityKey(state.settings.selectedCity),
          location: state.location,
          timezone: state.location.timezone,
          appLanguage: appState.preferences.appLanguage,
          dariFont: appState.preferences.dariFont,
          pashtoFont: appState.preferences.pashtoFont,
          themeMode: appState.preferences.theme,
          horizonDays: 30,
        });
      });
    }, 15_000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      interactionTask?.cancel();
    };
  }, [
    isInteractiveReady,
    isAdhanSettled,
    state.prayerTimes,
    state.locationName,
    state.location,
    state.settings.selectedCity,
    appState.preferences.appLanguage,
    appState.preferences.dariFont,
    appState.preferences.pashtoFont,
    appState.preferences.theme,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active' || !state.prayerTimes || !isInteractiveReady) return;
      void pushWidgetSnapshot(state.prayerTimes, state.locationName, {
        force: true,
        cityKey: toCityKey(state.settings.selectedCity),
        location: state.location,
        timezone: state.location.timezone,
        appLanguage: appState.preferences.appLanguage,
        dariFont: appState.preferences.dariFont,
        pashtoFont: appState.preferences.pashtoFont,
        themeMode: appState.preferences.theme,
        // Keep a long local horizon so WidgetKit remains correct while the app is closed.
        horizonDays: 30,
      });
    });
    return () => subscription.remove();
  }, [
    isInteractiveReady,
    isAdhanSettled,
    state.prayerTimes,
    state.locationName,
    state.location,
    appState.preferences.appLanguage,
    appState.preferences.dariFont,
    appState.preferences.pashtoFont,
    appState.preferences.theme,
    state.settings.selectedCity,
  ]);

  // Idle network warm long after adhan settles (does not block schedule).
  useEffect(() => {
    if (!isAdhanSettled || !state.location) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      void loadPrayerTimesFor(state.location, state.settings.selectedCity, state.settings, {
        allowNetwork: true,
      });
    }, 25_000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAdhanSettled, state.location, state.settings.selectedCity, state.settings]);

  // Reschedule Adhan notifications on app resume, day change, and iOS health checks
  useEffect(() => {
    let midnightTimeout: ReturnType<typeof setTimeout> | null = null;

    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(now);
      nextMidnight.setHours(24, 0, 5, 0);
      const delay = nextMidnight.getTime() - now.getTime();
      if (delay > 0) {
        midnightTimeout = setTimeout(async () => {
          refreshPrayerTimes();
          try {
            await requestPrayerScheduleRef.current('midnight-refresh');
          } catch (error) {
            console.warn('Failed to reschedule at midnight:', error);
          }
          scheduleMidnightRefresh();
        }, delay);
      }
    };

    scheduleMidnightRefresh();

    const subscription = AppState.addEventListener('change', async (stateStatus) => {
      if (stateStatus !== 'active') return;
      const previousExact = lastKnownExactStatusRef.current;
      const latestExact = await checkExactAlarmCapability();
      lastKnownExactStatusRef.current = latestExact;
      dispatch({ type: 'SET_EXACT_ALARM_STATUS', payload: latestExact });
      const exactRecovered =
        previousExact === 'missing' && latestExact === 'granted';
      if (exactRecovered) {
        try {
          await requestPrayerScheduleRef.current('exact-granted');
        } catch (error) {
          console.warn('Failed to reschedule after exact-alarm grant:', error);
        }
        return;
      }

      // Cold-start: let startup-migration own the first schedule.
      if (!startupScheduleBootstrappedRef.current) {
        return;
      }

      const currentKey = getDateKey(new Date());
      const locationKey = getLocationKey();

      if (isIOSScheduleHealthPlatform()) {
        try {
          const NotificationsModule = await loadNotificationsIfAvailable();
          let pendingAdhanCount = 0;
          if (NotificationsModule) {
            const scheduled = await NotificationsModule.getAllScheduledNotificationsAsync();
            pendingAdhanCount = scheduled.filter((notification) => {
              const identifier = String((notification as any)?.identifier || '');
              const type = (notification as any)?.content?.data?.type;
              return (
                type === 'adhan' ||
                (identifier.startsWith('adhan-') && !identifier.endsWith('-reminder'))
              );
            }).length;
          }

          const enabledPrayerCount = state.adhanPreferences.masterEnabled
            ? (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]).filter(
                (prayer) => state.adhanPreferences[prayer].enabled
              ).length
            : 0;

          const { shouldReschedule, reason } = evaluateIOSActivationReschedule({
            currentDateKey: currentKey,
            currentLocationKey: locationKey,
            pendingAdhanCount,
            expectedNext24hAdhanCount: enabledPrayerCount,
            lastSync: await loadIOSScheduleSyncMetadata(),
            timezoneSnapshot: getDeviceTimezoneSnapshot(),
          });

          if (shouldReschedule) {
            refreshPrayerTimes();
            try {
              await requestPrayerScheduleRef.current(reason);
            } catch (error) {
              console.warn('Failed to reschedule on iOS activation health check:', error);
            }
          } else {
            void syncNotificationCoverageFromStorage();
          }
        } catch (error) {
          console.warn('iOS activation health check failed:', error);
        }
        return;
      }

      if (Platform.OS === 'android') {
        try {
          const health = await getNativeAdhanHealth();
          const enabledPrayerCount = state.adhanPreferences.masterEnabled
            ? (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]).filter(
                (prayer) => state.adhanPreferences[prayer].enabled,
              ).length
            : 0;

          const { shouldReschedule, reason } = evaluateAndroidActivationReschedule({
            health,
            enabledPrayerCount,
          });

          if (shouldReschedule) {
            refreshPrayerTimes();
            try {
              await requestPrayerScheduleRef.current(reason);
            } catch (error) {
              console.warn('Failed to reschedule on Android activation health check:', error);
            }
            return;
          }
        } catch (error) {
          console.warn('Android activation health check failed:', error);
        }
      }

      const last = lastScheduleRef.current;
      if (!last || last.dateKey !== currentKey || last.locationKey !== locationKey) {
        refreshPrayerTimes();
        try {
          await requestPrayerScheduleRef.current('app-resume');
        } catch (error) {
          console.warn('Failed to reschedule on resume:', error);
        }
      }
    });

    return () => {
      if (midnightTimeout) clearTimeout(midnightTimeout);
      subscription.remove();
    };
  }, [
    checkExactAlarmCapability,
    getDateKey,
    getLocationKey,
    refreshPrayerTimes,
    state.adhanPreferences,
  ]);

  const setCity = useCallback(async (cityKey: string) => {
    const shortCityKey = cityKey.startsWith('afghanistan_')
      ? cityKey.replace('afghanistan_', '')
      : cityKey;
    const resolvedCityKey = `afghanistan_${shortCityKey}`;
    const location = AFGHAN_CITIES[shortCityKey];
    if (location) {
      const name = getCityName(shortCityKey);
      dispatch({ type: 'SET_LOCATION', payload: { location, name } });
      dispatch({ type: 'SET_SETTINGS', payload: { selectedCity: resolvedCityKey } });

      await AsyncStorage.setItem(STORAGE_KEYS.LOCATION, JSON.stringify({ location, name }));
      await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_CITY, resolvedCityKey);
      await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ ...state.settings, selectedCity: resolvedCityKey }));
    }
  }, [state.settings]);

  const setCustomLocation = useCallback(async (location: LocationType, name: string, cityKey?: string) => {
    const resolvedCityKey = toCityKey(cityKey || null) || null;
    const cityCountry = resolvedCityKey ? getCity(resolvedCityKey)?.country : undefined;
    const persistedLocation: LocationType = {
      ...location,
      countryCode: location.countryCode || cityCountry,
    };
    dispatch({ type: 'SET_LOCATION', payload: { location: persistedLocation, name } });
    dispatch({ type: 'SET_SETTINGS', payload: { selectedCity: resolvedCityKey } });

    await AsyncStorage.setItem(STORAGE_KEYS.LOCATION, JSON.stringify({ location: persistedLocation, name }));
    if (resolvedCityKey) {
      await AsyncStorage.setItem(STORAGE_KEYS.SELECTED_CITY, resolvedCityKey);
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.SELECTED_CITY);
    }
    await AsyncStorage.setItem(
      STORAGE_KEYS.SETTINGS,
      JSON.stringify({ ...state.settings, selectedCity: resolvedCityKey })
    );
  }, [state.settings]);

  const turkishDefaultCityRef = useRef(false);
  useEffect(() => {
    if (state.isLoading || appState.preferences.appLanguage !== 'turkish') return;
    if (turkishDefaultCityRef.current) return;
    const selected = state.settings.selectedCity;
    const factoryCity = !selected || selected === 'afghanistan_kabul' || selected === 'kabul';
    const factoryName = !state.locationName || state.locationName === 'کابل' || state.locationName === 'Kabul';
    if (!factoryCity || !factoryName) {
      turkishDefaultCityRef.current = true;
      return;
    }
    turkishDefaultCityRef.current = true;
    void (async () => {
      try {
        await preloadRegionForCityKey('turkey_province_istanbul');
        const city = getCity('turkey_province_istanbul');
        if (!city) {
          turkishDefaultCityRef.current = false;
          return;
        }
        const location: LocationType = {
          latitude: city.lat,
          longitude: city.lon,
          altitude: city.altitude || 0,
          timezone: city.timezone,
          countryCode: city.country,
        };
        await setCustomLocation(location, 'İstanbul', city.key);
      } catch (error) {
        console.warn('Turkish default city switch failed:', error);
        turkishDefaultCityRef.current = false;
      }
    })();
  }, [
    appState.preferences.appLanguage,
    setCustomLocation,
    state.isLoading,
    state.locationName,
    state.settings.selectedCity,
  ]);

  const updateSettings = useCallback(async (settings: Partial<PrayerSettings>) => {
    let nextSettings = settings;
    let hijriOffsetChanged = false;
    if (settings.hijriOffsetDays !== undefined) {
      const hijriOffsetDays = clampHijriOffsetDays(settings.hijriOffsetDays);
      if (hijriOffsetDays === state.settings.hijriOffsetDays && Object.keys(settings).length === 1) {
        return;
      }
      setUserHijriOffsetDays(hijriOffsetDays);
      nextSettings = { ...settings, hijriOffsetDays };
      hijriOffsetChanged = hijriOffsetDays !== state.settings.hijriOffsetDays;
    }

    dispatch({ type: 'SET_SETTINGS', payload: nextSettings });

    const newSettings = { ...state.settings, ...nextSettings };
    await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(newSettings));

    if (!hijriOffsetChanged) return;

    dispatch({ type: 'SET_HIJRI_DATE', payload: getCalendarTruth().hijri });
    if (state.prayerTimes) {
      void pushWidgetSnapshot(state.prayerTimes, state.locationName, {
        force: true,
        cityKey: toCityKey(newSettings.selectedCity),
        location: state.location,
        timezone: state.location.timezone,
        appLanguage: appState.preferences.appLanguage,
        dariFont: appState.preferences.dariFont,
        pashtoFont: appState.preferences.pashtoFont,
        themeMode: appState.preferences.theme,
        horizonDays: 30,
      });
    }
    loadCalendarNotificationPreferences().then((prefs) => {
      scheduleCalendarNotifications(prefs.enabled).catch((err) => {
        if (__DEV__) console.warn('Calendar notification schedule:', err);
      });
    });
  }, [
    appState.preferences.appLanguage,
    appState.preferences.dariFont,
    appState.preferences.pashtoFont,
    state.location,
    state.locationName,
    state.prayerTimes,
    state.settings,
  ]);

  const updateAdhanPreferences = useCallback(async (preferences: Partial<AdhanPreferences>) => {
    const newPreferences = { ...state.adhanPreferences, ...preferences };
    dispatch({ type: 'SET_ADHAN_PREFERENCES', payload: newPreferences });
    await saveAdhanPreferences(newPreferences);

    // Reschedule notifications with new preferences
    if (state.prayerTimes) {
      try {
        await requestPrayerScheduleRef.current('preferences-update');
      } catch (error) {
        console.warn('Failed to reschedule prayer/Jummah notifications:', error);
      }
    }
  }, [state.adhanPreferences, state.prayerTimes]);

  const requestLocationPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') {
      try {
        if (navigator.geolocation) {
          return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition(
              () => {
                dispatch({ type: 'SET_PERMISSION', payload: 'granted' });
                resolve(true);
              },
              () => {
                dispatch({ type: 'SET_PERMISSION', payload: 'denied' });
                resolve(false);
              }
            );
          });
        }
      } catch (error) {
        dispatch({ type: 'SET_PERMISSION', payload: 'denied' });
        return false;
      }
    }

    if (!getExpoLocation()) {
      dispatch({ type: 'SET_PERMISSION', payload: 'denied' });
      return false;
    }

    try {
      const { status } = await getExpoLocation()!.requestForegroundPermissionsAsync();
      dispatch({ type: 'SET_PERMISSION', payload: status === 'granted' ? 'granted' : 'denied' });
      return status === 'granted';
    } catch (error) {
      console.error('Location permission error:', error);
      dispatch({ type: 'SET_PERMISSION', payload: 'denied' });
      return false;
    }
  }, []);

  const checkNotificationPermission = useCallback(async (): Promise<'granted' | 'denied' | 'blocked' | 'undetermined'> => {
    const NotificationsModule = await loadNotificationsIfAvailable();
    if (!NotificationsModule) {
      return 'undetermined';
    }

    try {
      const permissionStatus = await NotificationsModule.getPermissionsAsync();
      const status = permissionStatus?.status;
      if (status === 'granted') return 'granted';
      if (status === 'denied') {
        const canAskAgain = (permissionStatus as any)?.canAskAgain;
        return canAskAgain === false ? 'blocked' : 'denied';
      }
      return 'undetermined';
    } catch (error) {
      console.error('Error checking notification permission:', error);
      return 'undetermined';
    }
  }, []);

  const detectLocation = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });

    try {
      const result = await detectLocationAndFindCity();
      if (!result.success || !result.cityKey) {
        dispatch({ type: 'SET_ERROR', payload: result.error || 'خطا در تشخیص موقعیت' });
        return;
      }

      await preloadRegionForCityKey(result.cityKey);
      const city = getCity(result.cityKey);
      if (!city) {
        dispatch({ type: 'SET_ERROR', payload: 'شهر یا استان یافت شد ولی در پایگاه داده ثبت نشده است' });
        return;
      }

      const location: LocationType = {
        latitude: result.coordinates?.lat ?? city.lat,
        longitude: result.coordinates?.lon ?? city.lon,
        altitude: city.altitude || 0,
        timezone: city.timezone,
        countryCode: result.countryCode || city.country,
      };

      await setCustomLocation(location, city.name, city.key);
      await loadPrayerTimesFor(location, city.key, { ...state.settings, selectedCity: city.key });

      const qibla = getDisplayQiblaBearing(location, city.key);
      dispatch({ type: 'SET_QIBLA', payload: qibla });
    } catch (error) {
      console.error('Location detection error:', error);
      dispatch({ type: 'SET_ERROR', payload: 'خطا در تشخیص موقعیت' });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [setCustomLocation, state.settings]);

  const isValidDate = useCallback((date: Date): boolean => {
    return date instanceof Date && !isNaN(date.getTime()) && date.getTime() > 0;
  }, []);

  const areTimesOrdered = useCallback((times: PrayerTimes): boolean => {
    const ordered = [times.fajr, times.sunrise, times.dhuhr, times.asr, times.maghrib, times.isha];
    if (ordered.some((t) => !isValidDate(t))) return false;
    for (let i = 1; i < ordered.length; i++) {
      if (ordered[i].getTime() <= ordered[i - 1].getTime()) return false;
    }
    return true;
  }, [isValidDate]);

  const extractTriggerMs = useCallback((trigger: any): number | null => {
    if (!trigger) return null;
    const candidate = trigger.date ?? trigger.value ?? trigger.timestamp;
    if (candidate instanceof Date) return candidate.getTime();
    if (typeof candidate === 'number') return candidate;
    if (typeof candidate === 'string') {
      const parsed = Date.parse(candidate);
      return Number.isNaN(parsed) ? null : parsed;
    }
    return null;
  }, []);

  const isPrayerRelatedNotification = useCallback((notification: any): boolean => {
    const identifier = String(notification?.identifier || '');
    const type = (notification?.content?.data?.type as string | undefined) || '';
    return (
      identifier.startsWith('adhan-') ||
      identifier.startsWith('jummah-') ||
      type === 'adhan' ||
      type === 'reminder' ||
      type === 'jummah'
    );
  }, []);

  const getScheduledNotificationType = useCallback((notification: any): string => {
    return String(notification?.content?.data?.type || '');
  }, []);

  const isAdhanScheduledNotification = useCallback((notification: any): boolean => {
    const identifier = String(notification?.identifier || '');
    const type = getScheduledNotificationType(notification);
    const byIdentifier = identifier.startsWith('adhan-') && !identifier.endsWith('-reminder');
    return type === 'adhan' || byIdentifier;
  }, [getScheduledNotificationType]);

  const buildExpectedPrayerNotifications = useCallback(async (now: Date): Promise<ExpectedPrayerNotification[]> => {
    if (!state.prayerTimes || !state.adhanPreferences.masterEnabled) return [];

    const cityKey = toCityKey(state.settings.selectedCity);
    const useNativeEngine = Platform.OS === 'android' && canUseNativeAdhanScheduler();
    const { adhanPreferences } = state;
    const fallbackTimeZone =
      state.location.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const rollingDays =
      Platform.OS === 'android'
        ? ANDROID_ADHAN_ROLLING_DAYS
        : getIosAzanRollingDays(adhanPreferences.earlyReminder);
    const adhanSoundFilename = getAdhanSoundFilename(Platform.OS);

    const prayerKeys: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const enabledPrayers = prayerKeys.filter((prayer) => adhanPreferences[prayer].enabled);
    const expected: ExpectedPrayerNotification[] = [];

    for (let dayOffset = 0; dayOffset < rollingDays; dayOffset++) {
      const startKey = getDateKeyInTimezone(now, fallbackTimeZone);
      const dateKeyForDay = addDaysToDateKey(startKey, dayOffset);
      const targetDate = buildZonedLocalTime(dateKeyForDay, '12:00', fallbackTimeZone);

      let dayTimes: PrayerTimes;
      let dayTimeZone = fallbackTimeZone;
      try {
        const result = await getPrayerTimesForDate({
          cityKey,
          location: state.location,
          date: targetDate,
          allowNetwork: false,
        });
        // Agent already applies country policy offsets.
        dayTimes = result.times;
        dayTimeZone = result.timezone || dayTimeZone;
      } catch {
        const fallbackTimes = calculatePrayerTimes(
          targetDate,
          state.location,
          state.settings.calculationMethod,
          isHanafiMadhhab(getActiveMadhhab()) ? state.settings.asrMethod : 'Standard',
        );
        dayTimes = applyPrayerTimeOffsets(fallbackTimes, cityKey, state.location);
      }

      if (!areTimesOrdered(dayTimes)) {
        const fallbackTimes = calculatePrayerTimes(
          targetDate,
          state.location,
          state.settings.calculationMethod,
          isHanafiMadhhab(getActiveMadhhab()) ? state.settings.asrMethod : 'Standard',
        );
        dayTimes = applyPrayerTimeOffsets(fallbackTimes, cityKey, state.location);
      }

      const weekdayAnchor = buildDateFromLocalTimeInTimezone(targetDate, '12:00', dayTimeZone);
      const isFriday = isFridayInTimezone(weekdayAnchor, dayTimeZone);

      for (const prayerKey of enabledPrayers) {
        const prayerSettings = adhanPreferences[prayerKey];
        const isFridayJummah = prayerKey === 'dhuhr' && isFriday;
        // Use canonical dhuhr (Afghanistan = 12:30 including Friday; no 13:00 override).
        const scheduleTime = new Date(dayTimes[prayerKey]);
        if (!isValidDate(scheduleTime) || scheduleTime <= now) continue;

        if (__DEV__ && Platform.OS === 'ios' && prayerKey === 'dhuhr') {
          console.log('[DhuhrSchedule][iOS]', {
            dayOffset,
            cityKey: cityKey ?? null,
            isFridayJummah,
            triggerAt: scheduleTime.toISOString(),
          });
        }

        const dayKey = getDateKey(scheduleTime, dayTimeZone);

        if (!useNativeEngine) {
          const content = isFridayJummah
            ? getJummahNotificationContent(appState.preferences.appLanguage)
            : getNotificationContent(prayerKey, true, appState.preferences.appLanguage);
          const channels = adhanChannelIds(appState.preferences.appLanguage);
          const channelId = prayerKey === 'fajr' ? channels.fajr : channels.regular;
          const adhanId = isFridayJummah
            ? `adhan-jummah-${dayKey}`
            : `adhan-${prayerKey}-${dayKey}`;

          const shouldPlaySound = prayerSettings.playSound;

          expected.push({
            id: adhanId,
            type: 'adhan',
            prayerKey,
            dayKey,
            triggerDate: scheduleTime,
            channelId,
            title: content.title,
            subtitle: content.subtitle,
            body: content.body,
            sound: shouldPlaySound ? adhanSoundFilename : false,
            ...(Platform.OS === 'ios' && shouldPlaySound
              ? { interruptionLevel: 'timeSensitive' as const }
              : {}),
            data: {
              prayer: prayerKey,
              type: 'adhan',
              playSound: shouldPlaySound,
              voice: prayerSettings.selectedVoice,
              dayKey,
              isJummah: isFridayJummah,
              expectedFireAtMs: scheduleTime.getTime(),
            },
          });
        }

        if (adhanPreferences.earlyReminder && adhanPreferences.earlyReminderMinutes > 0) {
          const reminderTime = new Date(
            scheduleTime.getTime() - adhanPreferences.earlyReminderMinutes * 60 * 1000
          );
          if (reminderTime > now && isValidDate(reminderTime)) {
            const reminderContent = isFridayJummah
              ? (() => {
                const language = appState.preferences.appLanguage;
                const heading = getNotificationHeading(translateUi('adhan.reminder.title', language), language);
                const minutes = adhanPreferences.earlyReminderMinutes;
                return {
                  title: heading.title,
                  subtitle: heading.subtitle,
                  body: language === 'pashto'
                    ? `تر د جمعې لمانځه پورې ${minutes} دقیقې پاتې دي`
                    : language === 'english'
                      ? `${minutes} minutes until Jumu'ah`
                      : language === 'turkish'
                        ? `Cuma namazına ${minutes} dakika kaldı`
                        : language === 'arabic'
                          ? `تبقّى ${minutes} دقائق على صلاة الجمعة`
                          : `${minutes} دقیقه تا نماز جمعه`,
                };
              })()
              : getEarlyReminderContent(
                  prayerKey,
                  adhanPreferences.earlyReminderMinutes,
                  appState.preferences.appLanguage,
                );
            const reminderId = isFridayJummah
              ? `adhan-jummah-${dayKey}-reminder`
              : `adhan-${prayerKey}-${dayKey}-reminder`;
            expected.push({
              id: reminderId,
              type: 'reminder',
              prayerKey,
              dayKey,
              triggerDate: reminderTime,
              channelId: adhanChannelIds(appState.preferences.appLanguage).reminder,
              title: reminderContent.title,
              subtitle: reminderContent.subtitle,
              body: reminderContent.body,
              sound: false,
              data: {
                prayer: prayerKey,
                type: 'reminder',
                dayKey,
                expectedFireAtMs: reminderTime.getTime(),
              },
            });
          }
        }
      }

      // Yield between days so Hermes can paint while building the schedule.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    }

    return expected;
  }, [
    areTimesOrdered,
    applyPrayerTimeOffsets,
    buildDateFromLocalTimeInTimezone,
    getDateKey,
    isFridayInTimezone,
    isValidDate,
    state.prayerTimes,
    state.adhanPreferences,
    state.location,
    state.settings.calculationMethod,
    state.settings.asrMethod,
    state.settings.selectedCity,
  ]);

  const buildNextTriggerByPrayer = useCallback(
    (items: ExpectedPrayerNotification[]): Partial<Record<PrayerName, number>> => {
      const nextTriggerByPrayer: Partial<Record<PrayerName, number>> = {};
      for (const item of items) {
        if (item.type !== 'adhan') continue;
        const triggerMs = item.triggerDate.getTime();
        const existing = nextTriggerByPrayer[item.prayerKey];
        if (!existing || triggerMs < existing) {
          nextTriggerByPrayer[item.prayerKey] = triggerMs;
        }
      }
      return nextTriggerByPrayer;
    },
    []
  );

  const runPrayerScheduleNow = useCallback(async (reason: string, runId: number) => {
    const scheduleStartedAt = Date.now();
    if (__DEV__) {
      console.log(`[AdhanSchedule] start run=${runId} reason=${reason}`);
    }

    // Avoid stacking cold-start schedule reasons immediately after a successful sync.
    if (
      lastSuccessfulScheduleAtRef.current > 0 &&
      Date.now() - lastSuccessfulScheduleAtRef.current < 15_000 &&
      (reason === 'startup-migration' ||
        reason === 'exact-granted' ||
        reason === 'coalesced' ||
        reason.startsWith('android-'))
    ) {
      if (__DEV__) {
        console.log(`[AdhanSchedule] skip run=${runId} reason=${reason} (recent success)`);
      }
      markAdhanSettled();
      return;
    }

    const useNativeExactAdhan = Platform.OS === 'android' && canUseNativeAdhanScheduler();
    const schedulerBackend: PrayerScheduleAudit['schedulerBackend'] = useNativeExactAdhan
      ? 'native_exact_android'
      : 'expo';

    const buildZeroAudit = (
      errorMode: PrayerScheduleAudit['scheduleMode'],
      blockers: PrayerScheduleBlocker[],
      warnings: PrayerScheduleWarning[] = [],
      exactDebugState: ExactAlarmDebugState | null = null
    ): PrayerScheduleAudit => ({
      generatedAt: Date.now(),
      reason,
      scheduleMode: errorMode,
      schedulerBackend,
      blockers,
      warnings,
      expectedCount: 0,
      expectedAdhanCount: 0,
      scheduledCount: 0,
      scheduledAdhanCount: 0,
      scheduledAdhanNativeCount: 0,
      scheduledReminderExpoCount: 0,
      nativeExactScheduledCount: 0,
      nativeExactMismatchCount: 0,
      duplicateCount: 0,
      maxDriftSeconds: 0,
      nextTriggerByPrayer: {},
      exactDebugState,
    });

    const applyBlockingResult = async (
      blockers: PrayerScheduleBlocker[],
      messageOverride?: string | null,
      options?: {
        cancelExpoIds?: string[];
        cancelNative?: boolean;
        exactDebugState?: ExactAlarmDebugState | null;
        scheduleMode?: PrayerScheduleAudit['scheduleMode'];
        warnings?: PrayerScheduleWarning[];
      }
    ) => {
      const NotificationsModule = await loadNotificationsIfAvailable();
      if (options?.cancelExpoIds?.length && NotificationsModule) {
        await Promise.allSettled(
          options.cancelExpoIds.map((id) => NotificationsModule.cancelScheduledNotificationAsync(id))
        );
      }
      if (options?.cancelNative && useNativeExactAdhan) {
        const currentNative = await getNativeExactAdhanAlarms();
        if (currentNative.length > 0) {
          await cancelNativeExactAdhanAlarms(currentNative.map((alarm) => alarm.id));
        }
      }
      dispatch({
        type: 'SET_SCHEDULE_AUDIT',
        payload: buildZeroAudit(
          options?.scheduleMode || 'exact',
          blockers,
          options?.warnings || [],
          options?.exactDebugState ?? null
        ),
      });
      dispatch({
        type: 'SET_ERROR',
        payload:
          messageOverride === undefined
            ? blockers.length > 0
              ? PRAYER_BLOCKER_MESSAGES[blockers[0]]
              : null
            : messageOverride,
      });
      lastScheduleRef.current = {
        dateKey: getDateKey(new Date()),
        locationKey: getLocationKey(),
      };
      lastSuccessfulScheduleAtRef.current = Date.now();
      markAdhanSettled();
    };

    const NotificationsModule = await loadNotificationsIfAvailable();
    if (!NotificationsModule) {
      console.log('Skipping notification scheduling: Expo Go, web platform or Notifications unavailable');
      await applyBlockingResult(['notifications_module_unavailable']);
      return;
    }

    if (!prayerPrefsHydratedRef.current) {
      console.warn('[AdhanSchedule] prefs not hydrated yet; skipping to avoid native alarm wipe');
      return;
    }

    if (!state.prayerTimes) {
      console.log('Skipping notification scheduling: prayer times not available');
      await applyBlockingResult(['prayer_times_unavailable'], null);
      return;
    }

    const cancelAllPrayerFromExpo = async (notifications: any[]) => {
      await Promise.allSettled(
        notifications
          .map((notification) => String((notification as any)?.identifier || ''))
          .filter((id) => id.length > 0)
          .map((id) => NotificationsModule.cancelScheduledNotificationAsync(id))
      );
    };

    const cancelAllAdhanFromNative = async () => {
      if (!useNativeExactAdhan) return;
      const currentNative = await getNativeExactAdhanAlarms();
      if (currentNative.length === 0) return;
      await cancelNativeExactAdhanAlarms(currentNative.map((alarm) => alarm.id));
    };

    const syncNativeAdhanMasterState = async (masterEnabled: boolean, cityKey: string) => {
      if (!useNativeExactAdhan) {
        if (!masterEnabled) {
          await cancelAllAdhanFromNative();
        }
        return;
      }

      let scheduleJson = '';
      if (masterEnabled) {
        try {
          scheduleJson = await buildCanonicalNativeScheduleJson(
            cityKey,
            state.location,
            7,
          );
        } catch (error) {
          if (__DEV__) {
            console.warn('Failed to build canonical native schedule:', error);
          }
        }
      }

      const nativeConfig = buildNativeAdhanConfig(
        state.location,
        cityKey,
        {
          ...state.adhanPreferences,
          masterEnabled,
        },
        scheduleJson,
        appState.preferences.appLanguage,
      );
      await syncNativeAdhanConfig(nativeConfig);
    };

    const resolvedCityKey = await resolveCityKey(state.settings.selectedCity);
    if (!resolvedCityKey) {
      // Do not wipe native alarms for a transient/unresolved city — boot may already
      // have valid alarms. Skip destructive sync until city hydrate succeeds.
      console.warn(
        '[AdhanSchedule] city unresolved; preserving native alarms. selectedCity=',
        state.settings.selectedCity,
      );
      await applyBlockingResult(
        ['city_unresolved'],
        PRAYER_BLOCKER_MESSAGES.city_unresolved
      );
      return;
    }

    if (Platform.OS === 'android') {
      await configureAndroidNotificationChannels(NotificationsModule, false);
    }

    const exactStatus = await checkExactAlarmCapability();
    lastKnownExactStatusRef.current = exactStatus;
    dispatch({ type: 'SET_EXACT_ALARM_STATUS', payload: exactStatus });
    const scheduleMode: PrayerScheduleAudit['scheduleMode'] =
      Platform.OS === 'android' && exactStatus !== 'granted' ? 'fallback' : 'exact';
    const scheduleWarnings: PrayerScheduleWarning[] =
      Platform.OS === 'android'
        ? exactStatus === 'missing'
          ? ['exact_alarm_missing']
          : exactStatus === 'unknown'
            ? ['exact_alarm_unknown']
            : []
        : [];

    let effectiveNotificationStatus = await checkNotificationPermission();
    dispatch({ type: 'SET_NOTIFICATION_PERMISSION', payload: effectiveNotificationStatus });

    if (effectiveNotificationStatus === 'blocked') {
      const exactDebugState = await getExactAlarmDebugState(
        exactStatus,
        effectiveNotificationStatus,
        useNativeExactAdhan
      );
      await applyBlockingResult(
        ['notification_blocked'],
        PRAYER_BLOCKER_MESSAGES.notification_blocked,
        { exactDebugState, scheduleMode, warnings: scheduleWarnings }
      );
      return;
    }

    if (effectiveNotificationStatus !== 'granted') {
      // Avoid prompting mid-session on every schedule pass — that can AppState-flicker
      // and re-enter scheduling forever on low-end Android.
      if (effectiveNotificationStatus === 'denied') {
        const exactDebugState = await getExactAlarmDebugState(
          exactStatus,
          effectiveNotificationStatus,
          useNativeExactAdhan
        );
        await applyBlockingResult(
          ['notification_denied'],
          PRAYER_BLOCKER_MESSAGES.notification_denied,
          { exactDebugState, scheduleMode, warnings: scheduleWarnings }
        );
        return;
      }
      if (!(await isFirstOpenAdhanSetupDone())) {
        // The onboarding notifications step owns the first prompt; asking here pops the
        // system dialog over that screen before the user taps its button.
        markAdhanSettled();
        return;
      }
      const { status } = await NotificationsModule.requestPermissionsAsync();
      const newStatus =
        status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
      effectiveNotificationStatus = newStatus;
      dispatch({ type: 'SET_NOTIFICATION_PERMISSION', payload: newStatus });
      if (status !== 'granted') {
        const exactDebugState = await getExactAlarmDebugState(
          exactStatus,
          effectiveNotificationStatus,
          useNativeExactAdhan
        );
        await applyBlockingResult(
          ['notification_denied'],
          PRAYER_BLOCKER_MESSAGES.notification_denied,
          { exactDebugState, scheduleMode, warnings: scheduleWarnings }
        );
        return;
      }
    }

    const scheduledAll = await NotificationsModule.getAllScheduledNotificationsAsync();
    const prayerScheduled = scheduledAll.filter(isPrayerRelatedNotification);

    if (!state.adhanPreferences.masterEnabled) {
      // Only persist masterEnabled=false after prefs hydrate — never wipe from
      // pre-hydrate defaults or a half-loaded state.
      if (!prayerPrefsHydratedRef.current) {
        console.warn('[AdhanSchedule] master_disabled before prefs hydrate; skipping native wipe');
        await applyBlockingResult(['master_disabled'], null, {
          scheduleMode,
          warnings: scheduleWarnings,
        });
        return;
      }
      await cancelAllPrayerFromExpo(prayerScheduled);
      await syncNativeAdhanMasterState(false, resolvedCityKey);
      const exactDebugState = await getExactAlarmDebugState(
        exactStatus,
        effectiveNotificationStatus,
        useNativeExactAdhan
      );
      await applyBlockingResult(['master_disabled'], null, {
        exactDebugState,
        scheduleMode,
        warnings: scheduleWarnings,
      });
      return;
    }

    if (Platform.OS === 'android' && !useNativeExactAdhan) {
      await cancelAllPrayerFromExpo(prayerScheduled);
      const exactDebugState = await getExactAlarmDebugState(
        exactStatus,
        effectiveNotificationStatus,
        useNativeExactAdhan
      );
      await applyBlockingResult(
        ['native_module_unavailable'],
        PRAYER_BLOCKER_MESSAGES.native_module_unavailable,
        { exactDebugState, scheduleMode, warnings: scheduleWarnings }
      );
      return;
    }

    const exactDebugState = await getExactAlarmDebugState(
      exactStatus,
      effectiveNotificationStatus,
      useNativeExactAdhan
    );

    const now = new Date();
    const expected = await buildExpectedPrayerNotifications(now);
    const expectedAdhan = expected.filter((item) => item.type === 'adhan');
    const expectedReminder = expected.filter((item) => item.type === 'reminder');

    const reminderScheduled = useNativeExactAdhan
      ? prayerScheduled.filter((notification) => !isAdhanScheduledNotification(notification))
      : prayerScheduled;
    const expectedForExpo = useNativeExactAdhan ? expectedReminder : expected;
    const expectedById = new Map(expectedForExpo.map((item) => [item.id, item]));
    const existingById = new Map<string, any[]>();
    for (const notification of reminderScheduled) {
      const id = String((notification as any)?.identifier || '');
      if (!id) continue;
      const list = existingById.get(id) || [];
      list.push(notification);
      existingById.set(id, list);
    }

    const idsToCancel = new Set<string>();
    const toCreate: ExpectedPrayerNotification[] = [];
    let duplicateCount = 0;
    let maxDriftSeconds = 0;

    for (const [id, notifications] of existingById.entries()) {
      const expectedItem = expectedById.get(id);
      if (!expectedItem) {
        notifications.forEach((n) => idsToCancel.add(String((n as any)?.identifier || '')));
        continue;
      }

      let keeper = notifications[0];
      let keeperDrift = Number.MAX_SAFE_INTEGER;
      const expectedMs = expectedItem.triggerDate.getTime();

      for (const notification of notifications) {
        const triggerMs = extractTriggerMs((notification as any)?.trigger);
        const drift = triggerMs === null ? Number.MAX_SAFE_INTEGER : Math.abs(triggerMs - expectedMs);
        if (drift < keeperDrift) {
          keeper = notification;
          keeperDrift = drift;
        }
      }

      for (const notification of notifications) {
        if (notification !== keeper) {
          duplicateCount += 1;
          idsToCancel.add(String((notification as any)?.identifier || ''));
        }
      }

      if (keeperDrift === Number.MAX_SAFE_INTEGER || keeperDrift > 30_000) {
        idsToCancel.add(String((keeper as any)?.identifier || id));
        toCreate.push(expectedItem);
      } else {
        maxDriftSeconds = Math.max(maxDriftSeconds, Math.round(keeperDrift / 1000));
      }
    }

    for (const expectedItem of expectedForExpo) {
      if (!existingById.has(expectedItem.id)) {
        toCreate.push(expectedItem);
      }
    }

    if (useNativeExactAdhan) {
      const legacyAdhanIds = prayerScheduled
        .filter((notification) => isAdhanScheduledNotification(notification))
        .map((notification) => String((notification as any)?.identifier || ''))
        .filter((id) => id.length > 0);
      for (const legacyId of legacyAdhanIds) {
        idsToCancel.add(legacyId);
      }
    }

    await Promise.allSettled(
      Array.from(idsToCancel)
        .filter((id) => id.length > 0)
        .map((id) => NotificationsModule.cancelScheduledNotificationAsync(id))
    );

    for (let index = 0; index < toCreate.length; index++) {
      const item = toCreate[index];
      if (__DEV__) {
        console.log(
          `[AdhanSchedule] run=${runId} reason=${reason} identifier=${item.id} prayer=${item.prayerKey} channelId=${item.channelId} type=${item.type}`
        );
      }
      await NotificationsModule.scheduleNotificationAsync({
        identifier: item.id,
        content: {
          ...(item.title ? { title: item.title } : {}),
          ...(item.subtitle ? { subtitle: item.subtitle } : {}),
          body: item.body,
          sound: item.sound,
          ...(Platform.OS === 'android' && item.type === 'adhan' ? { vibrate: [] } : {}),
          data: item.data,
          ...(Platform.OS === 'ios' && item.interruptionLevel
            ? { interruptionLevel: item.interruptionLevel }
            : {}),
          ...(Platform.OS === 'android' && { channelId: item.channelId }),
          ...(Platform.OS === 'android' && item.type === 'adhan'
            ? { priority: NotificationsModule.AndroidNotificationPriority.HIGH }
            : {}),
        },
        trigger: {
          type: NotificationsModule.SchedulableTriggerInputTypes.DATE,
          date: item.triggerDate,
          ...(Platform.OS === 'android' && { channelId: item.channelId }),
        },
      });
      if ((index + 1) % 5 === 0) {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      }
    }

    let nativeExactMismatchCount = 0;
    let nativeExactScheduledCount = 0;
    let nativeExpectedCount = 0;
    if (useNativeExactAdhan) {
      let scheduleJson = '';
      try {
        scheduleJson = await buildCanonicalNativeScheduleJson(
          resolvedCityKey,
          state.location,
          7,
        );
      } catch (error) {
        if (__DEV__) {
          console.warn('Failed to build canonical native schedule:', error);
        }
      }
      const nativeConfig = buildNativeAdhanConfig(
        state.location,
        resolvedCityKey,
        state.adhanPreferences,
        scheduleJson,
        appState.preferences.appLanguage,
      );
      const nativeResult = await syncNativeAdhanConfig(nativeConfig);
      nativeExactScheduledCount = nativeResult.expectedCount;
      nativeExpectedCount = nativeResult.expectedCount;
      if (nativeResult.scheduledCount > 0) {
        nativeExactMismatchCount = 0;
      }
    }

    // Native Android: skip a second Expo notification listing (10s+ on low-end).
    // Adhan authenticity comes from the native engine; reminder count uses the
    // just-synced expected set after creates/cancels above.
    let afterPrayerExpo: any[] = [];
    if (!useNativeExactAdhan) {
      const afterAll = await NotificationsModule.getAllScheduledNotificationsAsync();
      afterPrayerExpo = afterAll.filter(isPrayerRelatedNotification);
    }
    const scheduledAdhanCount = useNativeExactAdhan
      ? nativeExactScheduledCount
      : afterPrayerExpo.filter((notification) => isAdhanScheduledNotification(notification)).length;
    const scheduledReminderExpoCount = useNativeExactAdhan
      ? expectedReminder.length
      : afterPrayerExpo.filter(
          (notification) => !isAdhanScheduledNotification(notification)
        ).length;
    const scheduledAdhanNativeCount = useNativeExactAdhan ? nativeExactScheduledCount : 0;
    const scheduledCount = useNativeExactAdhan
      ? scheduledReminderExpoCount + scheduledAdhanCount
      : afterPrayerExpo.length;
    const expectedAdhanCount = useNativeExactAdhan ? nativeExpectedCount : expectedAdhan.length;

    let nextTriggerByPrayer = buildNextTriggerByPrayer(expected);
    if (useNativeExactAdhan) {
      const nativeAlarms = await getNativeExactAdhanAlarms();
      const nativeNextTrigger: Partial<Record<PrayerName, number>> = {};
      for (const alarm of nativeAlarms) {
        const prayerKey = alarm.prayer as PrayerName | undefined;
        if (!prayerKey) continue;
        const existing = nativeNextTrigger[prayerKey];
        if (!existing || alarm.triggerAtMs < existing) {
          nativeNextTrigger[prayerKey] = alarm.triggerAtMs;
        }
      }
      nextTriggerByPrayer = nativeNextTrigger;
    }

    dispatch({
      type: 'SET_SCHEDULE_AUDIT',
      payload: {
        generatedAt: Date.now(),
        reason,
        scheduleMode,
        schedulerBackend,
        blockers: [],
        warnings: scheduleWarnings,
        expectedCount: expectedAdhanCount + expectedReminder.length,
        expectedAdhanCount,
        scheduledCount,
        scheduledAdhanCount,
        scheduledAdhanNativeCount,
        scheduledReminderExpoCount,
        nativeExactScheduledCount,
        nativeExactMismatchCount,
        duplicateCount,
        maxDriftSeconds,
        nextTriggerByPrayer: buildNextTriggerByPrayer(expected),
        exactDebugState,
      },
    });

    lastScheduleRef.current = {
      dateKey: getDateKey(new Date()),
      locationKey: getLocationKey(),
    };

    if (Platform.OS === 'ios' && !useNativeExactAdhan) {
      await enforceIosNotificationBudget(NotificationsModule);
      const timezoneSnapshot = getDeviceTimezoneSnapshot();
      await saveIOSScheduleSyncMetadata({
        syncedAtMs: Date.now(),
        timezoneId: timezoneSnapshot.timezoneId,
        timezoneOffsetMinutes: timezoneSnapshot.timezoneOffsetMinutes,
        dateKey: getDateKey(new Date()),
        locationKey: getLocationKey(),
        pendingAdhanCount: scheduledAdhanCount,
      });
    }

    void syncNotificationCoverageFromStorage();

    dispatch({ type: 'SET_ERROR', payload: null });
    lastSuccessfulScheduleAtRef.current = Date.now();
    markAdhanSettled();
    if (__DEV__) {
      console.log(
        `[AdhanSchedule] done run=${runId} reason=${reason} ms=${Date.now() - scheduleStartedAt} native=${nativeExactScheduledCount} scheduledAdhan=${scheduledAdhanCount} expectedAdhan=${expectedAdhanCount} reminders=${scheduledReminderExpoCount}`,
      );
    }
  }, [
    buildNextTriggerByPrayer,
    buildExpectedPrayerNotifications,
    checkExactAlarmCapability,
    checkNotificationPermission,
    extractTriggerMs,
    getExactAlarmDebugState,
    getDateKey,
    getLocationKey,
    isAdhanScheduledNotification,
    isPrayerRelatedNotification,
    markAdhanSettled,
    state.adhanPreferences.masterEnabled,
    state.prayerTimes,
    state.settings.selectedCity,
  ]);

  const executePrayerSchedule = useCallback(async (reason = 'manual') => {
    if (scheduleInFlightRef.current) {
      schedulePendingRef.current = true;
      schedulePendingReasonRef.current = reason;
      return;
    }

    scheduleInFlightRef.current = true;
    dispatch({ type: 'SET_IS_SCHEDULING', payload: true });
    let nextReason = reason;
    let iterations = 0;

    try {
      do {
        schedulePendingRef.current = false;
        schedulePendingReasonRef.current = null;
        const runId = ++scheduleRunIdRef.current;
        await runPrayerScheduleNow(nextReason, runId);
        nextReason = schedulePendingReasonRef.current || 'coalesced';
        iterations += 1;
        const maxIterations = 3;
        if (iterations >= maxIterations && schedulePendingRef.current) {
          schedulePendingRef.current = false;
          break;
        }
      } while (schedulePendingRef.current);
    } catch (error) {
      console.error('❌ Adhan notification scheduling error:', error);
      dispatch({
        type: 'SET_ERROR',
        payload: `خطا در زمان‌بندی اعلان‌ها: ${error instanceof Error ? error.message : 'خطای ناشناخته'}`,
      });
    } finally {
      scheduleInFlightRef.current = false;
      dispatch({ type: 'SET_IS_SCHEDULING', payload: false });
    }
  }, [runPrayerScheduleNow]);

  const requestPrayerSchedule = useCallback(async (reason = 'manual') => {
    const now = Date.now();
    const elapsed = now - lastPrayerScheduleAtRef.current;

    if (scheduleDebounceTimerRef.current) {
      clearTimeout(scheduleDebounceTimerRef.current);
      scheduleDebounceTimerRef.current = null;
    }

    if (scheduleInFlightRef.current) {
      schedulePendingRef.current = true;
      schedulePendingReasonRef.current = reason;
      return;
    }

    if (elapsed < PRAYER_SCHEDULE_MIN_INTERVAL_MS) {
      await new Promise<void>((resolve) => {
        scheduleDebounceTimerRef.current = setTimeout(() => {
          scheduleDebounceTimerRef.current = null;
          lastPrayerScheduleAtRef.current = Date.now();
          executePrayerSchedule(reason).finally(resolve);
        }, PRAYER_SCHEDULE_MIN_INTERVAL_MS - elapsed);
      });
      return;
    }

    lastPrayerScheduleAtRef.current = now;
    await executePrayerSchedule(reason);
  }, [executePrayerSchedule]);

  const scheduleAdhanNotifications = useCallback(async () => {
    await requestPrayerSchedule('manual');
  }, [requestPrayerSchedule]);

  const scheduleJummahNotifications = useCallback(async () => {
    const NotificationsModule = await loadNotificationsIfAvailable();
    if (!NotificationsModule) return;

    try {
      await cancelScheduledNotificationsByPredicate(
        NotificationsModule,
        (notification, identifier) => {
          const dataType = (notification as any)?.content?.data?.type;
          return identifier.startsWith('jummah-friday-') || dataType === 'jummah';
        }
      );
    } catch (error) {
      console.warn('Failed to schedule Jummah notifications:', error);
    }
  }, [
    cancelScheduledNotificationsByPredicate,
  ]);

  useEffect(() => {
    registerPrayerScheduleCallback((reason) => requestPrayerSchedule(reason));
    void registerAdhanBackgroundRefresh();
    // Drain pending background reasons only after cold-start migration can own the
    // first real schedule — avoids a no-op exact-granted run before prefs hydrate.
    void (async () => {
      for (let i = 0; i < 80 && !startupScheduleBootstrappedRef.current; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      await runPendingBackgroundPrayerSchedule(async (reason) => {
        if (
          lastSuccessfulScheduleAtRef.current > 0 &&
          Date.now() - lastSuccessfulScheduleAtRef.current < 15_000
        ) {
          if (__DEV__) {
            console.log(`[AdhanSchedule] skip pending reason=${reason} (recent success)`);
          }
          return;
        }
        await requestPrayerSchedule(reason);
      });
    })();

    return () => {
      unregisterPrayerScheduleCallback();
    };
  }, [requestPrayerSchedule]);

  requestPrayerScheduleRef.current = requestPrayerSchedule;
  scheduleAdhanNotificationsRef.current = scheduleAdhanNotifications;
  scheduleJummahNotificationsRef.current = scheduleJummahNotifications;

  const refreshAdhanSettingsSchedule = useCallback(async () => {
    if (Platform.OS !== 'android') {
      await requestPrayerSchedule('adhan-settings-focus');
      return;
    }

    const health = await getNativeAdhanHealth();
    const enabledPrayerCount = state.adhanPreferences.masterEnabled
      ? (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerName[]).filter(
          (prayer) => state.adhanPreferences[prayer].enabled,
        ).length
      : 0;

    if (shouldRescheduleFromSettingsHealth(health, enabledPrayerCount)) {
      await requestPrayerSchedule('adhan-settings-focus-recovery');
      return;
    }

    if (health.masterEnabled && health.configPresent) {
      await runNativeAdhanMaintenance();
    }
  }, [requestPrayerSchedule, state.adhanPreferences]);

  const openNotificationSettings = useCallback(async () => {
    const language = appState.preferences.appLanguage;
    const NotificationsModule = await loadNotificationsIfAvailable();
    if (!NotificationsModule) {
      Alert.alert(
        translateUi('common.error', language),
        translateUi('prayer.notifications.moduleUnavailable', language),
      );
      return;
    }

    try {
      if (Platform.OS === 'ios') {
        await openSystemNotificationSettings();
        return;
      }

      const exactModule = getExactAlarmModule();
      if (
        (state.exactAlarmStatus === 'missing' || state.exactAlarmStatus === 'unknown') &&
        exactModule?.openExactAlarmSettings
      ) {
        const opened = await exactModule.openExactAlarmSettings();
        if (opened) {
          return;
        }
      }
      // Try to open notification settings directly (Android 13+)
      try {
        const maybeOpenSettings = (NotificationsModule as any).openSettingsAsync;
        if (typeof maybeOpenSettings === 'function') {
          await maybeOpenSettings();
        } else {
          await Linking.openSettings();
        }
      } catch {
        // Fallback to general settings
        await Linking.openSettings();
      }
    } catch (error) {
      console.error('Failed to open settings:', error);
      // Fallback to general settings
      try {
        await Linking.openSettings();
      } catch {
        Alert.alert(
          translateUi('common.error', language),
          translateUi('prayer.notifications.settingsOpenFailed', language),
        );
      }
    }
  }, [getExactAlarmModule, state.exactAlarmStatus, appState.preferences.appLanguage]);

  const scheduleAdhanSystemTest = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'android' && canUseNativeAdhanScheduler()) {
      try {
        const expectedAt = Date.now() + 25 * 1000;
        dispatch({
          type: 'SET_ADHAN_TEST_STATUS',
          payload: {
            scheduledAt: Date.now(),
            expectedAt,
            receivedAt: null,
            playbackAttemptedAt: null,
            playbackOk: null,
            error: null,
          },
        });
        await scheduleNativeSystemTestAlarm(25000);
        return true;
      } catch (error) {
        dispatch({
          type: 'SET_ADHAN_TEST_STATUS',
          payload: {
            error: error instanceof Error ? error.message : 'schedule-error',
            playbackOk: false,
          },
        });
        if (__DEV__) {
          console.log('[PrayerNotifications] Failed to schedule native Adhan test:', error);
        }
        return false;
      }
    }

    const NotificationsModule = await loadNotificationsIfAvailable();
    if (!NotificationsModule) {
      return false;
    }

    try {
      if (Platform.OS === 'android') {
        await configureAndroidNotificationChannels(NotificationsModule, false);
      }

      const permissionStatus = await checkNotificationPermission();
      if (permissionStatus !== 'granted') {
        const { status } = await NotificationsModule.requestPermissionsAsync();
        if (status !== 'granted') {
          return false;
        }
      }

      const expectedAt = Date.now() + 25 * 1000;
      dispatch({
        type: 'SET_ADHAN_TEST_STATUS',
        payload: {
          scheduledAt: Date.now(),
          expectedAt,
          receivedAt: null,
          playbackAttemptedAt: null,
          playbackOk: null,
          error: null,
        },
      });

      await NotificationsModule.scheduleNotificationAsync({
        identifier: `adhan-system-test-${Date.now()}`,
        content: {
          ...(() => {
            const heading = getNotificationHeading(
              translateUi('adhanSettings.systemTest', appState.preferences.appLanguage),
              appState.preferences.appLanguage,
            );
            return {
              ...(heading.title ? { title: heading.title } : {}),
              ...(heading.subtitle ? { subtitle: heading.subtitle } : {}),
            };
          })(),
          body: 'اگر این اعلان با صدا رسید، تنظیمات سیستم درست است.',
          sound: getAdhanSoundFilename(Platform.OS),
          data: {
            type: 'adhan_test',
            prayer: 'fajr',
            playSound: true,
            voice: 'barakatullah',
          },
          ...(Platform.OS === 'ios' ? { interruptionLevel: 'timeSensitive' as const } : {}),
          ...(Platform.OS === 'android' && { channelId: CHANNEL_IDS.ADHAN_REGULAR }),
          ...(Platform.OS === 'android'
            ? { priority: NotificationsModule.AndroidNotificationPriority.HIGH, vibrate: [] }
            : {}),
        },
        trigger: {
          type: NotificationsModule.SchedulableTriggerInputTypes.DATE,
          date: new Date(expectedAt),
          ...(Platform.OS === 'android' && { channelId: CHANNEL_IDS.ADHAN_REGULAR }),
        },
      });

      return true;
    } catch (error) {
      dispatch({
        type: 'SET_ADHAN_TEST_STATUS',
        payload: {
          error: error instanceof Error ? error.message : 'schedule-error',
          playbackOk: false,
        },
      });
      if (__DEV__) {
        console.log('[PrayerNotifications] Failed to schedule system Adhan test:', error);
      }
      return false;
    }
  }, [checkNotificationPermission]);

  const prayerContextValue = useMemo(
    () => ({
      state,
      refreshPrayerTimes,
      setCity,
      setCustomLocation,
      updateSettings,
      updateAdhanPreferences,
      requestLocationPermission,
      detectLocation,
      scheduleAdhanNotifications,
      requestPrayerSchedule,
      refreshAdhanSettingsSchedule,
      scheduleAdhanSystemTest,
      openNotificationSettings,
    }),
    [
      state,
      refreshPrayerTimes,
      setCity,
      setCustomLocation,
      updateSettings,
      updateAdhanPreferences,
      requestLocationPermission,
      detectLocation,
      scheduleAdhanNotifications,
      requestPrayerSchedule,
      refreshAdhanSettingsSchedule,
      scheduleAdhanSystemTest,
      openNotificationSettings,
    ],
  );

  return (
    <PrayerContext.Provider value={prayerContextValue}>
      {children}
    </PrayerContext.Provider>
  );
}

// Hook
export function usePrayer() {
  const context = useContext(PrayerContext);
  if (!context) {
    throw new Error('usePrayer must be used within a PrayerProvider');
  }
  return context;
}
