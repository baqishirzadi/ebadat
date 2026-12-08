import { addDaysToDateKey, getDateKeyInTimezone, nextLocalMidnightMs } from '@/utils/prayerTimezone';
import { formatGregorianDateCompact, formatShamsiSlash, WEEKDAYS_DARI, WEEKDAYS_ENGLISH, WEEKDAYS_PASHTO } from '@/utils/calendarDisplay';
import { getCalendarTruth } from '@/utils/calendarTruth';
import { clampHijriOffsetDays, getUserHijriOffsetDays } from '@/utils/hijriOffset';
import { formatPrayerTime12h } from '@/utils/formatPrayerTime';
import { formatHijriDate } from '@/utils/islamicCalendar';
import { gregorianToDisplayDiyanetHijri } from '@/utils/diyanetHijri';
import { toArabicNumerals } from '@/utils/numbers';
import { PRAYER_LABELS_DARI, PRAYER_LABELS_PASHTO, prayerLabel, type PrayerTimes } from '@/utils/prayerTimes';
import { PRAYER_POLICY_VERSION } from '@/utils/prayerCalculationPolicy';
import { MAGHRIB_OFFSET_MINUTES } from '@/utils/adhanSchedulePolicy';
import type { DailyHadithLanguage } from '@/utils/ahadith/daily';
import type { DariFontFamily, PashtoFontFamily, ThemeMode } from '@/constants/theme';

export const WIDGET_SNAPSHOT_KEY = 'ebadat_widget_snapshot_v1';

export type WidgetPrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface WidgetPrayerEntry {
  key: WidgetPrayerKey;
  labelDari: string;
  labelPashto?: string;
  labelEnglish?: string;
  time12h: string;
  atMs: number;
}

export interface WidgetDaySnapshot {
  dateKey: string;
  weekdayDari: string;
  weekdayPashto?: string;
  weekdayEnglish?: string;
  shamsiDisplay: string;
  shamsiDisplayPashto?: string;
  shamsiDisplayEnglish?: string;
  hijriDisplay: string;
  hijriDisplayPashto?: string;
  hijriDisplayEnglish?: string;
  /** Diyanet lunar date. Present only for the Turkish UI. */
  hijriDisplayTurkish?: string;
  gregorianDisplay: string;
  sunriseDisplay: string;
  sunriseDisplayPashto?: string;
  sunriseDisplayEnglish?: string;
  prayers: WidgetPrayerEntry[];
}

export interface WidgetSnapshot {
  /** Snapshot schema 7 migrates existing Pashto font choices to Vazirmatn. */
  version: 7;
  appLanguage?: DailyHadithLanguage;
  /** Active appearance. Missing snapshots stay on the original green widget. */
  themeMode?: ThemeMode;
  dariFont?: DariFontFamily;
  pashtoFont?: PashtoFontFamily;
  updatedAt: string;
  cityName: string;
  timezone: string;
  policyVersion: number;
  latitude: number;
  longitude: number;
  altitude: number;
  calculationMethod: string;
  asrMethod: 'Standard' | 'Hanafi';
  maghribOffsetMinutes: number;
  /** User moon-sighting correction, −2…+2. Widgets must read this field. */
  hijriOffsetDays: number;
  fixedDhuhrLocalTime: string | null;
  sourceLabel?: string;
  days: WidgetDaySnapshot[];
  /** Derived display fields for the active day (kept for renderers). */
  weekdayDari: string;
  weekdayPashto?: string;
  weekdayEnglish?: string;
  shamsiDisplay: string;
  shamsiDisplayPashto?: string;
  shamsiDisplayEnglish?: string;
  hijriDisplay: string;
  hijriDisplayPashto?: string;
  hijriDisplayEnglish?: string;
  hijriDisplayTurkish?: string;
  gregorianDisplay: string;
  sunriseDisplay: string;
  sunriseDisplayPashto?: string;
  sunriseDisplayEnglish?: string;
  currentPrayer: WidgetPrayerKey | null;
  prayers: WidgetPrayerEntry[];
  /** Next upcoming prayer for the thin countdown strip (may be tomorrow's Fajr). */
  nextPrayerKey?: WidgetPrayerKey | null;
  nextPrayerAtMs?: number | null;
  /** Previous boundary for progress: last prayer at or before now (may be yesterday's Isha). */
  prevPrayerAtMs?: number | null;
  nextRefreshAtMs: number;
}

const PRAYER_ORDER: WidgetPrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

// Kept local: importing values from constants/theme pulls react-native into widget and Node contexts.
const DEFAULT_PASHTO_FONT: PashtoFontFamily = 'vazirmatn';

function normalizePashtoFont(_value: unknown): PashtoFontFamily {
  return DEFAULT_PASHTO_FONT;
}

const WIDGET_THEME_MODES: readonly ThemeMode[] = ['light', 'night', 'sapphire', 'burgundy'];

export function normalizeWidgetTheme(value: unknown): ThemeMode {
  if (value === 'turquoise') return 'sapphire';
  if (value === 'olive') return 'burgundy';
  if (typeof value === 'string' && (WIDGET_THEME_MODES as readonly string[]).includes(value)) {
    return value as ThemeMode;
  }
  return 'light';
}

function turkishHijriDisplay(date: Date, hijriOffsetDays: number): string {
  return formatHijriDate(gregorianToDisplayDiyanetHijri(date, hijriOffsetDays), 'turkish');
}

function formatGregorianDisplay(gregorianDate: Date): string {
  return formatGregorianDateCompact(gregorianDate);
}

function refreshDayCalendarDisplays(day: WidgetDaySnapshot, hijriOffsetDays: number): WidgetDaySnapshot {
  const date = new Date(`${day.dateKey}T12:00:00+04:30`);
  if (!Number.isFinite(date.getTime())) return day;

  const truth = getCalendarTruth(date, hijriOffsetDays);
  return {
    ...day,
    weekdayDari: WEEKDAYS_DARI[truth.weekday],
    weekdayPashto: WEEKDAYS_PASHTO[truth.weekday],
    weekdayEnglish: WEEKDAYS_ENGLISH[truth.weekday],
    shamsiDisplay: formatShamsiSlash(truth.shamsi),
    shamsiDisplayPashto: formatShamsiSlash(truth.shamsi, 'pashto'),
    shamsiDisplayEnglish: formatShamsiSlash(truth.shamsi, 'english'),
    hijriDisplay: `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNameDari} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayPashto: `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNamePashto} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayEnglish: formatHijriDate(truth.hijri, 'english'),
    gregorianDisplay: formatGregorianDisplay(truth.gregorianDate),
  };
}

function formatSunriseDisplay(prayerTimes: PrayerTimes, timezone: string, language: DailyHadithLanguage): string {
  const time = formatPrayerTime12h(prayerTimes.sunrise, timezone);
  if (language === 'english') return `Sunrise ${time}`;
  if (language === 'turkish') return `Güneş ${time}`;
  if (language === 'pashto') return `لمر ختل ${time}`;
  if (language === 'arabic') return `شروق الشمس ${time}`;
  return `طلوع آفتاب ${time}`;
}

type LegacyHadithFields = { hadithText?: unknown; hadithSource?: unknown };

function stripLegacyHadith<T extends object>(value: T): Omit<T, 'hadithText' | 'hadithSource'> {
  const { hadithText: _hadithText, hadithSource: _hadithSource, ...clean } = value as T & LegacyHadithFields;
  return clean as Omit<T, 'hadithText' | 'hadithSource'>;
}

function buildDaySnapshot(
  prayerTimes: PrayerTimes,
  dateKey: string,
  timezone: string,
  noonAnchor: Date,
  language: DailyHadithLanguage = 'dari',
  maghribOffsetMinutes = 0,
  hijriOffsetDays: number = getUserHijriOffsetDays(),
): WidgetDaySnapshot {
  const truth = getCalendarTruth(noonAnchor, hijriOffsetDays);
  return {
    dateKey,
    weekdayDari: WEEKDAYS_DARI[truth.weekday],
    weekdayPashto: WEEKDAYS_PASHTO[truth.weekday],
    weekdayEnglish: WEEKDAYS_ENGLISH[truth.weekday],
    shamsiDisplay: formatShamsiSlash(truth.shamsi),
    shamsiDisplayPashto: formatShamsiSlash(truth.shamsi, 'pashto'),
    shamsiDisplayEnglish: formatShamsiSlash(truth.shamsi, 'english'),
    hijriDisplay: `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNameDari} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayPashto: `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNamePashto} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayEnglish: formatHijriDate(truth.hijri, 'english'),
    hijriDisplayTurkish: language === 'turkish' ? turkishHijriDisplay(noonAnchor, hijriOffsetDays) : undefined,
    gregorianDisplay: formatGregorianDisplay(truth.gregorianDate),
    sunriseDisplay: formatSunriseDisplay(prayerTimes, timezone, language),
    sunriseDisplayPashto: formatSunriseDisplay(prayerTimes, timezone, 'pashto'),
    sunriseDisplayEnglish: formatSunriseDisplay(prayerTimes, timezone, 'english'),
    prayers: PRAYER_ORDER.map((key) => ({
      key,
      // The canonical time already includes the country policy. Keep the
      // prayer label itself free of offset metadata.
      labelDari: PRAYER_LABELS_DARI[key],
      labelPashto: PRAYER_LABELS_PASHTO[key],
      labelEnglish: prayerLabel(key, 'english'),
      time12h: formatPrayerTime12h(prayerTimes[key], timezone),
      atMs: prayerTimes[key].getTime(),
    })),
  };
}

function selectDay(
  days: WidgetDaySnapshot[],
  now: Date,
  timezone: string,
): WidgetDaySnapshot | null {
  if (!days.length) return null;
  const todayKey = getDateKeyInTimezone(now, timezone);
  return days.find((day) => day.dateKey === todayKey) || days[0];
}

function getCurrentPrayerFromEntries(
  prayers: WidgetPrayerEntry[],
  now: Date = new Date(),
  previousPrayers: WidgetPrayerEntry[] = [],
): WidgetPrayerKey | null {
  const nowMs = now.getTime();
  let current: WidgetPrayerKey | null = null;
  for (const key of PRAYER_ORDER) {
    const entry = prayers.find((prayer) => prayer.key === key);
    if (entry && entry.atMs <= nowMs) {
      current = key;
    }
  }
  if (current) return current;

  // Before today's Fajr, the prayer period that is still active is the
  // previous local day's Isha. This keeps Android in sync with the native
  // widget and avoids a blank highlight after midnight.
  const previousIsha = previousPrayers.find(
    (prayer) => prayer.key === 'isha' && prayer.atMs <= nowMs,
  );
  return previousIsha ? 'isha' : null;
}

function findPreviousDay(days: WidgetDaySnapshot[], active: WidgetDaySnapshot): WidgetDaySnapshot | null {
  return days
    .filter((day) => day.dateKey < active.dateKey)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0] || null;
}

function findNextDay(days: WidgetDaySnapshot[], active: WidgetDaySnapshot): WidgetDaySnapshot | null {
  return days
    .filter((day) => day.dateKey > active.dateKey)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))[0] || null;
}

/**
 * Next upcoming prayer + previous boundary for the widget countdown strip.
 * After Isha, next is tomorrow's Fajr when a later day is stored; otherwise
 * Fajr is projected +24h so progress still advances overnight.
 */
export function resolveNextPrayerStrip(
  days: WidgetDaySnapshot[],
  active: WidgetDaySnapshot,
  now: Date = new Date(),
): {
  nextPrayerKey: WidgetPrayerKey | null;
  nextPrayerAtMs: number | null;
  prevPrayerAtMs: number | null;
} {
  const nowMs = now.getTime();
  const previous = findPreviousDay(days, active);
  const nextDay = findNextDay(days, active);

  let nextEntry: WidgetPrayerEntry | null = null;
  for (const key of PRAYER_ORDER) {
    const entry = active.prayers.find((prayer) => prayer.key === key);
    if (entry && entry.atMs > nowMs) {
      nextEntry = entry;
      break;
    }
  }
  if (!nextEntry) {
    const tomorrowFajr = nextDay?.prayers.find((prayer) => prayer.key === 'fajr');
    if (tomorrowFajr && tomorrowFajr.atMs > nowMs) {
      nextEntry = tomorrowFajr;
    } else {
      const todayFajr = active.prayers.find((prayer) => prayer.key === 'fajr');
      if (todayFajr) {
        nextEntry = {
          ...todayFajr,
          atMs: todayFajr.atMs + 24 * 60 * 60 * 1000,
        };
      }
    }
  }

  let prevAtMs: number | null = null;
  for (const key of PRAYER_ORDER) {
    const entry = active.prayers.find((prayer) => prayer.key === key);
    if (entry && entry.atMs <= nowMs) {
      prevAtMs = entry.atMs;
    }
  }
  if (prevAtMs == null) {
    const previousIsha = previous?.prayers.find((prayer) => prayer.key === 'isha');
    if (previousIsha && previousIsha.atMs <= nowMs) {
      prevAtMs = previousIsha.atMs;
    } else {
      const todayIsha = active.prayers.find((prayer) => prayer.key === 'isha');
      if (todayIsha) {
        prevAtMs = todayIsha.atMs - 24 * 60 * 60 * 1000;
      }
    }
  }

  return {
    nextPrayerKey: nextEntry?.key ?? null,
    nextPrayerAtMs: nextEntry?.atMs ?? null,
    prevPrayerAtMs: prevAtMs,
  };
}

function computeNextRefreshAtMs(
  days: WidgetDaySnapshot[],
  timezone: string,
  now: Date = new Date(),
): number {
  const nowMs = now.getTime();
  let nextPrayerMs = Number.POSITIVE_INFINITY;
  for (const day of days) {
    for (const entry of day.prayers) {
      if (entry.atMs > nowMs && entry.atMs < nextPrayerMs) {
        nextPrayerMs = entry.atMs;
      }
    }
  }
  const midnightMs = nextLocalMidnightMs(now, timezone);
  return Math.min(nextPrayerMs, midnightMs);
}

function migrateLegacyMaghribEntries(
  prayers: WidgetPrayerEntry[],
  missingOffsetMinutes: number,
  timezone: string,
): WidgetPrayerEntry[] {
  if (missingOffsetMinutes <= 0) return prayers;
  return prayers.map((entry) => {
    if (entry.key !== 'maghrib') return entry;
    const atMs = entry.atMs + missingOffsetMinutes * 60_000;
    return { ...entry, atMs, time12h: formatPrayerTime12h(new Date(atMs), timezone) };
  });
}

export function buildWidgetSnapshot(
  prayerTimes: PrayerTimes,
  cityName: string,
  now: Date = new Date(),
  options?: {
    timezone?: string;
    sourceLabel?: string;
    location?: { latitude: number; longitude: number; altitude?: number };
    calculationMethod?: string;
    asrMethod?: 'Standard' | 'Hanafi';
    maghribOffsetMinutes?: number;
    fixedDhuhrLocalTime?: string | null;
    appLanguage?: DailyHadithLanguage;
    themeMode?: ThemeMode;
    dariFont?: DariFontFamily;
    pashtoFont?: PashtoFontFamily;
    multiDay?: Array<{ dateKey: string; times: PrayerTimes; noonAnchor: Date }>;
  },
): WidgetSnapshot {
  const timezone = options?.timezone || 'Asia/Kabul';
  const appLanguage = options?.appLanguage || 'dari';
  const maghribOffsetMinutes =
    options?.maghribOffsetMinutes ?? MAGHRIB_OFFSET_MINUTES;
  const hijriOffsetDays = getUserHijriOffsetDays();
  const todayKey = getDateKeyInTimezone(now, timezone);

  const days: WidgetDaySnapshot[] =
    options?.multiDay && options.multiDay.length > 0
      ? options.multiDay.map((day) =>
          buildDaySnapshot(
            day.times,
            day.dateKey,
            timezone,
            day.noonAnchor,
            appLanguage,
            maghribOffsetMinutes,
            hijriOffsetDays,
          ),
        )
      : [buildDaySnapshot(
          prayerTimes,
          todayKey,
          timezone,
          now,
          appLanguage,
          maghribOffsetMinutes,
          hijriOffsetDays,
        )];

  const active = selectDay(days, now, timezone) || days[0];
  const previous = findPreviousDay(days, active);
  const currentPrayer = getCurrentPrayerFromEntries(active.prayers, now, previous?.prayers);
  const nextStrip = resolveNextPrayerStrip(days, active, now);

  return {
    version: 7,
    appLanguage,
    themeMode: normalizeWidgetTheme(options?.themeMode),
    dariFont: options?.dariFont ?? 'vazirmatn',
    pashtoFont: normalizePashtoFont(options?.pashtoFont),
    updatedAt: now.toISOString(),
    cityName,
    timezone,
    policyVersion: PRAYER_POLICY_VERSION,
    latitude: options?.location?.latitude ?? 34.5553,
    longitude: options?.location?.longitude ?? 69.2075,
    altitude: options?.location?.altitude ?? 1791,
    calculationMethod: options?.calculationMethod || 'Karachi',
    asrMethod: options?.asrMethod || 'Hanafi',
    maghribOffsetMinutes,
    hijriOffsetDays,
    fixedDhuhrLocalTime: options?.fixedDhuhrLocalTime ?? null,
    sourceLabel: options?.sourceLabel,
    days,
    weekdayDari: active.weekdayDari,
    weekdayPashto: active.weekdayPashto,
    weekdayEnglish: active.weekdayEnglish,
    shamsiDisplay: active.shamsiDisplay,
    shamsiDisplayPashto: active.shamsiDisplayPashto,
    shamsiDisplayEnglish: active.shamsiDisplayEnglish,
    hijriDisplay: active.hijriDisplay,
    hijriDisplayPashto: active.hijriDisplayPashto,
    hijriDisplayEnglish: active.hijriDisplayEnglish,
    hijriDisplayTurkish: active.hijriDisplayTurkish,
    gregorianDisplay: active.gregorianDisplay,
    sunriseDisplay: active.sunriseDisplay,
    sunriseDisplayPashto: active.sunriseDisplayPashto,
    sunriseDisplayEnglish: active.sunriseDisplayEnglish,
    currentPrayer,
    prayers: active.prayers,
    nextPrayerKey: nextStrip.nextPrayerKey,
    nextPrayerAtMs: nextStrip.nextPrayerAtMs,
    prevPrayerAtMs: nextStrip.prevPrayerAtMs,
    nextRefreshAtMs: computeNextRefreshAtMs(days, timezone, now),
  };
}

export function refreshWidgetSnapshot(snapshot: WidgetSnapshot, now: Date = new Date()): WidgetSnapshot {
  const cleanSnapshot = stripLegacyHadith(snapshot);
  const timezone = cleanSnapshot.timezone || 'Asia/Kabul';
  const appLanguage = cleanSnapshot.appLanguage || 'dari';
  const hijriOffsetDays = clampHijriOffsetDays(cleanSnapshot.hijriOffsetDays ?? 0);
  const todayKey = getDateKeyInTimezone(now, timezone);
  const storedDays = Array.isArray(cleanSnapshot.days) && cleanSnapshot.days.length > 0
    ? cleanSnapshot.days.map((day) => stripLegacyHadith(day))
    : [
        {
          dateKey: getDateKeyInTimezone(now, timezone),
          weekdayDari: cleanSnapshot.weekdayDari,
          weekdayPashto: cleanSnapshot.weekdayPashto,
          shamsiDisplay: cleanSnapshot.shamsiDisplay,
          shamsiDisplayPashto: cleanSnapshot.shamsiDisplayPashto,
          hijriDisplay: cleanSnapshot.hijriDisplay,
          hijriDisplayPashto: cleanSnapshot.hijriDisplayPashto,
          gregorianDisplay: cleanSnapshot.gregorianDisplay,
          sunriseDisplay: cleanSnapshot.sunriseDisplay || '',
          sunriseDisplayPashto: cleanSnapshot.sunriseDisplayPashto || '',
          prayers: cleanSnapshot.prayers,
        },
      ];
  const days = storedDays.map((day) => refreshDayCalendarDisplays(day, hijriOffsetDays));

  const activeDay = days.find((day) => day.dateKey === todayKey);
  const active = activeDay || days[0];
  const previous = findPreviousDay(days, active);
  const truth = getCalendarTruth(now, hijriOffsetDays);
  const nextStrip = resolveNextPrayerStrip(days, active, now);

  return {
    ...cleanSnapshot,
    hijriOffsetDays,
    version: 7,
    pashtoFont: cleanSnapshot.version < 7
      ? DEFAULT_PASHTO_FONT
      : normalizePashtoFont(cleanSnapshot.pashtoFont),
    themeMode: normalizeWidgetTheme(cleanSnapshot.themeMode),
    appLanguage,
    updatedAt: now.toISOString(),
    days,
    weekdayDari: active?.weekdayDari || WEEKDAYS_DARI[truth.weekday],
    weekdayPashto: active?.weekdayPashto || WEEKDAYS_PASHTO[truth.weekday],
    weekdayEnglish: active?.weekdayEnglish || WEEKDAYS_ENGLISH[truth.weekday],
    shamsiDisplay: active?.shamsiDisplay || formatShamsiSlash(truth.shamsi),
    shamsiDisplayPashto: active?.shamsiDisplayPashto || formatShamsiSlash(truth.shamsi, 'pashto'),
    shamsiDisplayEnglish: active?.shamsiDisplayEnglish || formatShamsiSlash(truth.shamsi, 'english'),
    hijriDisplay:
      active?.hijriDisplay ||
      `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNameDari} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayPashto:
      active?.hijriDisplayPashto ||
      `${toArabicNumerals(truth.hijri.day)} ${truth.hijri.monthNamePashto} ${toArabicNumerals(truth.hijri.year)}`,
    hijriDisplayEnglish:
      active?.hijriDisplayEnglish || formatHijriDate(truth.hijri, 'english'),
    hijriDisplayTurkish: active?.hijriDisplayTurkish,
    gregorianDisplay: active?.gregorianDisplay || formatGregorianDisplay(truth.gregorianDate),
    sunriseDisplay: active?.sunriseDisplay || snapshot.sunriseDisplay || '',
    sunriseDisplayPashto: active?.sunriseDisplayPashto || snapshot.sunriseDisplayPashto || '',
    sunriseDisplayEnglish: active?.sunriseDisplayEnglish || snapshot.sunriseDisplayEnglish || '',
    currentPrayer: getCurrentPrayerFromEntries(active.prayers, now, previous?.prayers),
    prayers: active.prayers,
    nextPrayerKey: nextStrip.nextPrayerKey,
    nextPrayerAtMs: nextStrip.nextPrayerAtMs,
    prevPrayerAtMs: nextStrip.prevPrayerAtMs,
    nextRefreshAtMs: computeNextRefreshAtMs(days, timezone, now),
  };
}

export function parseWidgetSnapshot(raw: string | null | undefined): WidgetSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      version?: number;
      appLanguage?: DailyHadithLanguage;
      themeMode?: ThemeMode;
      dariFont?: DariFontFamily;
      pashtoFont?: PashtoFontFamily;
      updatedAt?: string;
      cityName?: string;
      timezone?: string;
      policyVersion?: number;
      latitude?: number;
      longitude?: number;
      altitude?: number;
      calculationMethod?: string;
      asrMethod?: 'Standard' | 'Hanafi';
      maghribOffsetMinutes?: number;
      hijriOffsetDays?: number;
      fixedDhuhrLocalTime?: string | null;
      sourceLabel?: string;
      days?: WidgetDaySnapshot[];
      weekdayDari?: string;
      weekdayPashto?: string;
      shamsiDisplay?: string;
      shamsiDisplayPashto?: string;
      hijriDisplay?: string;
      hijriDisplayPashto?: string;
      hijriDisplayTurkish?: string;
      gregorianDisplay?: string;
      sunriseDisplay?: string;
      sunriseDisplayPashto?: string;
      hadithText?: string;
      hadithSource?: string;
      currentPrayer?: WidgetPrayerKey | null;
      prayers?: WidgetPrayerEntry[];
      nextRefreshAtMs?: number;
    };
    if (!parsed || ![1, 2, 3, 4, 5, 6, 7].includes(parsed.version ?? 0)) return null;
    if ((!Array.isArray(parsed.prayers) || parsed.prayers.length === 0) &&
      (!Array.isArray(parsed.days) || parsed.days.length === 0)) {
      return null;
    }

    if (parsed.version === 1) {
      const timezone = 'Asia/Kabul';
      const day: WidgetDaySnapshot = {
        dateKey: getDateKeyInTimezone(new Date(parsed.updatedAt || Date.now()), timezone),
        weekdayDari: parsed.weekdayDari || '',
        shamsiDisplay: parsed.shamsiDisplay || '',
        shamsiDisplayPashto: parsed.shamsiDisplayPashto || '',
        hijriDisplay: parsed.hijriDisplay || '',
        gregorianDisplay: parsed.gregorianDisplay || '',
        sunriseDisplay: parsed.sunriseDisplay || '',
        prayers: (parsed.prayers || []).filter((p): p is WidgetPrayerEntry =>
          PRAYER_ORDER.includes(p.key as WidgetPrayerKey),
        ),
      };
      return refreshWidgetSnapshot({
        version: 7,
        appLanguage: parsed.appLanguage || 'dari',
        dariFont: parsed.dariFont || 'vazirmatn',
        pashtoFont: DEFAULT_PASHTO_FONT,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        cityName: parsed.cityName || '',
        timezone,
        policyVersion: PRAYER_POLICY_VERSION,
        latitude: 34.5553,
        longitude: 69.2075,
        altitude: 1791,
        calculationMethod: 'Karachi',
        asrMethod: 'Hanafi',
        maghribOffsetMinutes: MAGHRIB_OFFSET_MINUTES,
        hijriOffsetDays: clampHijriOffsetDays(parsed.hijriOffsetDays ?? 0),
        fixedDhuhrLocalTime: null,
        days: [day],
        weekdayDari: day.weekdayDari,
        shamsiDisplay: day.shamsiDisplay,
        shamsiDisplayPashto: day.shamsiDisplayPashto,
        hijriDisplay: day.hijriDisplay,
        gregorianDisplay: day.gregorianDisplay,
        sunriseDisplay: day.sunriseDisplay,
        currentPrayer: parsed.currentPrayer ?? null,
        prayers: day.prayers,
        nextRefreshAtMs: parsed.nextRefreshAtMs || Date.now() + 30 * 60 * 1000,
      });
    }

    const prayers = (parsed.prayers || []).filter((entry): entry is WidgetPrayerEntry =>
      typeof entry?.atMs === 'number' &&
      typeof entry?.key === 'string' &&
      PRAYER_ORDER.includes(entry.key as WidgetPrayerKey),
    );
    if (prayers.length === 0 && (!parsed.days || parsed.days.length === 0)) {
      return null;
    }

    const timezone = parsed.timezone || 'Asia/Kabul';
    const previousOffset = Number.isFinite(parsed.maghribOffsetMinutes)
      ? parsed.maghribOffsetMinutes!
      : timezone === 'Asia/Kabul'
        ? MAGHRIB_OFFSET_MINUTES
        : 0;
    const missingMaghribOffset = (parsed.policyVersion || 0) < PRAYER_POLICY_VERSION
      ? Math.max(0, MAGHRIB_OFFSET_MINUTES - previousOffset)
      : 0;
    const days = (parsed.days || []).map((legacyDay) => {
      const day = stripLegacyHadith(legacyDay);
      return {
        ...day,
        sunriseDisplay: day.sunriseDisplay || parsed.sunriseDisplay || '',
        weekdayPashto: day.weekdayPashto || WEEKDAYS_PASHTO[getCalendarTruth(new Date(`${day.dateKey}T12:00:00+04:30`)).weekday],
        shamsiDisplayPashto: day.shamsiDisplayPashto || formatShamsiSlash(getCalendarTruth(new Date(`${day.dateKey}T12:00:00+04:30`)).shamsi, 'pashto'),
        hijriDisplayPashto: day.hijriDisplayPashto || '',
        sunriseDisplayPashto: day.sunriseDisplayPashto || '',
        prayers: migrateLegacyMaghribEntries(
          (day.prayers || []).filter((entry): entry is WidgetPrayerEntry =>
            typeof entry?.atMs === 'number' &&
            typeof entry?.key === 'string' &&
            PRAYER_ORDER.includes(entry.key as WidgetPrayerKey),
          ),
          missingMaghribOffset,
          timezone,
        ).map((entry) => ({ ...entry, labelPashto: entry.labelPashto || PRAYER_LABELS_PASHTO[entry.key] })),
      };
    });
    const migratedPrayers = migrateLegacyMaghribEntries(prayers, missingMaghribOffset, timezone)
      .map((entry) => ({ ...entry, labelPashto: entry.labelPashto || PRAYER_LABELS_PASHTO[entry.key] }));

    const now = new Date();
    const activeForStrip =
      selectDay(days, now, timezone)
      || (days[0]
        ? days[0]
        : {
            dateKey: getDateKeyInTimezone(now, timezone),
            weekdayDari: parsed.weekdayDari || '',
            shamsiDisplay: parsed.shamsiDisplay || '',
            hijriDisplay: parsed.hijriDisplay || '',
            gregorianDisplay: parsed.gregorianDisplay || '',
            sunriseDisplay: parsed.sunriseDisplay || '',
            prayers: migratedPrayers,
          });
    const nextStrip = resolveNextPrayerStrip(
      days.length > 0 ? days : [activeForStrip],
      activeForStrip,
      now,
    );

    return {
      version: 7,
      appLanguage: parsed.appLanguage || 'dari',
      themeMode: normalizeWidgetTheme(parsed.themeMode),
      dariFont: parsed.dariFont || 'vazirmatn',
      pashtoFont: (parsed.version ?? 0) < 7
        ? DEFAULT_PASHTO_FONT
        : normalizePashtoFont(parsed.pashtoFont),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      cityName: parsed.cityName || '',
      timezone,
      policyVersion: PRAYER_POLICY_VERSION,
      latitude: Number.isFinite(parsed.latitude) ? parsed.latitude! : 34.5553,
      longitude: Number.isFinite(parsed.longitude) ? parsed.longitude! : 69.2075,
      altitude: Number.isFinite(parsed.altitude) ? parsed.altitude! : 1791,
      calculationMethod: parsed.calculationMethod || 'Karachi',
      asrMethod: parsed.asrMethod === 'Standard' ? 'Standard' : 'Hanafi',
      maghribOffsetMinutes: MAGHRIB_OFFSET_MINUTES,
      hijriOffsetDays: clampHijriOffsetDays(parsed.hijriOffsetDays ?? 0),
      fixedDhuhrLocalTime: parsed.fixedDhuhrLocalTime ?? null,
      sourceLabel: parsed.sourceLabel,
      days,
      weekdayDari: parsed.weekdayDari || '',
      weekdayPashto: parsed.weekdayPashto || '',
      shamsiDisplay: parsed.shamsiDisplay || '',
      shamsiDisplayPashto: parsed.shamsiDisplayPashto || days[0]?.shamsiDisplayPashto || '',
      hijriDisplay: parsed.hijriDisplay || '',
      hijriDisplayPashto: parsed.hijriDisplayPashto || '',
      hijriDisplayTurkish: parsed.hijriDisplayTurkish || days[0]?.hijriDisplayTurkish,
      gregorianDisplay: parsed.gregorianDisplay || '',
      sunriseDisplay: parsed.sunriseDisplay || days[0]?.sunriseDisplay || '',
      sunriseDisplayPashto: parsed.sunriseDisplayPashto || days[0]?.sunriseDisplayPashto || '',
      currentPrayer:
        parsed.currentPrayer && PRAYER_ORDER.includes(parsed.currentPrayer)
          ? parsed.currentPrayer
          : null,
      prayers: migratedPrayers.length > 0 ? migratedPrayers : days[0]?.prayers || [],
      nextPrayerKey: nextStrip.nextPrayerKey,
      nextPrayerAtMs: nextStrip.nextPrayerAtMs,
      prevPrayerAtMs: nextStrip.prevPrayerAtMs,
      nextRefreshAtMs: parsed.nextRefreshAtMs || Date.now() + 30 * 60 * 1000,
    };
  } catch {
    return null;
  }
}

export function listWidgetTimelineBoundaries(snapshot: WidgetSnapshot, now: Date = new Date()): number[] {
  const timezone = snapshot.timezone || 'Asia/Kabul';
  const boundaries = new Set<number>();
  boundaries.add(now.getTime());
  for (const day of snapshot.days || []) {
    for (const prayer of day.prayers) {
      if (prayer.atMs >= now.getTime() - 60_000) {
        boundaries.add(prayer.atMs);
      }
    }
  }
  // Midnights for stored horizon
  const startKey = getDateKeyInTimezone(now, timezone);
  for (let i = 0; i < Math.max(1, (snapshot.days || []).length + 1); i += 1) {
    const key = addDaysToDateKey(startKey, i);
    const midnight = nextLocalMidnightMs(
      new Date(now.getTime() + i * 24 * 60 * 60 * 1000),
      timezone,
    );
    // Prefer exact midnight from dateKey via nextLocalMidnight on that day's noon-ish
    boundaries.add(midnight);
    void key;
  }
  return Array.from(boundaries).sort((a, b) => a - b);
}
