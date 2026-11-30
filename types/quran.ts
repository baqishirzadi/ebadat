/**
 * Type definitions for Quran data structures
 */

export interface Ayah {
  number: number;          // Ayah number within surah (1-indexed)
  numberInQuran: number;   // Global ayah number (1-6236)
  text: string;            // Arabic Uthmani text
  page: number;            // Mushaf page number (1-604)
  juz: number;             // Juz number (1-30)
  hizb: number;            // Hizb quarter (1-240)
  sajda: boolean;          // Has sajda tilawat
}

export interface Translation {
  ayahNumber: number;
  text: string;
}

export interface SurahTranslations {
  dari: Translation[];
  pashto: Translation[];
  english: Translation[];
  turkish: Translation[];
  arabic: Translation[];
}

export interface Surah {
  number: number;                    // 1-114
  name: string;                      // Arabic name
  englishName: string;               // English transliteration
  englishNameTranslation: string;    // English meaning
  dariName: string;                  // Dari/Farsi name
  pashtoName: string;                // Pashto name
  turkishName?: string;
  arabicName?: string;
  ayahCount: number;                 // Number of ayahs
  revelationType: 'Meccan' | 'Medinan';
  startPage: number;                 // Starting Mushaf page
  ayahs: Ayah[];
  translations: SurahTranslations;
}

export interface QuranData {
  surahs: Surah[];
  totalAyahs: number;
  totalPages: number;
}

// Bookmark types
export interface Bookmark {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  page: number;
  timestamp: number;
  note?: string;
}

// Reading position
export interface ReadingPosition {
  surahNumber: number;
  ayahNumber: number;
  page: number;
  scrollPosition?: number;
  timestamp: number;
}

// View modes
export type ViewMode = 'mushaf' | 'scroll';
export type AppLanguage = 'dari' | 'pashto' | 'english' | 'turkish' | 'arabic';
/** 'both' predates English and still means Dari + Pashto side by side. */
export type TranslationLanguage = 'dari' | 'pashto' | 'english' | 'turkish' | 'arabic' | 'both' | 'none';
/** Primary Quran reader mode. `hifz15` is the fixed 15-line mushaf (legacy key: hifz16Line). */
export type QuranReadingMode = 'hifz15' | 'translation' | 'tafsir';
/** Offline/downloadable tafsir pack. */
export type TafsirSourceId = 'anwar' | 'mokhtasar-pashto';

// User preferences
export interface UserPreferences {
  appLanguage: AppLanguage;
  translationLanguageMode: 'follow_app' | 'manual';
  theme: import('../constants/theme').ThemeMode;
  quranFont: import('../constants/theme').QuranFontFamily;
  dariFont: import('../constants/theme').DariFontFamily;
  pashtoFont: import('../constants/theme').PashtoFontFamily;
  arabicFontSize: 'small' | 'medium' | 'large' | 'xlarge';
  translationFontSize: 'small' | 'medium' | 'large' | 'xlarge';
  /** One-time migration marker for the small translation size default. */
  translationDefaultsVersion: number;
  viewMode: ViewMode;
  /**
   * Active reader mode. Prefer this over `hifz16Line`.
   * Defaults to `hifz15`; never auto-migrates users onto `tafsir`.
   */
  quranReadingMode: QuranReadingMode;
  /** Qudratullah Indo-Pak 15-line mushaf (no translation). Kept in sync with `quranReadingMode === 'hifz15'`. */
  hifz16Line: boolean;
  /** Face used only by the fixed 15-line mushaf. Independent of `quranFont`. */
  hifzFont: import('../constants/theme').HifzFontFamily;
  /** Body size for the fixed 15-line mushaf. Independent of translation `arabicFontSize`. */
  hifzFontSize: 'small';
  /** One-time migration marker for the restored primary Hafiz reader. */
  hifz16DefaultVersion: number;
  showTranslation: TranslationLanguage;
  /**
   * Active tafsir pack while `quranReadingMode === 'tafsir'`.
   * When `tafsirSourceMode === 'follow_app'`, derived from app language;
   * when `'manual'`, kept as the user’s chosen pack.
   */
  tafsirSourceId: TafsirSourceId;
  /**
   * Like `translationLanguageMode`: follow UI language or keep a manual pick.
   */
  tafsirSourceMode: 'follow_app' | 'manual';
  autoPlayAudio: boolean;
  repeatAyah: boolean;
}

export interface TafsirPassage {
  type: 'passage';
  ayahStart: number;
  ayahEnd: number;
  paragraphs: string[];
}

export interface TafsirSurahData {
  surah: number;
  source: string;
  author: string;
  title: string;
  language: string;
  intro: string[];
  passages: TafsirPassage[];
}

export interface TafsirMeta {
  id: string;
  title: string;
  author: string;
  language: string;
  attribution: string;
  availableSurahs: number[];
}

// Audio state
export interface AudioState {
  isPlaying: boolean;
  currentSurah: number;
  currentAyah: number;
  isLoading: boolean;
  isDownloaded: boolean;
  progress: number;
  duration: number;
}

// Surah audio download status
export interface SurahAudioStatus {
  surahNumber: number;
  isDownloaded: boolean;
  downloadProgress: number;
  filePath?: string;
}

// Search result
export interface SearchResult {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  text: string;
  matchedText: string;
  matchedLanguage?: 'arabic' | 'dari' | 'pashto' | 'english' | 'turkish' | 'arabicMeaning';
  score?: number;
  snippet?: string;
  highlightRanges?: Array<{ start: number; end: number }>;
  translation?: {
    dari?: string;
    pashto?: string;
    english?: string;
    turkish?: string;
    arabic?: string;
  };
}
