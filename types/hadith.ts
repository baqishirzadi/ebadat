export type HadithSourceBook =
  | 'Bukhari'
  | 'Muslim'
  | 'Ahmad'
  | 'AbuDawud'
  | 'Tirmidhi'
  | 'Nasai'
  | 'IbnMajah';

export type HadithAuthenticityGrade = 'sahih' | 'hasan' | 'daif';

export const HADITH_SOURCE_BOOKS: readonly HadithSourceBook[] = [
  'Bukhari',
  'Muslim',
  'Ahmad',
  'AbuDawud',
  'Tirmidhi',
  'Nasai',
  'IbnMajah',
] as const;

export const HADITH_AUTHENTICITY_GRADES: readonly HadithAuthenticityGrade[] = [
  'sahih',
  'hasan',
  'daif',
] as const;

export type HadithSpecialDay =
  | 'ramadan_start'
  | 'ramadan'
  | 'laylat_al_qadr'
  | 'eid_al_fitr'
  | 'eid_al_adha'
  | 'first_10_dhul_hijjah'
  | 'arafah'
  | 'tashreeq'
  | 'hijri_new_year'
  | 'ashura';

export interface HadithHijriRange {
  month: number;
  day_start: number;
  day_end: number;
}

export interface Hadith {
  id: number;
  arabic_text: string;
  dari_translation: string;
  pashto_translation: string;
  /** English rendering for daily notifications, Jantari, and English UI. */
  english_translation: string;
  turkish_translation?: string;
  arabic_translation?: string;
  source_book: HadithSourceBook;
  source_number: string;
  is_muttafaq: boolean;
  authenticity_grade: HadithAuthenticityGrade;
  topics: string[];
  special_days?: HadithSpecialDay[];
  hijri_range?: HadithHijriRange;
  weekday_only?: 'friday';
  daily_index: number;
}

export type AhadithSection = 'daily' | 'muttafaq' | 'topics' | 'search';

export interface AhadithCalendarContext {
  gregorianDate: Date;
  epochDay: number;
  weekday: number;
  hijri: {
    year: number;
    month: number;
    day: number;
  };
  /** True only when Afghanistan's published Hijri calendar confirms this date. */
  hijriVerified?: boolean;
  specialDayKeys: HadithSpecialDay[];
  isFriday: boolean;
}

export type DailySelectionReason = 'special_days' | 'hijri_range' | 'weekday_only' | 'daily_index';

export interface DailyHadithSelection {
  hadith: Hadith;
  reason: DailySelectionReason;
  context: AhadithCalendarContext;
}

export interface AhadithNotificationPreferences {
  enabled: boolean;
  hour: number;
  minute: number;
}

export interface HadithEntryDTO extends Hadith {
  published?: boolean;
  published_at?: string | null;
  notification_sent?: boolean;
  notification_sent_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface HadithAdminPayload {
  arabic_text: string;
  dari_translation: string;
  pashto_translation: string;
  english_translation: string;
  source_book: HadithSourceBook;
  source_number: string;
  is_muttafaq: boolean;
  authenticity_grade: HadithAuthenticityGrade;
  topics: string[];
  special_days?: HadithSpecialDay[];
  hijri_range?: HadithHijriRange;
  weekday_only?: 'friday';
  daily_index?: number;
}
