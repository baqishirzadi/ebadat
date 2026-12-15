import type { AppLanguage } from '@/types/quran';
import {
  KABUL_TIME_ZONE,
  addDaysToKabulDate,
  getKabulEpochDay,
  getKabulNoon,
  getKabulWeekdayIndex,
  getKabulDateKey,
} from '@/utils/afghanistanCalendar';
import {
  getVerifiedAfghanistanGregorianDate,
  getVerifiedAfghanistanHijriDate,
} from '@/utils/ahadith/officialAfghanistanCalendar';
import { getUserHijriOffsetDays } from '@/utils/hijriOffset';

/**
 * Afghan fallback correction: two civil days before Umm al-Qura. The additional
 * day aligns the Kabul fallback with the requested 10 Rabi al-Thani 1448 on
 * 2026-09-23; explicitly verified Afghan dates take precedence below.
 */
const AFGHAN_HIJRI_DEFAULT_SHIFT = -2;

/**
 * Islamic (Hijri) Calendar Utilities
 * With Afghan context and special days
 */

export interface HijriDate {
  year: number;
  month: number;
  day: number;
  monthName: string;
  monthNameArabic: string;
  monthNameDari: string;
  monthNamePashto: string;
}

// Hijri month names
export const HIJRI_MONTHS = [
  { arabic: 'المحرم', dari: 'محرم', pashto: 'محرم', english: 'Muharram', turkish: 'Muharrem' },
  { arabic: 'صفر', dari: 'صفر', pashto: 'صفر', english: 'Safar', turkish: 'Safer' },
  { arabic: 'ربيع الأول', dari: 'ربیع‌الاول', pashto: 'ربیع الاول', english: 'Rabi al-Awwal', turkish: 'Rebiülevvel' },
  { arabic: 'ربيع الثاني', dari: 'ربیع‌الثانی', pashto: 'ربیع الثاني', english: 'Rabi al-Thani', turkish: 'Rebiülahir' },
  { arabic: 'جمادى الأولى', dari: 'جمادی‌الاول', pashto: 'جمادی الاولی', english: 'Jumada al-Awwal', turkish: 'Cemaziyelevvel' },
  { arabic: 'جمادى الثانية', dari: 'جمادی‌الثانی', pashto: 'جمادی الثانیه', english: 'Jumada al-Thani', turkish: 'Cemaziyelahir' },
  { arabic: 'رجب', dari: 'رجب', pashto: 'رجب', english: 'Rajab', turkish: 'Recep' },
  { arabic: 'شعبان', dari: 'شعبان', pashto: 'شعبان', english: 'Shaban', turkish: 'Şaban' },
  { arabic: 'رمضان', dari: 'رمضان', pashto: 'رمضان', english: 'Ramadan', turkish: 'Ramazan' },
  { arabic: 'شوال', dari: 'شوال', pashto: 'شوال', english: 'Shawwal', turkish: 'Şevval' },
  { arabic: 'ذو القعدة', dari: 'ذوالقعده', pashto: 'ذوالقعده', english: 'Dhul Qadah', turkish: 'Zilkade' },
  { arabic: 'ذو الحجة', dari: 'ذوالحجه', pashto: 'ذوالحجه', english: 'Dhul Hijjah', turkish: 'Zilhicce' },
];

// Special Islamic days
export interface SpecialDay {
  month: number;
  day: number;
  nameArabic: string;
  nameDari: string;
  namePashto: string;
  nameEnglish: string;
  /** English description; `descriptionEnglish` is an alias used by content lookup. */
  description: string;
  descriptionDari: string;
  descriptionPashto: string;
  worship: string[];
  worshipDari: string[];
  worshipPashto: string[];
  isFasting?: boolean;
  isEid?: boolean;
}

export const SPECIAL_DAYS: SpecialDay[] = [
  // Muharram
  {
    month: 1,
    day: 1,
    nameArabic: 'رأس السنة الهجرية',
    nameDari: 'سال نو هجری',
    namePashto: 'هجري نوی کال',
    nameEnglish: 'Islamic New Year',
    description: 'Islamic New Year',
    descriptionDari: 'آغاز سال نو قمری هجری',
    descriptionPashto: 'د هجري قمري کال پيل',
    worship: ['Reflection', 'Dua', 'Good intentions'],
    worshipDari: ['تفکر', 'دعا', 'نیت نیک'],
    worshipPashto: ['فکر', 'دعا', 'ښه نیت'],
  },
  {
    month: 1,
    day: 9,
    nameArabic: 'تاسوعاء',
    nameDari: 'تاسوعا',
    namePashto: 'تاسوعا',
    nameEnglish: 'Tasu‘a',
    description: 'Day before Ashura',
    descriptionDari: 'روز قبل از عاشورا - مستحب است روزه گرفته شود',
    descriptionPashto: 'د عاشورا نه مخکې ورځ - روژه مستحب ده',
    worship: ['Fasting', 'Remembrance'],
    worshipDari: ['روزه', 'یادآوری'],
    worshipPashto: ['روژه', 'یادونه'],
    isFasting: true,
  },
  {
    month: 1,
    day: 10,
    nameArabic: 'عاشوراء',
    nameDari: 'عاشورا',
    namePashto: 'عاشورا',
    nameEnglish: 'Ashura',
    description: 'Day of Ashura - Highly recommended to fast',
    descriptionDari: 'روز عاشورا - روزه در این روز بسیار مستحب است',
    descriptionPashto: 'د عاشورا ورځ - پدې ورځ روژه ډیره مستحبه ده',
    worship: ['Fasting', 'Dua', 'Charity', 'Remembrance of Prophets'],
    worshipDari: ['روزه', 'دعا', 'صدقه', 'یادآوری انبیا'],
    worshipPashto: ['روژه', 'دعا', 'صدقه', 'د پیغمبرانو یادونه'],
    isFasting: true,
  },
  // Rabi al-Awwal
  {
    month: 3,
    day: 12,
    nameArabic: 'مولد النبي ﷺ',
    nameDari: 'میلاد النبی ﷺ',
    namePashto: 'د پیغمبر ﷺ زیږیدنه',
    nameEnglish: 'Mawlid an-Nabi ﷺ',
    description: 'Birth of Prophet Muhammad ﷺ',
    descriptionDari: 'ولادت حضرت محمد مصطفی ﷺ',
    descriptionPashto: 'د حضرت محمد مصطفی ﷺ زیږیدنه',
    worship: ['Salawat', 'Seerah study', 'Charity'],
    worshipDari: ['صلوات', 'مطالعه سیره', 'صدقه'],
    worshipPashto: ['صلوات', 'د سیرت مطالعه', 'صدقه'],
  },
  // Rajab
  {
    month: 7,
    day: 27,
    nameArabic: 'ليلة الإسراء والمعراج',
    nameDari: 'شب اسراء و معراج',
    namePashto: 'د اسراء او معراج شپه',
    nameEnglish: 'Laylat al-Isra wal-Mi‘raj',
    description: 'Night Journey and Ascension',
    descriptionDari: 'شب سفر معجزه‌آمیز پیامبر ﷺ',
    descriptionPashto: 'د پیغمبر ﷺ معجزه سفر شپه',
    worship: ['Night prayer', 'Quran recitation', 'Dua'],
    worshipDari: ['نماز شب', 'تلاوت قرآن', 'دعا'],
    worshipPashto: ['د شپې لمونځ', 'د قرآن تلاوت', 'دعا'],
  },
  // Shaban
  {
    month: 8,
    day: 15,
    nameArabic: 'ليلة النصف من شعبان',
    nameDari: 'شب نیمه شعبان',
    namePashto: 'د شعبان نیمایي شپه',
    nameEnglish: 'Laylat al-Bara’ah',
    description: 'Middle of Shaban - Night of forgiveness',
    descriptionDari: 'شب بخشش و رحمت الهی',
    descriptionPashto: 'د بخښنې او رحمت شپه',
    worship: ['Night prayer', 'Seeking forgiveness', 'Dua', 'Fasting next day'],
    worshipDari: ['نماز شب', 'استغفار', 'دعا', 'روزه فردا'],
    worshipPashto: ['د شپې لمونځ', 'استغفار', 'دعا', 'سبا روژه'],
    isFasting: true,
  },
  // Ramadan
  {
    month: 9,
    day: 1,
    nameArabic: 'رمضان مبارك',
    nameDari: 'رمضان مبارک',
    namePashto: 'رمضان مبارک',
    nameEnglish: 'Ramadan Mubarak',
    description: 'Welcome to the blessed month of Ramadan — fasting, Tarawih, Quran, and mercy.',
    descriptionDari: 'ورود به ماه مبارک رمضان؛ ماه روزه، تراویح، قرآن و رحمت.',
    descriptionPashto: 'د رمضان مبارک میاشت ته ښه راغلاست؛ د روژې، تراویح، قرآن او رحمت میاشت.',
    worship: ['Fasting', 'Tarawih', 'Quran', 'Charity', 'Seeking forgiveness'],
    worshipDari: ['روزه', 'تراویح', 'قرآن', 'صدقه', 'استغفار'],
    worshipPashto: ['روژه', 'تراویح', 'قرآن', 'صدقه', 'استغفار'],
    isFasting: true,
  },
  {
    month: 9,
    day: 21,
    nameArabic: 'ليالي القدر',
    nameDari: 'شب‌های قدر (احتمالی)',
    namePashto: 'د قدر شپې (احتمالي)',
    nameEnglish: 'Laylat al-Qadr (possible nights)',
    description: 'Possible Laylat al-Qadr (odd nights)',
    descriptionDari: 'شب‌های فرد آخر رمضان - احتمال شب قدر',
    descriptionPashto: 'د رمضان وروستۍ طاق شپې - د قدر شپې احتمال',
    worship: ['Night prayer all night', 'Quran', 'Dua', 'Itikaf'],
    worshipDari: ['شب‌زنده‌داری', 'تلاوت قرآن', 'دعا', 'اعتکاف'],
    worshipPashto: ['ټوله شپه لمونځ', 'د قرآن تلاوت', 'دعا', 'اعتکاف'],
  },
  {
    month: 9,
    day: 27,
    nameArabic: 'ليلة القدر المحتملة',
    nameDari: 'شب قدر (احتمال بیشتر)',
    namePashto: 'د قدر شپه (ډیر احتمال)',
    nameEnglish: 'Laylat al-Qadr (most likely)',
    description: 'Most likely Laylat al-Qadr',
    descriptionDari: 'شب قدر - شبی که از هزار ماه بهتر است',
    descriptionPashto: 'د قدر شپه - له زره میاشتو نه غوره',
    worship: ['All night worship', 'Quran completion', 'Dua: اللهم إنك عفو...', 'Itikaf'],
    worshipDari: ['شب‌زنده‌داری کامل', 'ختم قرآن', 'دعای شب قدر', 'اعتکاف'],
    worshipPashto: ['بشپړه شپه عبادت', 'د قرآن ختم', 'د قدر دعا', 'اعتکاف'],
  },
  // Shawwal
  {
    month: 10,
    day: 1,
    nameArabic: 'عيد الفطر',
    nameDari: 'عید فطر',
    namePashto: 'کوچنی اختر',
    nameEnglish: 'Eid al-Fitr',
    description: 'Eid al-Fitr - Festival of Breaking Fast',
    descriptionDari: 'عید سعید فطر - جشن پایان رمضان',
    descriptionPashto: 'کوچنی اختر - د روژې د پای اختر',
    worship: ['Eid prayer', 'Takbirat', 'Charity (Zakat al-Fitr)', 'Family gathering'],
    worshipDari: ['نماز عید', 'تکبیر', 'فطریه', 'دیدار خانواده'],
    worshipPashto: ['د اختر لمونځ', 'تکبیر', 'فطره', 'د کورنۍ لیدنه'],
    isEid: true,
  },
  // Dhul Hijjah
  {
    month: 12,
    day: 9,
    nameArabic: 'يوم عرفة',
    nameDari: 'روز عرفه',
    namePashto: 'د عرفې ورځ',
    nameEnglish: 'Day of Arafah',
    description: 'Day of Arafah - Best day for fasting',
    descriptionDari: 'روز عرفه - بهترین روز برای روزه غیر از رمضان',
    descriptionPashto: 'د عرفې ورځ - تر رمضان وروسته د روژې غوره ورځ',
    worship: ['Fasting', 'Dua', 'Dhikr', 'Talbiyah'],
    worshipDari: ['روزه', 'دعا', 'ذکر', 'تلبیه'],
    worshipPashto: ['روژه', 'دعا', 'ذکر', 'تلبیه'],
    isFasting: true,
  },
  {
    month: 12,
    day: 10,
    nameArabic: 'عيد الأضحى',
    nameDari: 'عید قربان',
    namePashto: 'لوی اختر',
    nameEnglish: 'Eid al-Adha',
    description: 'Eid al-Adha - Festival of Sacrifice',
    descriptionDari: 'عید سعید قربان',
    descriptionPashto: 'لوی اختر - د قربانۍ اختر',
    worship: ['Eid prayer', 'Takbirat', 'Sacrifice (Qurbani)', 'Family gathering'],
    worshipDari: ['نماز عید', 'تکبیر', 'قربانی', 'دیدار خانواده'],
    worshipPashto: ['د اختر لمونځ', 'تکبیر', 'قرباني', 'د کورنۍ لیدنه'],
    isEid: true,
  },
  {
    month: 12,
    day: 11,
    nameArabic: 'أيام التشريق',
    nameDari: 'ایام تشریق',
    namePashto: 'د تشریق ورځې',
    nameEnglish: 'Days of Tashreeq',
    description: 'Days of Tashreeq (11-13 Dhul Hijjah)',
    descriptionDari: 'ایام تشریق - روزه در این روزها حرام است',
    descriptionPashto: 'د تشریق ورځې - پدې ورځو روژه حرام ده',
    worship: ['Takbirat after prayers', 'Eating & Drinking', 'Dhikr'],
    worshipDari: ['تکبیر بعد از نمازها', 'خوردن و نوشیدن', 'ذکر'],
    worshipPashto: ['د لمونځ وروسته تکبیر', 'خوړل او څښل', 'ذکر'],
  },
];

const GREGORIAN_TO_HIJRI_CACHE = new Map<string, HijriDate>();
const HIJRI_TO_GREGORIAN_CACHE = new Map<string, number | null>();
const HIJRI_MONTH_LENGTH_CACHE = new Map<string, number>();
const HIJRI_MONTH_START_CACHE = new Map<string, number | null>();
const AVERAGE_HIJRI_MONTH_DAYS = 29.530588;
let islamicUmalquraFormatter: Intl.DateTimeFormat | null = null;

interface HijriCorrectionRange {
  startGregorian: string;
  endGregorian?: string;
  shiftDays: number;
}

// These fallback bridges keep the calculated dates consecutive at the edges
// of the explicitly verified Afghan windows. They do not make those days
// "officially verified" for occasion-specific Hadith selection.
const AFGHAN_HIJRI_CORRECTIONS: HijriCorrectionRange[] = [
  { startGregorian: '2026-01-20', endGregorian: '2026-02-17', shiftDays: 2 },
  { startGregorian: '2026-04-18', endGregorian: '2026-05-17', shiftDays: 2 },
  { startGregorian: '2026-06-27', endGregorian: '2026-09-12', shiftDays: 1 },
  // User-confirmed Afghan calendar anchor: 2026-11-26 is 15 Jumada al-Thani
  // 1448. Start the one-day adjustment at the local month opening so the
  // fallback dates remain continuous before and after the anchor.
  { startGregorian: '2026-11-12', shiftDays: 1 },
];

// The user-confirmed 2026-09-23 Rabi al-Thani 10 anchor, combined with the
// verified 1448 Muharram 1 date, requires Rabi al-Awwal 30 on this date to
// keep the intervening local Hijri sequence continuous. This is a correction,
// not an official-date assertion.
const AFGHAN_HIJRI_DATE_CORRECTIONS = [
  { dateKey: '2026-09-13', hijriYear: 1448, hijriMonth: 3, hijriDay: 30 },
] as const;

function compareDateKeys(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function getHijriMonthKey(hijriYear: number, hijriMonth: number): string {
  return `${hijriYear}-${hijriMonth}`;
}

function getPreviousHijriMonth(hijriYear: number, hijriMonth: number) {
  if (hijriMonth > 1) {
    return { year: hijriYear, month: hijriMonth - 1 };
  }

  return { year: hijriYear - 1, month: 12 };
}

function getNextHijriMonthInfo(hijriYear: number, hijriMonth: number) {
  if (hijriMonth < 12) {
    return { year: hijriYear, month: hijriMonth + 1 };
  }

  return { year: hijriYear + 1, month: 1 };
}

function getHijriCorrectionShift(date: Date): number {
  const dateKey = getKabulDateKey(date);
  const range = AFGHAN_HIJRI_CORRECTIONS.find((entry) => {
    if (compareDateKeys(dateKey, entry.startGregorian) < 0) return false;
    if (!entry.endGregorian) return true;
    return compareDateKeys(dateKey, entry.endGregorian) <= 0;
  });
  return (range?.shiftDays ?? 0) + AFGHAN_HIJRI_DEFAULT_SHIFT;
}

export function invalidateIslamicCalendarCaches(): void {
  GREGORIAN_TO_HIJRI_CACHE.clear();
  HIJRI_TO_GREGORIAN_CACHE.clear();
  HIJRI_MONTH_LENGTH_CACHE.clear();
  HIJRI_MONTH_START_CACHE.clear();
}

function buildHijriDate(hijriYear: number, hijriMonth: number, hijriDay: number): HijriDate {
  const monthInfo = HIJRI_MONTHS[hijriMonth - 1];

  return {
    year: hijriYear,
    month: hijriMonth,
    day: hijriDay,
    monthName: monthInfo.english,
    monthNameArabic: monthInfo.arabic,
    monthNameDari: monthInfo.dari,
    monthNamePashto: monthInfo.pashto,
  };
}

function isExactHijriMatch(
  resolved: HijriDate,
  hijriYear: number,
  hijriMonth: number,
  hijriDay: number
): boolean {
  return (
    resolved.year === hijriYear &&
    resolved.month === hijriMonth &&
    resolved.day === hijriDay
  );
}

function collectHijriMatches(
  center: Date,
  searchRadius: number,
  hijriYear: number,
  hijriMonth: number,
  hijriDay: number
): Date[] {
  const matches: Date[] = [];

  for (let offset = -searchRadius; offset <= searchRadius; offset++) {
    const candidate = addDaysToKabulDate(center, offset);
    const resolved = gregorianToHijri(candidate);
    if (isExactHijriMatch(resolved, hijriYear, hijriMonth, hijriDay)) {
      matches.push(candidate);
    }
  }

  return matches;
}

function pickBestHijriMatch(
  matches: Date[],
  hijriYear: number,
  hijriMonth: number,
  hijriDay: number
): Date | null {
  if (matches.length === 0) {
    return null;
  }

  matches.sort((left, right) => {
    const scoreDifference =
      scoreHijriCandidate(right, hijriYear, hijriMonth, hijriDay) -
      scoreHijriCandidate(left, hijriYear, hijriMonth, hijriDay);

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    return getKabulEpochDay(right) - getKabulEpochDay(left);
  });

  return matches[0];
}

function estimateHijriMonthStart(hijriYear: number, hijriMonth: number): Date {
  const today = getKabulNoon(new Date());
  const todayHijri = gregorianToHijri(today);
  const monthDelta =
    (hijriYear - todayHijri.year) * 12 + (hijriMonth - todayHijri.month);
  const dayOffsetEstimate = Math.round(monthDelta * AVERAGE_HIJRI_MONTH_DAYS) - (todayHijri.day - 1);
  return addDaysToKabulDate(today, dayOffsetEstimate);
}

function resolveHijriMonthStart(hijriYear: number, hijriMonth: number): Date | null {
  const cacheKey = getHijriMonthKey(hijriYear, hijriMonth);
  if (HIJRI_MONTH_START_CACHE.has(cacheKey)) {
    const cached = HIJRI_MONTH_START_CACHE.get(cacheKey);
    return typeof cached === 'number' ? new Date(cached) : null;
  }

  const tryResolveAround = (center: Date, radius: number): Date | null => {
    const match = pickBestHijriMatch(
      collectHijriMatches(center, radius, hijriYear, hijriMonth, 1),
      hijriYear,
      hijriMonth,
      1
    );
    return match ? getKabulNoon(match) : null;
  };

  const previousMonth = getPreviousHijriMonth(hijriYear, hijriMonth);
  const previousCached = HIJRI_MONTH_START_CACHE.get(
    getHijriMonthKey(previousMonth.year, previousMonth.month)
  );
  if (typeof previousCached === 'number') {
    const previousStart = new Date(previousCached);
    const from29 = tryResolveAround(addDaysToKabulDate(previousStart, 29), 2);
    if (from29) {
      HIJRI_MONTH_START_CACHE.set(cacheKey, from29.getTime());
      return from29;
    }

    const from30 = tryResolveAround(addDaysToKabulDate(previousStart, 30), 2);
    if (from30) {
      HIJRI_MONTH_START_CACHE.set(cacheKey, from30.getTime());
      return from30;
    }
  }

  const nextMonth = getNextHijriMonthInfo(hijriYear, hijriMonth);
  const nextCached = HIJRI_MONTH_START_CACHE.get(getHijriMonthKey(nextMonth.year, nextMonth.month));
  if (typeof nextCached === 'number') {
    const nextStart = new Date(nextCached);
    const from29 = tryResolveAround(addDaysToKabulDate(nextStart, -29), 2);
    if (from29) {
      HIJRI_MONTH_START_CACHE.set(cacheKey, from29.getTime());
      return from29;
    }

    const from30 = tryResolveAround(addDaysToKabulDate(nextStart, -30), 2);
    if (from30) {
      HIJRI_MONTH_START_CACHE.set(cacheKey, from30.getTime());
      return from30;
    }
  }

  const estimatedStart = tryResolveAround(estimateHijriMonthStart(hijriYear, hijriMonth), 8);
  if (estimatedStart) {
    HIJRI_MONTH_START_CACHE.set(cacheKey, estimatedStart.getTime());
    return estimatedStart;
  }

  const fallbackCenter = getKabulNoon(new Date());
  const fallback = pickBestHijriMatch(
    collectHijriMatches(fallbackCenter, 60, hijriYear, hijriMonth, 1),
    hijriYear,
    hijriMonth,
    1
  );

  if (!fallback) {
    HIJRI_MONTH_START_CACHE.set(cacheKey, null);
    return null;
  }

  const resolved = getKabulNoon(fallback);
  HIJRI_MONTH_START_CACHE.set(cacheKey, resolved.getTime());
  return resolved;
}

function gregorianToHijriFallback(date: Date): HijriDate {
  const gregorianDate = new Date(date);
  const gregorianYear = gregorianDate.getFullYear();
  const gregorianMonth = gregorianDate.getMonth();
  const gregorianDay = gregorianDate.getDate();

  // Julian Day Number
  const a = Math.floor((14 - (gregorianMonth + 1)) / 12);
  const y = gregorianYear + 4800 - a;
  const m = (gregorianMonth + 1) + 12 * a - 3;
  
  const jd = gregorianDay + Math.floor((153 * m + 2) / 5) + 365 * y + 
             Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;

  // Convert JD to Hijri
  const l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const lPrime = l - 10631 * n + 354;
  const j = Math.floor((10985 - lPrime) / 5316) * Math.floor((50 * lPrime) / 17719) +
            Math.floor(lPrime / 5670) * Math.floor((43 * lPrime) / 15238);
  const lDoublePrime = lPrime - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
                       Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  
  const hijriMonth = Math.floor((24 * lDoublePrime) / 709);
  const hijriDay = lDoublePrime - Math.floor((709 * hijriMonth) / 24);
  const hijriYear = 30 * n + j - 30;

  return buildHijriDate(hijriYear, hijriMonth, hijriDay);
}

function gregorianToBaseHijri(date: Date): HijriDate {
  try {
    if (!islamicUmalquraFormatter) {
      islamicUmalquraFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        timeZone: KABUL_TIME_ZONE,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      });
    }
    const parts = islamicUmalquraFormatter.formatToParts(date);
    const lookup = (type: string) => parts.find((part) => part.type === type)?.value;
    const year = Number.parseInt(lookup('year') || '', 10);
    const month = Number.parseInt(lookup('month') || '', 10);
    const day = Number.parseInt(lookup('day') || '', 10);

    if (
      Number.isFinite(year) &&
      Number.isFinite(month) &&
      Number.isFinite(day) &&
      month >= 1 &&
      month <= 12
    ) {
      return buildHijriDate(year, month, day);
    }
  } catch {
    // Fall through to arithmetic fallback below.
  }

  return gregorianToHijriFallback(date);
}

function cloneHijriDate(hijri: HijriDate): HijriDate {
  return { ...hijri };
}

// Convert Gregorian to Hijri with Afghanistan-local correction policy.
export function gregorianToHijri(date: Date): HijriDate {
  const kabulDate = getKabulNoon(date);
  const cacheKey = getKabulDateKey(kabulDate);
  const cached = GREGORIAN_TO_HIJRI_CACHE.get(cacheKey);
  if (cached) {
    return cloneHijriDate(cached);
  }

  const verified = getVerifiedAfghanistanHijriDate(cacheKey);
  let resolved: HijriDate;
  if (verified) {
    resolved = buildHijriDate(verified.hijri.year, verified.hijri.month, verified.hijri.day);
  } else {
    const dateCorrection = AFGHAN_HIJRI_DATE_CORRECTIONS.find((entry) => entry.dateKey === cacheKey);
    if (dateCorrection) {
      resolved = buildHijriDate(dateCorrection.hijriYear, dateCorrection.hijriMonth, dateCorrection.hijriDay);
    } else {
      const shiftDays = getHijriCorrectionShift(kabulDate);
      const sourceDate = shiftDays === 0 ? kabulDate : addDaysToKabulDate(kabulDate, shiftDays);
      resolved = gregorianToBaseHijri(sourceDate);
    }
  }
  GREGORIAN_TO_HIJRI_CACHE.set(cacheKey, resolved);
  return cloneHijriDate(resolved);
}

// Check if today is a special day
export function getSpecialDayInfo(hijriDate: HijriDate): SpecialDay | null {
  return SPECIAL_DAYS.find(
    (day) => day.month === hijriDate.month && day.day === hijriDate.day
  ) || null;
}

// Get upcoming special days
export function getUpcomingSpecialDays(hijriDate: HijriDate, count: number = 5): SpecialDay[] {
  const upcoming: SpecialDay[] = [];
  let currentMonth = hijriDate.month;
  let currentDay = hijriDate.day;

  for (const day of SPECIAL_DAYS) {
    if (day.month > currentMonth || (day.month === currentMonth && day.day >= currentDay)) {
      upcoming.push(day);
      if (upcoming.length >= count) break;
    }
  }

  // If not enough, wrap around to next year
  if (upcoming.length < count) {
    for (const day of SPECIAL_DAYS) {
      if (!upcoming.includes(day)) {
        upcoming.push(day);
        if (upcoming.length >= count) break;
      }
    }
  }

  return upcoming;
}

/** Returns the first special day strictly after the given Hijri date (for next-event reminder). */
export function getNextSpecialDay(hijriDate: HijriDate): SpecialDay | null {
  for (const day of SPECIAL_DAYS) {
    if (day.month > hijriDate.month || (day.month === hijriDate.month && day.day > hijriDate.day)) {
      return day;
    }
  }
  return SPECIAL_DAYS[0] ?? null; // wrap to next year
}

// Check if today is a recommended fasting day
export function isFastingDay(date: Date): {
  isFasting: boolean;
  reason?: string;
  reasonDari?: string;
  reasonPashto?: string;
  reasonEnglish?: string;
  reasonArabic?: string;
  reasonTurkish?: string;
} {
  const offset = getUserHijriOffsetDays();
  const hijri = gregorianToHijri(offset === 0 ? date : addDaysToKabulDate(date, offset));
  const dayOfWeek = getKabulWeekdayIndex(date); // 0 = Sunday, 1 = Monday, 4 = Thursday

  // Check special days
  const specialDay = getSpecialDayInfo(hijri);
  if (specialDay?.isFasting) {
    return {
      isFasting: true,
      reason: specialDay.nameEnglish,
      reasonDari: specialDay.nameDari,
      reasonPashto: specialDay.namePashto,
      reasonEnglish: specialDay.nameEnglish,
      reasonArabic: specialDay.nameArabic,
      reasonTurkish: specialDay.nameEnglish,
    };
  }

  // Monday & Thursday
  if (dayOfWeek === 1 || dayOfWeek === 4) {
    return {
      isFasting: true,
      reason: dayOfWeek === 1 ? 'Monday Sunnah Fast' : 'Thursday Sunnah Fast',
      reasonDari: dayOfWeek === 1 ? 'روزه سنت دوشنبه' : 'روزه سنت پنجشنبه',
      reasonPashto: dayOfWeek === 1 ? 'د دوشنبې سنت روژه' : 'د پنجشنبې سنت روژه',
      reasonEnglish: dayOfWeek === 1 ? 'Monday Sunnah fast' : 'Thursday Sunnah fast',
      reasonArabic: dayOfWeek === 1 ? 'صوم الإثنين سنة' : 'صوم الخميس سنة',
      reasonTurkish: dayOfWeek === 1 ? 'Pazartesi sünnet orucu' : 'Perşembe sünnet orucu',
    };
  }

  // Ayyam al-Beed (13, 14, 15 of each Hijri month)
  if (hijri.day >= 13 && hijri.day <= 15) {
    return {
      isFasting: true,
      reason: 'Ayyam al-Beed (White Days)',
      reasonDari: 'ایام البیض (روزهای سفید)',
      reasonPashto: 'ایام البیض (سپینې ورځې)',
      reasonEnglish: 'Ayyam al-Beed (White Days)',
      reasonArabic: 'أيام البيض',
      reasonTurkish: 'Eyyâm-ı bîz',
    };
  }

  return { isFasting: false };
}

// Format Hijri date
export function hijriMonthName(hijri: HijriDate, language: 'arabic' | AppLanguage): string {
  if (language === 'arabic') return hijri.monthNameArabic;
  if (language === 'pashto') return hijri.monthNamePashto;
  if (language === 'turkish') return HIJRI_MONTHS[hijri.month - 1]?.turkish || hijri.monthName;
  if (language === 'english') return hijri.monthName;
  return hijri.monthNameDari;
}

export function formatHijriDate(hijri: HijriDate, language: 'arabic' | AppLanguage = 'dari'): string {
  return `${hijri.day} ${hijriMonthName(hijri, language)} ${hijri.year}`;
}

function getPreviousHijriExpectation(hijriYear: number, hijriMonth: number, hijriDay: number) {
  if (hijriDay > 1) {
    return { year: hijriYear, month: hijriMonth, day: hijriDay - 1 };
  }

  if (hijriMonth > 1) {
    return { year: hijriYear, month: hijriMonth - 1, day: 29 };
  }

  return { year: hijriYear - 1, month: 12, day: 29 };
}

function getNextHijriExpectation(hijriYear: number, hijriMonth: number, hijriDay: number) {
  if (hijriDay < 29) {
    return { year: hijriYear, month: hijriMonth, day: hijriDay + 1 };
  }

  if (hijriMonth < 12) {
    return { year: hijriYear, month: hijriMonth + 1, day: 1 };
  }

  return { year: hijriYear + 1, month: 1, day: 1 };
}

function matchesHijriExpectation(
  candidate: HijriDate,
  expected: { year: number; month: number; day: number },
): boolean {
  if (candidate.year !== expected.year || candidate.month !== expected.month) {
    return false;
  }

  if (candidate.day === expected.day) {
    return true;
  }

  // Month boundaries can legitimately land on 29 or 30 depending on moon sighting.
  if (expected.day === 29 && candidate.day === 30) {
    return true;
  }

  return false;
}

function scoreHijriCandidate(candidate: Date, hijriYear: number, hijriMonth: number, hijriDay: number): number {
  let score = 0;
  const previousExpected = getPreviousHijriExpectation(hijriYear, hijriMonth, hijriDay);
  const nextExpected = getNextHijriExpectation(hijriYear, hijriMonth, hijriDay);
  const previousActual = gregorianToHijri(addDaysToKabulDate(candidate, -1));
  const nextActual = gregorianToHijri(addDaysToKabulDate(candidate, 1));

  if (matchesHijriExpectation(previousActual, previousExpected)) {
    score += 2;
  }

  if (matchesHijriExpectation(nextActual, nextExpected)) {
    score += 3;
  }

  return score;
}

/**
 * Convert Hijri date to Gregorian date.
 * Uses linear search: iterates through Gregorian dates and matches via gregorianToHijri.
 * When Afghanistan-local corrections create duplicate matches, prefer the candidate whose
 * adjacent days continue the local Hijri sequence correctly.
 */
export function hijriToGregorian(hijriYear: number, hijriMonth: number, hijriDay: number): Date | null {
  const cacheKey = `${hijriYear}-${hijriMonth}-${hijriDay}`;
  const verifiedDate = getVerifiedAfghanistanGregorianDate(hijriYear, hijriMonth, hijriDay);
  if (verifiedDate) {
    HIJRI_TO_GREGORIAN_CACHE.set(cacheKey, verifiedDate.getTime());
    return verifiedDate;
  }
  const correctedDate = AFGHAN_HIJRI_DATE_CORRECTIONS.find((entry) =>
    entry.hijriYear === hijriYear && entry.hijriMonth === hijriMonth && entry.hijriDay === hijriDay,
  );
  if (correctedDate) {
    const date = getKabulNoon(new Date(`${correctedDate.dateKey}T12:00:00+04:30`));
    HIJRI_TO_GREGORIAN_CACHE.set(cacheKey, date.getTime());
    return date;
  }

  if (HIJRI_TO_GREGORIAN_CACHE.has(cacheKey)) {
    const cached = HIJRI_TO_GREGORIAN_CACHE.get(cacheKey);
    if (cached === null) {
      return null;
    }
    if (typeof cached === 'number') {
      return new Date(cached);
    }
  }

  const monthStart = resolveHijriMonthStart(hijriYear, hijriMonth);
  if (!monthStart || hijriDay < 1) {
    HIJRI_TO_GREGORIAN_CACHE.set(cacheKey, null);
    return null;
  }

  const candidate = addDaysToKabulDate(monthStart, hijriDay - 1);
  const resolvedHijri = gregorianToHijri(candidate);
  if (!isExactHijriMatch(resolvedHijri, hijriYear, hijriMonth, hijriDay)) {
    HIJRI_TO_GREGORIAN_CACHE.set(cacheKey, null);
    return null;
  }

  HIJRI_TO_GREGORIAN_CACHE.set(cacheKey, candidate.getTime());
  return new Date(candidate);
}

export function getHijriMonthLength(hijriYear: number, hijriMonth: number): number {
  const cacheKey = `${hijriYear}-${hijriMonth}`;
  const cachedLength = HIJRI_MONTH_LENGTH_CACHE.get(cacheKey);
  if (typeof cachedLength === 'number') {
    return cachedLength;
  }

  const start = resolveHijriMonthStart(hijriYear, hijriMonth);
  if (!start) {
    return 30;
  }

  const nextMonth = getNextHijriMonthInfo(hijriYear, hijriMonth);
  const nextStart = resolveHijriMonthStart(nextMonth.year, nextMonth.month);
  if (!nextStart) {
    return 30;
  }

  const diff = getKabulEpochDay(nextStart) - getKabulEpochDay(start);
  const resolvedLength = diff >= 29 && diff <= 30 ? diff : 30;
  HIJRI_MONTH_LENGTH_CACHE.set(cacheKey, resolvedLength);
  return resolvedLength;
}
