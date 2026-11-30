/**
 * App-wide state management using React Context
 * Handles: Theme, Font, Bookmarks, Reading Position, Preferences
 */

import React, { createContext, useContext, useReducer, useEffect, useRef, useState, useCallback, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';
import { ThemeMode, QuranFontFamily, DariFontFamily, PashtoFontFamily, HifzFontFamily, Themes, ThemeColors, QuranFonts, DariFonts, HifzFonts, PashtoFonts, DEFAULT_PASHTO_FONT, resolveThemeMode } from '@/constants/theme';
import {
  Bookmark,
  ReadingPosition,
  UserPreferences,
  ViewMode,
  AppLanguage,
  TranslationLanguage,
  QuranReadingMode,
  TafsirSourceId,
} from '@/types/quran';
import { applyNativeLayoutDirection } from '@/utils/i18n/direction';
import { DEFAULT_APP_LANGUAGE, isAppLanguage, isRtlLanguage } from '@/utils/i18n/languages';
import { defaultTafsirSourceForLanguage, isTafsirSourceId } from '@/utils/tafsirCatalog';

// Storage keys
const STORAGE_KEYS = {
  PREFERENCES: '@ebadat/preferences',
  PASHTO_FONT_MIGRATION_VERSION: '@ebadat/pashto_font_migration_version',
  HIFZ16_DEFAULT_VERSION: '@ebadat/hifz16_default_version',
  BOOKMARKS: '@ebadat/bookmarks',
  LAST_POSITION: '@ebadat/last_position',
};

const PASHTO_FONT_MIGRATION_TARGET = 2;
const HIFZ16_DEFAULT_TARGET = 1;
const TRANSLATION_DEFAULTS_TARGET = 1;

const READING_MODES = new Set<QuranReadingMode>(['hifz15', 'translation', 'tafsir']);

function isQuranReadingMode(value: unknown): value is QuranReadingMode {
  return typeof value === 'string' && READING_MODES.has(value as QuranReadingMode);
}

function readingModeFromLegacyHifz(hifz16Line: boolean): QuranReadingMode {
  return hifz16Line ? 'hifz15' : 'translation';
}

function withReadingMode(preferences: UserPreferences, mode: QuranReadingMode): UserPreferences {
  return {
    ...preferences,
    quranReadingMode: mode,
    hifz16Line: mode === 'hifz15',
  };
}

/** Arabic UI keeps the mushaf text and does not add a second Arabic paraphrase. */
function followedQuranTranslation(language: AppLanguage): TranslationLanguage {
  return language === 'arabic' ? 'none' : language;
}

// Default preferences
const DEFAULT_PREFERENCES: UserPreferences = {
  appLanguage: 'dari',
  translationLanguageMode: 'follow_app',
  theme: 'light',
  quranFont: 'scheherazade',  // Uthmani Taha (عثمان طه) - default Quran font
  dariFont: 'vazirmatn',    // Modern Dari font
  pashtoFont: DEFAULT_PASHTO_FONT,
  arabicFontSize: 'small',
  translationFontSize: 'small',
  translationDefaultsVersion: TRANSLATION_DEFAULTS_TARGET,
  viewMode: 'scroll',
  quranReadingMode: 'hifz15',
  hifz16Line: true,
  hifzFont: 'indopak',
  hifzFontSize: 'small',
  hifz16DefaultVersion: HIFZ16_DEFAULT_TARGET,
  showTranslation: 'dari',
  tafsirSourceId: 'anwar',
  tafsirSourceMode: 'follow_app',
  autoPlayAudio: true,
  repeatAyah: false,
};

// Default reading position (Al-Fatiha, Ayah 1)
const DEFAULT_POSITION: ReadingPosition = {
  surahNumber: 1,
  ayahNumber: 1,
  page: 1,
  timestamp: Date.now(),
};

// App State
interface AppState {
  preferences: UserPreferences;
  bookmarks: Bookmark[];
  lastPosition: ReadingPosition;
  isLoading: boolean;
  isInitialized: boolean;
}

// Actions
type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'INITIALIZE'; payload: { preferences: UserPreferences; bookmarks: Bookmark[]; lastPosition: ReadingPosition } }
  | { type: 'SET_APP_LANGUAGE'; payload: AppLanguage }
  | { type: 'SET_THEME'; payload: ThemeMode }
  | { type: 'SET_FONT'; payload: QuranFontFamily }
  | { type: 'SET_DARI_FONT'; payload: DariFontFamily }
  | { type: 'SET_PASHTO_FONT'; payload: PashtoFontFamily }
  | { type: 'SET_ARABIC_FONT_SIZE'; payload: 'small' | 'medium' | 'large' | 'xlarge' }
  | { type: 'SET_TRANSLATION_FONT_SIZE'; payload: 'small' | 'medium' | 'large' | 'xlarge' }
  | { type: 'SET_VIEW_MODE'; payload: ViewMode }
  | { type: 'SET_QURAN_READING_MODE'; payload: QuranReadingMode }
  | { type: 'SET_HIFZ16_LINE'; payload: boolean }
  | { type: 'SET_HIFZ_FONT'; payload: HifzFontFamily }
  | { type: 'SET_HIFZ_FONT_SIZE'; payload: 'small' }
  | { type: 'SET_TRANSLATION_LANGUAGE'; payload: TranslationLanguage }
  | { type: 'SET_TAFSIR_SOURCE'; payload: TafsirSourceId }
  | { type: 'SET_AUTO_PLAY'; payload: boolean }
  | { type: 'SET_REPEAT_AYAH'; payload: boolean }
  | { type: 'ADD_BOOKMARK'; payload: Bookmark }
  | { type: 'REMOVE_BOOKMARK'; payload: string }
  | { type: 'UPDATE_POSITION'; payload: ReadingPosition };

// Reducer
function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    
    case 'INITIALIZE':
      return {
        ...state,
        preferences: action.payload.preferences,
        bookmarks: action.payload.bookmarks,
        lastPosition: action.payload.lastPosition,
        isLoading: false,
        isInitialized: true,
      };

    case 'SET_APP_LANGUAGE':
      return {
        ...state,
        preferences: {
          ...state.preferences,
          appLanguage: action.payload,
          ...(state.preferences.tafsirSourceMode === 'follow_app'
            ? { tafsirSourceId: defaultTafsirSourceForLanguage(action.payload) }
            : {}),
          ...(state.preferences.translationLanguageMode === 'follow_app'
            ? { showTranslation: followedQuranTranslation(action.payload) }
            : {}),
        },
      };
    
    case 'SET_THEME':
      return {
        ...state,
        preferences: { ...state.preferences, theme: action.payload },
      };
    
    case 'SET_FONT':
      return {
        ...state,
        preferences: { ...state.preferences, quranFont: action.payload },
      };
    
    case 'SET_DARI_FONT':
      return {
        ...state,
        preferences: { ...state.preferences, dariFont: action.payload },
      };
    
    case 'SET_PASHTO_FONT':
      return {
        ...state,
        preferences: { ...state.preferences, pashtoFont: action.payload },
      };
    
    case 'SET_ARABIC_FONT_SIZE':
      return {
        ...state,
        preferences: { ...state.preferences, arabicFontSize: action.payload },
      };
    
    case 'SET_TRANSLATION_FONT_SIZE':
      return {
        ...state,
        preferences: { ...state.preferences, translationFontSize: action.payload },
      };
    
    case 'SET_VIEW_MODE':
      return {
        ...state,
        preferences: { ...state.preferences, viewMode: action.payload },
      };

    case 'SET_QURAN_READING_MODE':
      return {
        ...state,
        preferences: withReadingMode(state.preferences, action.payload),
      };

    case 'SET_HIFZ16_LINE':
      return {
        ...state,
        preferences: withReadingMode(
          state.preferences,
          action.payload ? 'hifz15' : 'translation',
        ),
      };

    case 'SET_HIFZ_FONT':
      return {
        ...state,
        preferences: { ...state.preferences, hifzFont: action.payload },
      };
    case 'SET_HIFZ_FONT_SIZE':
      return {
        ...state,
        preferences: { ...state.preferences, hifzFontSize: action.payload },
      };
    
    case 'SET_TRANSLATION_LANGUAGE':
      return {
        ...state,
        preferences: {
          ...state.preferences,
          showTranslation: action.payload === 'arabic' ? 'none' : action.payload,
          translationLanguageMode: 'manual',
        },
      };

    case 'SET_TAFSIR_SOURCE':
      return {
        ...state,
        preferences: {
          ...state.preferences,
          tafsirSourceId: action.payload,
          tafsirSourceMode: 'manual',
        },
      };
    
    case 'SET_AUTO_PLAY':
      return {
        ...state,
        preferences: { ...state.preferences, autoPlayAudio: action.payload },
      };
    
    case 'SET_REPEAT_AYAH':
      return {
        ...state,
        preferences: { ...state.preferences, repeatAyah: action.payload },
      };
    
    case 'ADD_BOOKMARK':
      return {
        ...state,
        bookmarks: [...state.bookmarks, action.payload],
      };
    
    case 'REMOVE_BOOKMARK':
      return {
        ...state,
        bookmarks: state.bookmarks.filter((b) => b.id !== action.payload),
      };
    
    case 'UPDATE_POSITION':
      return {
        ...state,
        lastPosition: action.payload,
      };
    
    default:
      return state;
  }
}

// Initial state
const initialState: AppState = {
  preferences: DEFAULT_PREFERENCES,
  bookmarks: [],
  lastPosition: DEFAULT_POSITION,
  isLoading: true,
  isInitialized: false,
};

function isValidQuranFontFamily(value: unknown): value is QuranFontFamily {
  return typeof value === 'string' && value in QuranFonts;
}

function isValidDariFontFamily(value: unknown): value is DariFontFamily {
  return typeof value === 'string' && value in DariFonts;
}

function isValidHifzFontFamily(value: unknown): value is HifzFontFamily {
  return typeof value === 'string' && value in HifzFonts;
}

function isValidPashtoFontFamily(value: unknown): value is PashtoFontFamily {
  return typeof value === 'string' && value in PashtoFonts;
}

function isValidAppLanguage(value: unknown): value is AppLanguage {
  return isAppLanguage(value);
}

// Context type
interface AppContextType {
  state: AppState;
  theme: ThemeColors;
  themeMode: ThemeMode;
  /**
   * True when the language switch changed the layout direction. The React
   * tree already renders in the new direction; platform widgets (alerts,
   * pickers, caret placement) catch up on the next cold start.
   */
  layoutRestartPending: boolean;
  
  // Theme actions
  setTheme: (theme: ThemeMode) => void;
  setAppLanguage: (language: AppLanguage) => void;
  
  // Font actions
  setQuranFont: (font: QuranFontFamily) => void;
  setDariFont: (font: DariFontFamily) => void;
  setPashtoFont: (font: PashtoFontFamily) => void;
  setArabicFontSize: (size: 'small' | 'medium' | 'large' | 'xlarge') => void;
  setTranslationFontSize: (size: 'small' | 'medium' | 'large' | 'xlarge') => void;
  
  // View actions
  setViewMode: (mode: ViewMode) => void;
  setQuranReadingMode: (mode: QuranReadingMode) => void;
  setHifz16Line: (enabled: boolean) => void;
  setHifzFont: (font: HifzFontFamily) => void;
  setHifzFontSize: (size: 'small') => void;
  setTranslationLanguage: (lang: TranslationLanguage) => void;
  setTafsirSourceId: (sourceId: TafsirSourceId) => void;
  
  // Audio actions
  setAutoPlay: (enabled: boolean) => void;
  setRepeatAyah: (enabled: boolean) => void;
  
  // Bookmark actions
  addBookmark: (bookmark: Omit<Bookmark, 'id' | 'timestamp'>) => void;
  removeBookmark: (id: string) => void;
  isBookmarked: (surahNumber: number, ayahNumber: number) => boolean;
  getBookmark: (surahNumber: number, ayahNumber: number) => Bookmark | undefined;
  
  // Position actions
  updatePosition: (position: Omit<ReadingPosition, 'timestamp'>) => void;
}

// Create context
const AppContext = createContext<AppContextType | undefined>(undefined);
// Kept separate from the full app context so shared text can safely render in
// splash/error states before AppProvider has mounted.
const AppLanguageContext = createContext<AppLanguage>('dari');

// Provider component
export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const positionPersistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [layoutRestartPending, setLayoutRestartPending] = useState(false);
  // I18nManager.isRTL stays at the value from process start until a cold launch.
  const launchedRtlRef = useRef(I18nManager.isRTL);

  // Load persisted state on mount
  useEffect(() => {
    loadPersistedState();
  }, []);

  // Keep the platform layout direction in step with the chosen language.
  // React Native only reads I18nManager during startup, so writing it here
  // takes effect on the next launch while the style layer handles the
  // current session.
  useEffect(() => {
    if (!state.isInitialized) return;
    applyNativeLayoutDirection(state.preferences.appLanguage);
    setLayoutRestartPending(
      isRtlLanguage(state.preferences.appLanguage) !== launchedRtlRef.current,
    );
  }, [state.isInitialized, state.preferences.appLanguage]);

  // Persist preferences whenever they change
  useEffect(() => {
    if (state.isInitialized) {
      AsyncStorage.setItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(state.preferences));
    }
  }, [state.preferences, state.isInitialized]);

  // Persist bookmarks whenever they change
  useEffect(() => {
    if (state.isInitialized) {
      AsyncStorage.setItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(state.bookmarks));
    }
  }, [state.bookmarks, state.isInitialized]);

  // Persist last position whenever it changes
  useEffect(() => {
    if (!state.isInitialized) {
      return;
    }

    if (positionPersistTimeoutRef.current) {
      clearTimeout(positionPersistTimeoutRef.current);
    }

    positionPersistTimeoutRef.current = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEYS.LAST_POSITION, JSON.stringify(state.lastPosition));
    }, 250);

    return () => {
      if (positionPersistTimeoutRef.current) {
        clearTimeout(positionPersistTimeoutRef.current);
        positionPersistTimeoutRef.current = null;
      }
    };
  }, [state.lastPosition, state.isInitialized]);

  async function loadPersistedState() {
    try {
      const [prefsJson, pashtoFontMigrationVersionJson, hifz16DefaultVersionJson, bookmarksJson, positionJson] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.PREFERENCES),
        AsyncStorage.getItem(STORAGE_KEYS.PASHTO_FONT_MIGRATION_VERSION),
        AsyncStorage.getItem(STORAGE_KEYS.HIFZ16_DEFAULT_VERSION),
        AsyncStorage.getItem(STORAGE_KEYS.BOOKMARKS),
        AsyncStorage.getItem(STORAGE_KEYS.LAST_POSITION),
      ]);

      const storedPreferences = prefsJson ? JSON.parse(prefsJson) : null;
      const rawPreferences = storedPreferences
        ? { ...DEFAULT_PREFERENCES, ...storedPreferences }
        : DEFAULT_PREFERENCES;
      let preferences = rawPreferences;
      let preferencesNormalized = false;

      if (!storedPreferences) {
        preferences = {
          ...preferences,
          showTranslation: followedQuranTranslation(preferences.appLanguage),
          translationLanguageMode: 'follow_app',
        };
        preferencesNormalized = true;
      } else if (
        !storedPreferences ||
        !['follow_app', 'manual'].includes(storedPreferences.translationLanguageMode)
      ) {
        const legacyTranslationWasFollowing =
          preferences.showTranslation === preferences.appLanguage &&
          isAppLanguage(preferences.showTranslation);
        preferences = {
          ...preferences,
          translationLanguageMode: legacyTranslationWasFollowing ? 'follow_app' : 'manual',
        };
        preferencesNormalized = true;
      }

      if (!isValidQuranFontFamily(rawPreferences.quranFont)) {
        preferences = {
          ...preferences,
          quranFont: 'scheherazade',
        };
        preferencesNormalized = true;
      }

      if (!isValidAppLanguage(preferences.appLanguage)) {
        preferences = {
          ...preferences,
          appLanguage: DEFAULT_APP_LANGUAGE,
        };
        preferencesNormalized = true;
      }

      if (preferences.showTranslation === 'both' || preferences.showTranslation === 'arabic') {
        preferences = {
          ...preferences,
          showTranslation: followedQuranTranslation(
            isAppLanguage(preferences.appLanguage) ? preferences.appLanguage : 'dari',
          ),
          translationLanguageMode: 'follow_app',
        };
        preferencesNormalized = true;
      }

      // follow_app stays on the app language. A manual choice, including
      // "no translation", is kept. The retired "both" value was migrated above.
      if (
        preferences.translationLanguageMode !== 'manual' &&
        preferences.showTranslation !== 'none' &&
        isAppLanguage(preferences.appLanguage) &&
        preferences.showTranslation !== preferences.appLanguage
      ) {
        preferences = {
          ...preferences,
          showTranslation: followedQuranTranslation(preferences.appLanguage),
          translationLanguageMode: 'follow_app',
        };
        preferencesNormalized = true;
      }

      if (Number(storedPreferences?.translationDefaultsVersion || 0) < TRANSLATION_DEFAULTS_TARGET) {
        preferences = {
          ...preferences,
          translationFontSize: 'small',
          translationDefaultsVersion: TRANSLATION_DEFAULTS_TARGET,
        };
        preferencesNormalized = true;
      }

      if (typeof preferences.hifz16Line !== 'boolean') {
        preferences = {
          ...preferences,
          hifz16Line: true,
        };
        preferencesNormalized = true;
      }

      // Prefer the explicit three-way mode when present; otherwise derive from the
      // legacy boolean. Never invent `tafsir` for existing installs.
      if (!isQuranReadingMode(preferences.quranReadingMode)) {
        preferences = withReadingMode(
          preferences,
          readingModeFromLegacyHifz(preferences.hifz16Line !== false),
        );
        preferencesNormalized = true;
      } else if (preferences.hifz16Line !== (preferences.quranReadingMode === 'hifz15')) {
        preferences = withReadingMode(preferences, preferences.quranReadingMode);
        preferencesNormalized = true;
      }

      {
        const legacyManual = (preferences as UserPreferences & { tafsirSourceManual?: boolean }).tafsirSourceManual;
        const storedMode = (preferences as UserPreferences & { tafsirSourceMode?: string }).tafsirSourceMode;
        const modeValid = storedMode === 'follow_app' || storedMode === 'manual';
        const sourceValid = isTafsirSourceId(preferences.tafsirSourceId);
        let nextMode: 'follow_app' | 'manual' = modeValid
          ? storedMode
          : legacyManual === true
            ? 'manual'
            : 'follow_app';
        let nextSource = sourceValid
          ? preferences.tafsirSourceId
          : defaultTafsirSourceForLanguage(preferences.appLanguage);
        if (nextMode === 'follow_app') {
          nextSource = defaultTafsirSourceForLanguage(preferences.appLanguage);
        }
        if (
          preferences.tafsirSourceMode !== nextMode
          || preferences.tafsirSourceId !== nextSource
          || 'tafsirSourceManual' in (preferences as object)
        ) {
          const { tafsirSourceManual: _legacy, ...rest } = preferences as UserPreferences & {
            tafsirSourceManual?: boolean;
          };
          preferences = {
            ...rest,
            tafsirSourceId: nextSource,
            tafsirSourceMode: nextMode,
          };
          preferencesNormalized = true;
        }
      }

      if (!isValidDariFontFamily(preferences.dariFont)) {
        preferences = {
          ...preferences,
          dariFont: 'vazirmatn',
        };
        preferencesNormalized = true;
      }

      if (!isValidHifzFontFamily(preferences.hifzFont)) {
        preferences = {
          ...preferences,
          hifzFont: 'indopak',
        };
        preferencesNormalized = true;
      }

      if (preferences.hifzFontSize !== 'small') {
        // Only small fits the gold frame; medium/large/xlarge all collapse.
        preferences = {
          ...preferences,
          hifzFontSize: 'small',
        };
        preferencesNormalized = true;
      }

      // Restore the fixed 15-line Qudratullah mushaf for existing readers once. A later
      // switch to Translation is saved normally and is never overridden again.
      const hifz16DefaultVersion = Number(hifz16DefaultVersionJson || 0);
      const needsHifz16DefaultMigration =
        !Number.isFinite(hifz16DefaultVersion) || hifz16DefaultVersion < HIFZ16_DEFAULT_TARGET;
      if (needsHifz16DefaultMigration) {
        preferences = {
          ...withReadingMode(preferences, 'hifz15'),
          hifz16DefaultVersion: HIFZ16_DEFAULT_TARGET,
        };
        preferencesNormalized = true;
      } else if (preferences.hifz16DefaultVersion !== HIFZ16_DEFAULT_TARGET) {
        preferences = {
          ...preferences,
          hifz16DefaultVersion: HIFZ16_DEFAULT_TARGET,
        };
        preferencesNormalized = true;
      }

      // v2 retires the Vazirmatn and Nastaliq Pashto faces; only Amiri survives as a saved choice.
      const pashtoFontMigrationVersion = Number(pashtoFontMigrationVersionJson || 0);
      const needsPashtoFontMigration =
        !Number.isFinite(pashtoFontMigrationVersion) || pashtoFontMigrationVersion < PASHTO_FONT_MIGRATION_TARGET;
      if (needsPashtoFontMigration) {
        preferences = {
          ...preferences,
          pashtoFont: preferences.pashtoFont === 'amiri' ? 'amiri' : DEFAULT_PASHTO_FONT,
        };
        preferencesNormalized = true;
      } else if (!isValidPashtoFontFamily(preferences.pashtoFont)) {
        preferences = {
          ...preferences,
          pashtoFont: DEFAULT_PASHTO_FONT,
        };
        preferencesNormalized = true;
      }

      const resolvedTheme = resolveThemeMode(preferences.theme);
      if (preferences.theme !== resolvedTheme) {
        preferences = {
          ...preferences,
          theme: resolvedTheme,
        };
        preferencesNormalized = true;
      }

      const bookmarks = bookmarksJson ? JSON.parse(bookmarksJson) : [];
      const lastPosition = positionJson ? JSON.parse(positionJson) : DEFAULT_POSITION;

      if (preferencesNormalized) {
        await AsyncStorage.setItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(preferences));
      }
      if (needsPashtoFontMigration) {
        await AsyncStorage.setItem(
          STORAGE_KEYS.PASHTO_FONT_MIGRATION_VERSION,
          String(PASHTO_FONT_MIGRATION_TARGET),
        );
      }
      if (needsHifz16DefaultMigration) {
        await AsyncStorage.setItem(
          STORAGE_KEYS.HIFZ16_DEFAULT_VERSION,
          String(HIFZ16_DEFAULT_TARGET),
        );
      }

      dispatch({
        type: 'INITIALIZE',
        payload: { preferences, bookmarks, lastPosition },
      });
    } catch (error) {
      console.error('Failed to load persisted state:', error);
      dispatch({
        type: 'INITIALIZE',
        payload: { preferences: DEFAULT_PREFERENCES, bookmarks: [], lastPosition: DEFAULT_POSITION },
      });
    }
  }

  // Get current theme colors. Unknown or retired ids fall back to light.
  const themeMode = resolveThemeMode(state.preferences.theme);
  const theme = Themes[themeMode];

  // Action handlers
  const setTheme = (newTheme: ThemeMode) => {
    dispatch({ type: 'SET_THEME', payload: newTheme });
  };

  const setAppLanguage = (language: AppLanguage) => {
    dispatch({ type: 'SET_APP_LANGUAGE', payload: language });
  };

  const setQuranFont = (font: QuranFontFamily) => {
    dispatch({ type: 'SET_FONT', payload: font });
  };

  const setDariFont = (font: DariFontFamily) => {
    dispatch({ type: 'SET_DARI_FONT', payload: font });
  };

  const setPashtoFont = (font: PashtoFontFamily) => {
    dispatch({ type: 'SET_PASHTO_FONT', payload: font });
  };

  const setArabicFontSize = (size: 'small' | 'medium' | 'large' | 'xlarge') => {
    dispatch({ type: 'SET_ARABIC_FONT_SIZE', payload: size });
  };

  const setTranslationFontSize = (size: 'small' | 'medium' | 'large' | 'xlarge') => {
    dispatch({ type: 'SET_TRANSLATION_FONT_SIZE', payload: size });
  };

  const setViewMode = (mode: ViewMode) => {
    dispatch({ type: 'SET_VIEW_MODE', payload: mode });
  };

  const setQuranReadingMode = (mode: QuranReadingMode) => {
    dispatch({ type: 'SET_QURAN_READING_MODE', payload: mode });
  };

  const setHifz16Line = (enabled: boolean) => {
    dispatch({ type: 'SET_HIFZ16_LINE', payload: enabled });
  };

  const setHifzFont = (font: HifzFontFamily) => {
    dispatch({ type: 'SET_HIFZ_FONT', payload: font });
  };

  const setHifzFontSize = (size: 'small') => {
    dispatch({ type: 'SET_HIFZ_FONT_SIZE', payload: size });
  };

  const setTranslationLanguage = (lang: TranslationLanguage) => {
    dispatch({ type: 'SET_TRANSLATION_LANGUAGE', payload: lang });
  };

  const setTafsirSourceId = (sourceId: TafsirSourceId) => {
    dispatch({ type: 'SET_TAFSIR_SOURCE', payload: sourceId });
  };

  const setAutoPlay = (enabled: boolean) => {
    dispatch({ type: 'SET_AUTO_PLAY', payload: enabled });
  };

  const setRepeatAyah = (enabled: boolean) => {
    dispatch({ type: 'SET_REPEAT_AYAH', payload: enabled });
  };

  const addBookmark = (bookmark: Omit<Bookmark, 'id' | 'timestamp'>) => {
    const newBookmark: Bookmark = {
      ...bookmark,
      id: `${bookmark.surahNumber}-${bookmark.ayahNumber}-${Date.now()}`,
      timestamp: Date.now(),
    };
    dispatch({ type: 'ADD_BOOKMARK', payload: newBookmark });
  };

  const removeBookmark = (id: string) => {
    dispatch({ type: 'REMOVE_BOOKMARK', payload: id });
  };

  const isBookmarked = (surahNumber: number, ayahNumber: number): boolean => {
    return state.bookmarks.some(
      (b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber
    );
  };

  const getBookmark = (surahNumber: number, ayahNumber: number): Bookmark | undefined => {
    return state.bookmarks.find(
      (b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber
    );
  };

  const updatePosition = useCallback((position: Omit<ReadingPosition, 'timestamp'>) => {
    if (
      state.lastPosition.surahNumber === position.surahNumber &&
      state.lastPosition.ayahNumber === position.ayahNumber &&
      state.lastPosition.page === position.page
    ) {
      return;
    }

    dispatch({
      type: 'UPDATE_POSITION',
      payload: { ...position, timestamp: Date.now() },
    });
  }, [state.lastPosition.ayahNumber, state.lastPosition.page, state.lastPosition.surahNumber]);

  const contextValue: AppContextType = {
    state,
    theme,
    themeMode,
    layoutRestartPending,
    setTheme,
    setAppLanguage,
    setQuranFont,
    setDariFont,
    setPashtoFont,
    setArabicFontSize,
    setTranslationFontSize,
    setViewMode,
    setQuranReadingMode,
    setHifz16Line,
    setHifzFont,
    setHifzFontSize,
    setTranslationLanguage,
    setTafsirSourceId,
    setAutoPlay,
    setRepeatAyah,
    addBookmark,
    removeBookmark,
    isBookmarked,
    getBookmark,
    updatePosition,
  };

  return (
    <AppLanguageContext.Provider value={state.preferences.appLanguage}>
      <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>
    </AppLanguageContext.Provider>
  );
}

// Hook to use app context
export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}

export function useAppLanguage(): AppLanguage {
  return useContext(AppLanguageContext);
}

export function useLocalizedFontPreferences(): Pick<UserPreferences, 'dariFont' | 'pashtoFont'> | null {
  const context = useContext(AppContext);
  return context?.state.preferences ?? null;
}

// Convenience hooks
export function useTheme() {
  const { theme, state, setTheme } = useApp();
  return { theme, currentTheme: resolveThemeMode(state.preferences.theme), setTheme };
}

export function useQuranFont() {
  const { state, setQuranFont, setArabicFontSize, setTranslationFontSize } = useApp();
  return {
    font: state.preferences.quranFont,
    arabicSize: state.preferences.arabicFontSize,
    translationSize: state.preferences.translationFontSize,
    setQuranFont,
    setArabicFontSize,
    setTranslationFontSize,
  };
}

export function useBookmarks() {
  const { state, addBookmark, removeBookmark, isBookmarked, getBookmark } = useApp();
  return {
    bookmarks: state.bookmarks,
    addBookmark,
    removeBookmark,
    isBookmarked,
    getBookmark,
  };
}

export function useReadingPosition() {
  const { state, updatePosition } = useApp();
  return {
    position: state.lastPosition,
    updatePosition,
  };
}
