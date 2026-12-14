import React from 'react';
import { FlexWidget, TextWidget, SvgWidget } from 'react-native-android-widget';

import type { WidgetPrayerEntry, WidgetSnapshot } from '@/utils/widgetSnapshot';
import { toArabicNumeralsString, toLatinNumeralsString } from '@/utils/numbers';

const ACTIVE_BG = '#ffffff';
const INACTIVE_BG = '#ffffff1f';
const TEXT_PRIMARY = '#ffffff';
const TEXT_SECONDARY = '#ffffffd9';
const SUN_AMBER = '#F5B847';
const STRIP_BG = '#00000029';
const TRACK_BG = '#ffffff33';
const STRIP_CAPTION = '#ffffffb8';

/** Compact sun mark for the sunrise cell (language-neutral). */
const SUN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
  <circle cx="12" cy="12" r="4.2" fill="${SUN_AMBER}"/>
  <g stroke="${SUN_AMBER}" stroke-width="1.8" stroke-linecap="round">
    <path d="M12 2.5v2.4"/><path d="M12 19.1v2.4"/><path d="M2.5 12h2.4"/><path d="M19.1 12h2.4"/>
    <path d="M5.2 5.2l1.7 1.7"/><path d="M17.1 17.1l1.7 1.7"/><path d="M5.2 18.8l1.7-1.7"/><path d="M17.1 6.9l1.7-1.7"/>
  </g>
</svg>`;

type WidgetPalette = {
  gradientFrom: `#${string}`;
  gradientTo: `#${string}`;
  accent: `#${string}`;
  chipText: `#${string}`;
  /** Same gold as the home next-prayer card (`theme.bookmark`). */
  bar: `#${string}`;
};

function widgetPalette(themeMode: string | undefined): WidgetPalette {
  switch (themeMode) {
    case 'night':
      return {
        gradientFrom: '#000000',
        gradientTo: '#141414',
        accent: '#f2f2f2',
        chipText: '#111111',
        bar: '#d4af37',
      };
    case 'sapphire':
      return {
        gradientFrom: '#152a45',
        gradientTo: '#1e3a5f',
        accent: '#d6e4f5',
        chipText: '#1e3a5f',
        bar: '#c6a15b',
      };
    case 'burgundy':
      return {
        gradientFrom: '#5A0C1C',
        gradientTo: '#9B1530',
        accent: '#f6d5dc',
        chipText: '#9B1530',
        bar: '#c4a574',
      };
    default:
      return {
        gradientFrom: '#0f1f14',
        gradientTo: '#1a4d3d',
        accent: '#8cd9b8',
        chipText: '#1a4d3d',
        bar: '#d4af37',
      };
  }
}

const WEEKDAY_SHORT_EN: Record<string, string> = {
  Sunday: 'Sun',
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

/** Distinct Turkish shorts. Cuma and Cumartesi must not both collapse to "Cum". */
const WEEKDAY_SHORT_TR: Record<string, string> = {
  Sunday: 'Paz',
  Monday: 'Pzt',
  Tuesday: 'Sal',
  Wednesday: 'Çar',
  Thursday: 'Per',
  Friday: 'Cum',
  Saturday: 'Cmt',
};

const GREGORIAN_MONTH_TR: Record<string, string> = {
  JAN: 'Ocak',
  FEB: 'Şubat',
  MAR: 'Mart',
  APR: 'Nisan',
  MAY: 'Mayıs',
  JUN: 'Haziran',
  JUL: 'Temmuz',
  AUG: 'Ağustos',
  SEP: 'Eylül',
  OCT: 'Ekim',
  NOV: 'Kasım',
  DEC: 'Aralık',
};

const GREGORIAN_MONTH_AR: Record<string, string> = {
  JAN: 'يناير',
  FEB: 'فبراير',
  MAR: 'مارس',
  APR: 'أبريل',
  MAY: 'مايو',
  JUN: 'يونيو',
  JUL: 'يوليو',
  AUG: 'أغسطس',
  SEP: 'سبتمبر',
  OCT: 'أكتوبر',
  NOV: 'نوفمبر',
  DEC: 'ديسمبر',
};

const HIJRI_MONTH_SHORT_EN: Record<string, string> = {
  'Rabi al-Awwal': 'Rabi I',
  'Rabi al-Thani': 'Rabi II',
  'Jumada al-Awwal': 'Jumada I',
  'Jumada al-Thani': 'Jumada II',
};

function englishHijriDate(hijriDisplay: string): string {
  const parts = hijriDisplay.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return hijriDisplay.trim();
  const day = toLatinNumeralsString(parts[0]);
  const yearMaybe = parts[parts.length - 1];
  const hasYear = /^\d+$/.test(toLatinNumeralsString(yearMaybe));
  const monthTokens = hasYear ? parts.slice(1, -1) : parts.slice(1);
  const monthFull = monthTokens.join(' ');
  const monthShort = HIJRI_MONTH_SHORT_EN[monthFull] || monthFull;
  return [day, monthShort, hasYear ? toLatinNumeralsString(yearMaybe) : ''].filter(Boolean).join(' ');
}

function latinHeaderTitle(weekday: string, dateDisplay: string, language: string): string {
  const shortDay = language === 'turkish'
    ? WEEKDAY_SHORT_TR[weekday] || weekday
    : WEEKDAY_SHORT_EN[weekday] || weekday.slice(0, 3);
  return [shortDay, toLatinNumeralsString(dateDisplay)].filter(Boolean).join(', ');
}

function widgetPrayerClock(
  prayer: { time12h: string; atMs?: number },
  language: string,
): string {
  if ((language === 'turkish' || language === 'english') && prayer.atMs) {
    const date = new Date(prayer.atMs);
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${String(date.getHours()).padStart(2, '0')}:${minutes}`;
  }
  return language === 'english' || language === 'turkish'
    ? toLatinNumeralsString(prayer.time12h)
    : toArabicNumeralsString(prayer.time12h);
}

function gregorianCell(gregorianDisplay: string, language: string): string {
  const parts = gregorianDisplay.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return language === 'english' || language === 'turkish'
      ? toLatinNumeralsString(gregorianDisplay.trim())
      : toArabicNumeralsString(toLatinNumeralsString(gregorianDisplay.trim()));
  }
  const monthKey = toLatinNumeralsString(parts[1]).toUpperCase();
  const month = language === 'turkish'
    ? GREGORIAN_MONTH_TR[monthKey] || monthKey
    : language === 'arabic'
      ? GREGORIAN_MONTH_AR[monthKey] || monthKey
      : monthKey;
  const day = language === 'english' || language === 'turkish'
    ? toLatinNumeralsString(parts[0])
    : toArabicNumeralsString(toLatinNumeralsString(parts[0]));
  return `${day} ${month}`;
}

function nextLabel(language: string): string {
  if (language === 'turkish') return 'Sonraki';
  if (language === 'english') return 'Next';
  if (language === 'arabic') return 'الصلاة التالية';
  if (language === 'pashto') return 'راتلونکی';
  return 'نماز بعدی';
}

function sunriseCaption(language: string): string {
  if (language === 'turkish') return 'Güneş';
  if (language === 'english') return 'Sunrise';
  if (language === 'arabic') return 'الشروق';
  if (language === 'pashto') return 'لمر ختل';
  return 'طلوع آفتاب';
}

/** Lock-screen slot is tight; Pashto uses the short form like iOS accessory. */
function lockScreenSunriseCaption(language: string): string {
  if (language === 'turkish') return 'Güneş';
  if (language === 'english') return 'Sunrise';
  if (language === 'arabic') return 'الشروق';
  if (language === 'pashto') return 'لمر';
  return 'طلوع آفتاب';
}

function remainingSuffix(language: string): string {
  if (language === 'turkish') return 'kaldı';
  if (language === 'english') return 'left';
  if (language === 'arabic') return 'متبقي';
  if (language === 'pashto') return 'پاتې';
  return 'مانده';
}

function formatRemaining(atMs: number, language: string, nowMs = Date.now()): string {
  const totalSec = Math.max(0, Math.floor((atMs - nowMs) / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const raw = `${hours}:${String(minutes).padStart(2, '0')}`;
  const clock = language === 'english' || language === 'turkish'
    ? raw
    : toArabicNumeralsString(raw);
  return `${clock} ${remainingSuffix(language)}`;
}

function stripProgress(snapshot: WidgetSnapshot, nowMs = Date.now()): number {
  const next = snapshot.nextPrayerAtMs;
  const prev = snapshot.prevPrayerAtMs;
  if (next == null || prev == null || next <= prev) return 0;
  return Math.min(1, Math.max(0, (nowMs - prev) / (next - prev)));
}

function resolveNextEntry(snapshot: WidgetSnapshot): WidgetPrayerEntry | null {
  const key = snapshot.nextPrayerKey;
  if (!key) return null;
  const template = snapshot.prayers.find((entry) => entry.key === key);
  const atMs = snapshot.nextPrayerAtMs ?? template?.atMs ?? 0;
  if (template && Math.abs(template.atMs - atMs) < 60_000) return template;
  if (!template) return null;
  return { ...template, atMs };
}

function prayerDisplayName(
  prayer: WidgetPrayerEntry,
  language: string,
): string {
  if (language === 'turkish') {
    return ({ fajr: 'İmsak', dhuhr: 'Öğle', asr: 'İkindi', maghrib: 'Akşam', isha: 'Yatsı' } as const)[prayer.key];
  }
  if (language === 'english') return prayer.labelEnglish || prayer.labelDari;
  if (language === 'arabic') {
    return ({ fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' } as const)[prayer.key];
  }
  if (language === 'pashto') return prayer.labelPashto || prayer.labelDari;
  return prayer.labelDari;
}

interface PrayerTimesWidgetProps {
  snapshot: WidgetSnapshot | null;
  /** Android supplies the actual widget bounds (dp) for every update/resize. */
  width?: number;
  height?: number;
  /** Keyguard uses the compact 2x3 iOS-style grid; home keeps the full card. */
  hostCategory?: 'home_screen' | 'keyguard';
}

type LockCell = { key: string; name: string; time: string };

function buildLockScreenCells(snapshot: WidgetSnapshot, language: string): LockCell[] {
  const isLatin = language === 'english' || language === 'turkish';
  const localizeDigits = (value: string) =>
    isLatin ? toLatinNumeralsString(value) : toArabicNumeralsString(toLatinNumeralsString(value));

  const named = (key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'): LockCell => {
    const entry = snapshot.prayers.find((prayer) => prayer.key === key);
    if (!entry) return { key, name: '', time: '' };
    return {
      key,
      name: prayerDisplayName(entry, language),
      time: widgetPrayerClock(entry, language),
    };
  };

  const sunriseParts = (isLatin
    ? (snapshot.sunriseDisplayEnglish || snapshot.sunriseDisplay || '')
    : language === 'pashto'
      ? (snapshot.sunriseDisplayPashto || snapshot.sunriseDisplay || '')
      : (snapshot.sunriseDisplay || '')
  ).trim().split(/\s+/).filter(Boolean);
  const sunriseTime = sunriseParts.length ? localizeDigits(sunriseParts.slice(-1)[0] || '') : '';

  return [
    named('fajr'),
    { key: 'sunrise', name: lockScreenSunriseCaption(language), time: sunriseTime },
    named('dhuhr'),
    named('asr'),
    named('maghrib'),
    named('isha'),
  ];
}

function LockScreenPrayerGrid({
  snapshot,
  height,
}: {
  snapshot: WidgetSnapshot;
  width: number;
  height: number;
}) {
  const language = snapshot.appLanguage || 'dari';
  const isLatin = language === 'english' || language === 'turkish';
  const boldFontFamily = 'Vazirmatn-Bold';
  const cells = buildLockScreenCells(snapshot, language);
  // Reading order matches iOS accessory: Fajr, Sunrise, Dhuhr / Asr, Maghrib, Isha.
  // RTL languages reverse each row so Fajr sits on the right.
  const top = isLatin ? cells.slice(0, 3) : [...cells.slice(0, 3)].reverse();
  const bottom = isLatin ? cells.slice(3, 6) : [...cells.slice(3, 6)].reverse();
  const rowH = Math.max(1, Math.floor(height / 2));
  // Samsung Brief lock widgets are only ~2x1, so type has to shrink with the slot.
  const nameSize = Math.min(12, Math.max(7, Math.round(rowH * 0.28)));
  const timeSize = Math.min(26, Math.max(11, Math.round(rowH * 0.58)));
  const textShadow = {
    textShadowColor: '#00000099' as const,
    textShadowRadius: 0.25,
    textShadowOffset: { width: 0, height: 0.35 },
  };

  const renderRow = (row: LockCell[], rowKey: string) => (
    <FlexWidget
      key={rowKey}
      style={{
        width: 'match_parent',
        height: rowH,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {row.map((cell) => (
        <FlexWidget
          key={cell.key}
          style={{
            flex: 1,
            width: 0,
            height: 'match_parent',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 1,
          }}
        >
          <TextWidget
            text={cell.name}
            maxLines={1}
            allowFontScaling={false}
            style={{
              fontSize: nameSize,
              fontFamily: boldFontFamily,
              color: TEXT_SECONDARY,
              textAlign: 'center',
              adjustsFontSizeToFit: true,
              ...textShadow,
              textShadowRadius: 0.15,
            }}
          />
          <TextWidget
            text={cell.time || '—'}
            maxLines={1}
            allowFontScaling={false}
            style={{
              fontSize: timeSize,
              fontFamily: boldFontFamily,
              color: TEXT_PRIMARY,
              textAlign: 'center',
              adjustsFontSizeToFit: true,
              ...textShadow,
            }}
          />
        </FlexWidget>
      ))}
    </FlexWidget>
  );

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#00000000',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 1,
      }}
      clickAction="OPEN_APP"
    >
      {renderRow(top, 'lock-top')}
      {renderRow(bottom, 'lock-bottom')}
    </FlexWidget>
  );
}

export function PrayerTimesWidget({
  snapshot,
  width = 250,
  height = 152,
  hostCategory = 'home_screen',
}: PrayerTimesWidgetProps) {
  const language = snapshot?.appLanguage || 'dari';
  const isPashto = language === 'pashto';
  const isTurkish = language === 'turkish';
  const isArabic = language === 'arabic';
  const isLatin = language === 'english' || isTurkish;
  const boldFontFamily = 'Vazirmatn-Bold';
  const regularFontFamily = 'Vazirmatn';

  if (hostCategory === 'keyguard' && snapshot) {
    return <LockScreenPrayerGrid snapshot={snapshot} width={width} height={height} />;
  }

  // Four flexible bands on the real 4-cell size; narrow launchers shrink by width too.
  const scale = Math.min(1.05, Math.max(0.62, Math.min(height / 152, width / 250)));
  const typeScale = scale;

  const padV = Math.max(4, Math.round(5 * scale));
  const padH = Math.max(5, Math.round(6 * scale));
  const bandGap = Math.max(2, Math.round(3 * scale));
  const headerTitleSize = Math.max(13, Math.round(18 * typeScale));
  const dateLineSize = Math.max(11, Math.round(13 * typeScale));
  const prayerLabelSize = Math.max(10, Math.round(12 * typeScale));
  const prayerTimeSize = Math.max(12, Math.round(14 * typeScale));
  const stripTextSize = Math.max(10, Math.round(12.5 * typeScale));
  const stripCaptionSize = Math.max(9, Math.round(11 * typeScale));
  const sunSize = Math.max(11, Math.round(13 * scale));
  const progressBarH = Math.max(3, Math.round(4 * scale));
  const palette = widgetPalette(snapshot?.themeMode);
  const backgroundGradient = {
    from: palette.gradientFrom,
    to: palette.gradientTo,
    orientation: 'TL_BR' as const,
  };

  if (!snapshot) {
    return (
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundGradient,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 10,
        }}
        clickAction="OPEN_APP"
      >
        <TextWidget
          text={isLatin ? 'İbadet' : 'عبادت'}
          style={{ fontSize: 18 * typeScale, fontFamily: boldFontFamily, color: TEXT_PRIMARY }}
        />
        <TextWidget
          text={
            isTurkish
              ? 'Uygulamayı açın'
              : language === 'english'
                ? 'Open the app'
                : isArabic
                  ? 'افتحوا التطبيق'
                  : isPashto
                    ? 'اپ پرانیزئ'
                    : 'اپ را باز کنید'
          }
          style={{
            fontSize: 12 * typeScale,
            fontFamily: isArabic || isPashto ? boldFontFamily : regularFontFamily,
            color: TEXT_SECONDARY,
            marginTop: 4 * scale,
          }}
        />
      </FlexWidget>
    );
  }

  const weekdayLabel = isLatin
    ? snapshot.weekdayEnglish || snapshot.weekdayDari
    : isArabic
      ? ({ یکشنبه: 'الأحد', دوشنبه: 'الإثنين', سه‌شنبه: 'الثلاثاء', چهارشنبه: 'الأربعاء', پنجشنبه: 'الخميس', جمعه: 'الجمعة', شنبه: 'السبت' } as Record<string, string>)[snapshot.weekdayDari] || snapshot.weekdayDari
      : isPashto
        ? snapshot.weekdayPashto
        : snapshot.weekdayDari;
  const hijriLabel = isTurkish
    ? (snapshot.hijriDisplayTurkish
        || (snapshot.hijriDisplayEnglish || snapshot.hijriDisplay || '')
          .replace('Muharram', 'Muharrem').replace('Safar', 'Safer')
          .replace('Rabi al-Awwal', 'Rebiülevvel').replace('Rabi al-Thani', 'Rebiülahir')
          .replace('Jumada al-Awwal', 'Cemaziyelevvel').replace('Jumada al-Thani', 'Cemaziyelahir')
          .replace('Rajab', 'Recep').replace('Shaban', 'Şaban').replace('Ramadan', 'Ramazan')
          .replace('Shawwal', 'Şevval').replace('Dhul Qadah', 'Zilkade').replace('Dhul Hijjah', 'Zilhicce'))
    : isLatin
      ? snapshot.hijriDisplayEnglish || snapshot.hijriDisplay
      : isArabic
        ? (snapshot.hijriDisplay || '')
            .replace('ربیع‌الاول', 'ربيع الأول').replace('ربیع‌الثانی', 'ربيع الثاني')
            .replace('جمادی‌الاول', 'جمادى الأولى').replace('جمادی‌الثانی', 'جمادى الثانية')
            .replace('ذوالقعده', 'ذو القعدة').replace('ذوالحجه', 'ذو الحجة')
            .replace('محرم', 'المحرم')
        : isPashto
          ? snapshot.hijriDisplayPashto
          : snapshot.hijriDisplay;
  const shamsiLabel = isTurkish
    ? (snapshot.shamsiDisplayEnglish || '')
        .replace('Hamal', 'Hamel').replace('Sawr', 'Sevr').replace('Jawza', 'Cevza')
        .replace('Saratan', 'Seretan').replace('Asad', 'Esed').replace('Sonbola', 'Sünbüle')
        .replace('Aqrab', 'Akrep').replace('Qaws', 'Kavs').replace('Jadi', 'Cedi').replace('Dalw', 'Delv')
    : isLatin
      ? snapshot.shamsiDisplayEnglish || snapshot.shamsiDisplay
      : isArabic
        ? (snapshot.shamsiDisplay || '')
            .replace('حمل', 'الحمل').replace('ثور', 'الثور').replace('جوزا', 'الجوزاء')
            .replace('سرطان', 'السرطان').replace('اسد', 'الأسد').replace('سنبله', 'السنبلة')
            .replace('میزان', 'الميزان').replace('عقرب', 'العقرب').replace('قوس', 'القوس')
            .replace('جدی', 'الجدي').replace('دلو', 'الدلو').replace('حوت', 'الحوت')
        : isPashto
          ? snapshot.shamsiDisplayPashto
          : snapshot.shamsiDisplay;

  const localizeDigits = (value: string) =>
    isLatin ? toLatinNumeralsString(value) : toArabicNumeralsString(toLatinNumeralsString(value));

  const prayers = snapshot.prayers ?? [];
  const prayersOrdered = isLatin ? prayers : [...prayers].reverse();
  const sunriseParts = (isLatin
    ? (snapshot.sunriseDisplayEnglish || snapshot.sunriseDisplay || '')
    : isPashto
      ? (snapshot.sunriseDisplayPashto || snapshot.sunriseDisplay || '')
      : (snapshot.sunriseDisplay || '')
  ).trim().split(/\s+/).filter(Boolean);
  const sunriseTimeOnly = sunriseParts.length ? localizeDigits(sunriseParts.slice(-1)[0] || '') : '';
  const sunriseText = [sunriseCaption(language), sunriseTimeOnly].filter(Boolean).join(' ');

  const solarDisplay = shamsiLabel || snapshot.shamsiDisplay || '';
  const gregorianText = gregorianCell(snapshot.gregorianDisplay || '', language);
  const hijriText = isLatin ? englishHijriDate(hijriLabel || '') : (hijriLabel || '');
  const shamsiText = isLatin ? toLatinNumeralsString(solarDisplay) : solarDisplay;
  const hijriPrimary = isLatin || isArabic;
  const headerSubject = hijriPrimary ? hijriText : solarDisplay;
  const headerTitleText = isLatin
    ? latinHeaderTitle(weekdayLabel || '', headerSubject, language)
    : [weekdayLabel, headerSubject].filter(Boolean).join('، ');
  const calendarText = hijriPrimary ? shamsiText : hijriText;

  const nowMs = Date.now();
  const activePrayerKey =
    snapshot.currentPrayer ??
    [...prayers]
      .filter((entry) => entry.atMs <= nowMs)
      .map((entry) => entry.key)
      .pop() ??
    null;

  const nextEntry = resolveNextEntry(snapshot);
  const nextName = nextEntry ? prayerDisplayName(nextEntry, language) : '';
  const nextTime = nextEntry ? widgetPrayerClock(nextEntry, language) : '';
  const remainingText = snapshot.nextPrayerAtMs != null
    ? formatRemaining(snapshot.nextPrayerAtMs, language, nowMs)
    : '';
  const progress = stripProgress(snapshot, nowMs);
  const trackInnerWidth = Math.max(0, width - padH * 2 - 16);
  const progressFillWidth = Math.max(0, Math.round(trackInnerWidth * progress));

  const nextParts = [
    <TextWidget
      key="caption"
      text={nextLabel(language)}
      maxLines={1}
      allowFontScaling={false}
      style={{
        fontSize: stripCaptionSize,
        fontFamily: isArabic || isPashto ? boldFontFamily : regularFontFamily,
        color: STRIP_CAPTION,
        marginHorizontal: 3,
      }}
    />,
    <TextWidget
      key="name"
      text={nextName}
      maxLines={1}
      allowFontScaling={false}
      style={{
        fontSize: stripTextSize,
        fontFamily: boldFontFamily,
        color: TEXT_PRIMARY,
        marginHorizontal: 3,
      }}
    />,
    <TextWidget
      key="time"
      text={nextTime}
      maxLines={1}
      allowFontScaling={false}
      style={{
        fontSize: stripTextSize,
        fontFamily: boldFontFamily,
        color: palette.bar,
        marginHorizontal: 3,
      }}
    />,
  ];
  const remainingWidget = (
    <TextWidget
      text={remainingText}
      maxLines={1}
      allowFontScaling={false}
      style={{
        fontSize: stripTextSize,
        fontFamily: boldFontFamily,
        color: TEXT_SECONDARY,
        marginHorizontal: 3,
        adjustsFontSizeToFit: true,
      }}
    />
  );

  // Equal side weights keep the wrap-content sunrise cluster on the widget centerline.
  // Integer flex only: the native builder stores weight via getInt().
  const sideDates = isLatin
    ? [
        { key: 'gregorian', text: gregorianText, color: TEXT_SECONDARY as `#${string}` },
        { key: 'calendar', text: calendarText, color: TEXT_PRIMARY as `#${string}` },
      ]
    : [
        { key: 'calendar', text: calendarText, color: TEXT_PRIMARY as `#${string}` },
        { key: 'gregorian', text: gregorianText, color: TEXT_SECONDARY as `#${string}` },
      ];

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#00000000',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}
      clickAction="OPEN_APP"
    >
      <FlexWidget
        style={{
          height: 'match_parent',
          width: 'match_parent',
          backgroundGradient,
          borderRadius: 16,
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingVertical: padV,
          paddingHorizontal: padH,
        }}
      >
        {/* Title band */}
        <FlexWidget style={{ width: 'match_parent', alignItems: 'center' }}>
          <TextWidget
            text={headerTitleText}
            maxLines={1}
            allowFontScaling={false}
            style={{
              fontSize: headerTitleSize,
              fontFamily: boldFontFamily,
              color: palette.accent,
              adjustsFontSizeToFit: true,
            }}
          />
        </FlexWidget>

        {/* Dates band: side date | centered sun+time | side date */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: bandGap,
          }}
        >
          <FlexWidget
            style={{
              flex: 1,
              width: 0,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TextWidget
              text={sideDates[0].text}
              maxLines={1}
              allowFontScaling={false}
              style={{
                width: 'match_parent',
                textAlign: 'center',
                fontSize: dateLineSize,
                fontFamily: boldFontFamily,
                color: sideDates[0].color,
                adjustsFontSizeToFit: true,
              }}
            />
          </FlexWidget>
          {/* No React.Fragment: the Android widget tree builder rejects fragments. */}
          <FlexWidget
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SvgWidget
              svg={SUN_SVG}
              style={{ width: sunSize, height: sunSize, marginHorizontal: 3 }}
            />
            <TextWidget
              text={sunriseText}
              maxLines={1}
              allowFontScaling={false}
              style={{
                textAlign: 'center',
                fontSize: dateLineSize,
                fontFamily: boldFontFamily,
                color: SUN_AMBER,
                adjustsFontSizeToFit: true,
              }}
            />
          </FlexWidget>
          <FlexWidget
            style={{
              flex: 1,
              width: 0,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TextWidget
              text={sideDates[1].text}
              maxLines={1}
              allowFontScaling={false}
              style={{
                width: 'match_parent',
                textAlign: 'center',
                fontSize: dateLineSize,
                fontFamily: boldFontFamily,
                color: sideDates[1].color,
                adjustsFontSizeToFit: true,
              }}
            />
          </FlexWidget>
        </FlexWidget>

        {/* Prayer chips band */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            width: 'match_parent',
            flex: 1,
            justifyContent: 'flex-start',
            alignItems: 'center',
            marginTop: bandGap,
            marginBottom: bandGap,
          }}
        >
          {prayersOrdered.map((prayer) => {
            const active = activePrayerKey === prayer.key;
            return (
              <FlexWidget
                key={prayer.key}
                style={{
                  flex: 1,
                  width: 0,
                  height: 'match_parent',
                  marginHorizontal: 1,
                  backgroundColor: active ? ACTIVE_BG : INACTIVE_BG,
                  borderRadius: 8,
                  paddingVertical: Math.max(3, Math.round(4 * scale)),
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <TextWidget
                  text={prayerDisplayName(prayer, language)}
                  maxLines={1}
                  allowFontScaling={false}
                  style={{
                    fontSize: prayerLabelSize,
                    fontFamily: boldFontFamily,
                    color: active ? palette.chipText : TEXT_PRIMARY,
                    adjustsFontSizeToFit: true,
                  }}
                />
                <TextWidget
                  text={widgetPrayerClock(prayer, language)}
                  maxLines={1}
                  allowFontScaling={false}
                  style={{
                    fontSize: prayerTimeSize,
                    fontFamily: boldFontFamily,
                    color: active ? palette.chipText : TEXT_SECONDARY,
                    adjustsFontSizeToFit: true,
                  }}
                />
              </FlexWidget>
            );
          })}
        </FlexWidget>

        {/* Next-prayer strip, styled like the compact home card */}
        <FlexWidget
          style={{
            width: 'match_parent',
            backgroundColor: STRIP_BG,
            borderRadius: 9,
            paddingHorizontal: 8,
            paddingVertical: Math.max(4, Math.round(5 * scale)),
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            {isLatin ? null : remainingWidget}
            <FlexWidget
              style={{
                flex: 1,
                width: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: isLatin ? 'flex-start' : 'flex-end',
              }}
            >
              {isLatin ? nextParts : [...nextParts].reverse()}
            </FlexWidget>
            {isLatin ? remainingWidget : null}
          </FlexWidget>
          <FlexWidget
            style={{
              width: 'match_parent',
              height: progressBarH,
              backgroundColor: TRACK_BG,
              borderRadius: 3,
              marginTop: Math.max(3, Math.round(4 * scale)),
              overflow: 'hidden',
              flexDirection: 'row',
              // Fill grows from the reading start, like the home card in RTL.
              justifyContent: isLatin ? 'flex-start' : 'flex-end',
              alignItems: 'center',
            }}
          >
            {progressFillWidth > 0 ? (
              <FlexWidget
                style={{
                  width: progressFillWidth,
                  height: 'match_parent',
                  backgroundColor: palette.bar,
                  borderRadius: 3,
                }}
              />
            ) : null}
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
