/**
 * Search Screen
 * Disk-backed Quran search: Arabic, Dari, Pashto, English, Turkish
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';

import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, Keyboard, ScrollView, Text } from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { useApp, useLocalizedFontPreferences } from '@/context/AppContext';
import { useQuranData } from '@/hooks/useQuranData';
import { getQuranFontFamily } from '@/hooks/useFonts';
import { Typography, Spacing, BorderRadius, DariFonts } from '@/constants/theme';
import { SearchResult, type AppLanguage } from '@/types/quran';
import CenteredText from '@/components/CenteredText';
import { keepWaqfMarks } from '@/utils/quranText';
import type { QuranSearchMode } from '@/utils/quranSearchEngine';
import {
  findHighlightRanges,
  normalizeArabicForSearch,
  normalizeDariForSearch,
  normalizeEnglishForSearch,
  normalizePashtoForSearch,
  type SearchLanguage,
} from '@/utils/quranSearchNormalize';
import { useI18n } from '@/utils/i18n/useI18n';
import { isLatinLanguage } from '@/utils/i18n/languages';
import { forwardChevronName } from '@/utils/i18n/direction';
import { languageChoiceStyle } from '@/utils/i18n/languageChoiceStyle';
import type { UiMessageKey } from '@/utils/i18n/catalog';

const PAGE_SIZE = 25;
const ARABIC_FONT = getQuranFontFamily();
const UI_FONT = DariFonts.vazirmatn.name;
const UI_FONT_BOLD = DariFonts.vazirmatn.boldName;

const MODE_IDS: QuranSearchMode[] = ['arabic', 'dari', 'pashto', 'turkish', 'english', 'all'];

const LANGUAGE_ENDONYMS: Partial<Record<QuranSearchMode, { language: AppLanguage; label: string }>> = {
  arabic: { language: 'arabic', label: 'العربية' },
  dari: { language: 'dari', label: 'دری' },
  pashto: { language: 'pashto', label: 'پښتو' },
  turkish: { language: 'turkish', label: 'Türkçe' },
  english: { language: 'english', label: 'English' },
};

const MODE_LABEL_KEYS: Record<QuranSearchMode, UiMessageKey> = {
  arabic: 'quran.search.mode.arabic',
  arabicMeaning: 'quran.search.mode.arabicMeaning',
  dari: 'quran.search.mode.dari',
  pashto: 'quran.search.mode.pashto',
  turkish: 'quran.search.mode.turkish',
  english: 'quran.search.mode.english',
  all: 'quran.search.mode.all',
};

const PLACEHOLDER_KEYS: Record<QuranSearchMode, UiMessageKey> = {
  arabic: 'quran.search.placeholder.arabic',
  arabicMeaning: 'quran.search.placeholder.arabicMeaning',
  dari: 'quran.search.placeholder.dari',
  pashto: 'quran.search.placeholder.pashto',
  turkish: 'quran.search.placeholder.turkish',
  english: 'quran.search.placeholder.english',
  all: 'quran.search.placeholder.all',
};

/** Arabic sample chips always use IndoPak, even when the UI language is Dari/Pashto. */
const ARABIC_EXAMPLE_QUERIES = new Set(['الرحمن', 'نور']);

function defaultModeForLanguage(language: AppLanguage): QuranSearchMode {
  if (language === 'dari' || language === 'pashto' || language === 'turkish' || language === 'english' || language === 'arabic') {
    return language;
  }
  return 'arabic';
}

function parseMode(value?: string | string[]): QuranSearchMode | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === 'arabicMeaning') return 'arabic';
  if (
    raw === 'arabic' || raw === 'dari' || raw === 'pashto'
    || raw === 'turkish' || raw === 'english' || raw === 'all'
  ) {
    return raw;
  }
  return null;
}

function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - '۰'.charCodeAt(0)))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - '٠'.charCodeAt(0)));
}

/** Parse `2:255`, `۲:۲۵۵`, `2/255`, etc. */
function parseAyahReference(raw: string): { surah: number; ayah: number } | null {
  const cleaned = toAsciiDigits(raw.trim()).replace(/[／∕]/g, '/').replace(/[：]/g, ':');
  const match = cleaned.match(/^(\d{1,3})\s*[:\/\-]\s*(\d{1,3})$/);
  if (!match) return null;
  const surah = Number(match[1]);
  const ayah = Number(match[2]);
  if (!Number.isFinite(surah) || !Number.isFinite(ayah)) return null;
  if (surah < 1 || surah > 114 || ayah < 1 || ayah > 286) return null;
  return { surah, ayah };
}

type ExampleGroups = { words: string[]; ayahRefs: string[] };

function exampleGroupsFor(language: AppLanguage, mode: QuranSearchMode): ExampleGroups {
  if (mode === 'english' || (mode === 'all' && language === 'english')) {
    return { words: ['Most Merciful', 'straight path'], ayahRefs: ['2:255'] };
  }
  if (mode === 'turkish' || (mode === 'all' && language === 'turkish')) {
    return { words: ['Rahman', 'dosdoğru yol'], ayahRefs: ['2:255'] };
  }
  if (mode === 'pashto' || (mode === 'all' && language === 'pashto')) {
    return { words: ['مهربان', 'الرحمن'], ayahRefs: ['۲:۲۵۵'] };
  }
  if (mode === 'dari' || (mode === 'all' && language === 'dari')) {
    return { words: ['جهانیان', 'الرحمن'], ayahRefs: ['۲:۲۵۵'] };
  }
  if (mode === 'arabic') {
    return { words: ['الرحمن', 'نور'], ayahRefs: ['۲:۲۵۵'] };
  }
  return { words: ['الرحمن', 'جهانیان'], ayahRefs: ['2:255'] };
}

function normalizeQueryForLanguage(query: string, language: SearchLanguage): string {
  switch (language) {
    case 'dari':
    case 'arabicMeaning':
      return normalizeDariForSearch(query);
    case 'pashto':
      return normalizePashtoForSearch(query);
    case 'english':
    case 'turkish':
      return normalizeEnglishForSearch(query);
    case 'arabic':
    default:
      return normalizeArabicForSearch(query);
  }
}

function mergeHighlightRanges(
  ranges: Array<{ start: number; end: number }>,
): Array<{ start: number; end: number }> {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Array<{ start: number; end: number }> = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (current.start <= last.end) {
      last.end = Math.max(last.end, current.end);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

function HighlightedText({
  text,
  query,
  language,
  style,
  highlightColor,
  numberOfLines,
}: {
  text: string;
  query: string;
  language: SearchLanguage;
  style: any;
  highlightColor: string;
  numberOfLines?: number;
}) {
  const needle = normalizeQueryForLanguage(query, language);
  const baseStyle = Array.isArray(style) ? style : [style];

  if (!needle || needle.length < 2) {
    return (
      <Text style={baseStyle} numberOfLines={numberOfLines}>
        {text}
      </Text>
    );
  }

  const ranges = mergeHighlightRanges(findHighlightRanges(text, needle, language));
  if (ranges.length === 0) {
    return (
      <Text style={baseStyle} numberOfLines={numberOfLines}>
        {text}
      </Text>
    );
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  ranges.forEach((range, index) => {
    if (range.start > cursor) {
      parts.push(text.slice(cursor, range.start));
    }
    parts.push(
      <Text key={`hl-${index}`} style={[...baseStyle, { backgroundColor: highlightColor }]}>
        {text.slice(range.start, range.end)}
      </Text>,
    );
    cursor = range.end;
  });
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return (
    <Text style={baseStyle} numberOfLines={numberOfLines}>
      {parts}
    </Text>
  );
}

export default function SearchScreen() {
  const { theme } = useApp();
  const fonts = useLocalizedFontPreferences();
  const { searchQuran } = useQuranData();
  const { t, language, n } = useI18n();
  const isEnglishUi = isLatinLanguage(language);
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string | string[]; mode?: string | string[] }>();
  const initialQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const initialMode = parseMode(params.mode) || defaultModeForLanguage(language);

  const [query, setQuery] = useState(initialQuery || '');
  const [searchMode, setSearchMode] = useState<QuranSearchMode>(initialMode);
  const [inputFocused, setInputFocused] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [capped, setCapped] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationGuardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestSearchRequestIdRef = useRef(0);
  const isNavigatingRef = useRef(false);

  const highlightColor = theme.tint ? `${theme.tint}44` : 'rgba(26, 77, 62, 0.22)';
  const exampleGroups = useMemo(() => exampleGroupsFor(language, searchMode), [language, searchMode]);
  const useArabicInputFont = searchMode === 'arabic';
  const inputTextAlign =
    isEnglishUi || searchMode === 'english' || searchMode === 'turkish' ? 'left' : 'right';

  const languageLabel = useCallback(
    (matched?: SearchResult['matchedLanguage']): string => {
      switch (matched) {
        case 'arabic':
          return t('quran.search.mode.arabic');
        case 'dari':
          return t('quran.search.mode.dari');
        case 'pashto':
          return t('quran.search.mode.pashto');
        case 'english':
          return t('quran.search.mode.english');
        case 'turkish':
          return t('quran.search.mode.turkish');
        case 'arabicMeaning':
          return t('quran.search.mode.arabicMeaning');
        default:
          return '';
      }
    },
    [t],
  );

  const placeholder = useMemo(
    () => t(PLACEHOLDER_KEYS[searchMode]),
    [searchMode, t],
  );

  useEffect(() => {
    const nextQuery = Array.isArray(params.q) ? params.q[0] : params.q;
    const nextMode = parseMode(params.mode);
    if (typeof nextQuery === 'string' && nextQuery.length > 0) {
      setQuery(nextQuery);
    }
    if (nextMode) {
      setSearchMode(nextMode);
    }
  }, [params.q, params.mode]);

  const openAyahInTranslation = useCallback(
    (surahNumber: number, ayahNumber: number) => {
      if (isNavigatingRef.current) return;
      isNavigatingRef.current = true;
      if (navigationGuardTimerRef.current) {
        clearTimeout(navigationGuardTimerRef.current);
      }
      navigationGuardTimerRef.current = setTimeout(() => {
        isNavigatingRef.current = false;
        navigationGuardTimerRef.current = null;
      }, 600);

      const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      router.push({
        pathname: '/quran/[surah]',
        params: {
          surah: String(surahNumber),
          ayah: String(ayahNumber),
          mode: 'translation',
          jump: 'search_exact',
          jumpToken,
        },
      });
    },
    [router],
  );

  const runSearch = useCallback(
    (text: string, offset = 0, append = false) => {
      const requestId = ++latestSearchRequestIdRef.current;
      const trimmed = text.trim();
      const reference = parseAyahReference(trimmed);

      if (reference && !append) {
        setIsSearching(false);
        setIsLoadingMore(false);
        setError(null);
        openAyahInTranslation(reference.surah, reference.ayah);
        return;
      }

      if (!trimmed || trimmed.length < 2) {
        setResults([]);
        setTotal(0);
        setCapped(false);
        setHasMore(false);
        setIsSearching(false);
        setIsLoadingMore(false);
        setError(null);
        return;
      }

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsSearching(true);
        setError(null);
      }

      void (async () => {
        try {
          const page = await searchQuran(text, searchMode, PAGE_SIZE, offset);
          if (requestId !== latestSearchRequestIdRef.current) {
            return;
          }

          setResults((prev) => (append ? [...prev, ...page.results] : page.results));
          setTotal(page.total);
          setCapped(Boolean(page.capped));
          setHasMore(page.hasMore);
          setError(null);
        } catch (err) {
          if (requestId !== latestSearchRequestIdRef.current) {
            return;
          }
          setError(t('quran.search.failed'));
          if (!append) {
            setResults([]);
            setTotal(0);
            setCapped(false);
            setHasMore(false);
          }
          console.warn('Quran search failed:', err);
        } finally {
          if (requestId === latestSearchRequestIdRef.current) {
            setIsSearching(false);
            setIsLoadingMore(false);
          }
        }
      })();
    },
    [searchMode, searchQuran, t, openAyahInTranslation],
  );

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    const trimmed = query.trim();
    if (!trimmed) {
      latestSearchRequestIdRef.current += 1;
      setResults([]);
      setTotal(0);
      setCapped(false);
      setHasMore(false);
      setIsSearching(false);
      setError(null);
      return;
    }
    if (trimmed.length < 2 && !parseAyahReference(trimmed)) {
      latestSearchRequestIdRef.current += 1;
      setIsSearching(false);
      setError(null);
      return;
    }

    setIsSearching(true);
    debounceRef.current = setTimeout(() => {
      runSearch(query, 0, false);
    }, 350);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, runSearch]);

  const handleSearch = useCallback(() => {
    Keyboard.dismiss();
    runSearch(query, 0, false);
  }, [runSearch, query]);

  const handleLoadMore = useCallback(() => {
    if (!hasMore || isSearching || isLoadingMore || query.trim().length < 2) return;
    runSearch(query, results.length, true);
  }, [hasMore, isSearching, isLoadingMore, query, results.length, runSearch]);

  const handleResultPress = useCallback(
    (result: SearchResult) => {
      openAyahInTranslation(result.surahNumber, result.ayahNumber);
    },
    [openAyahInTranslation],
  );

  useEffect(() => {
    return () => {
      if (navigationGuardTimerRef.current) {
        clearTimeout(navigationGuardTimerRef.current);
      }
    };
  }, []);

  const renderExampleChip = useCallback(
    (example: string) => {
      const useIndopak = searchMode === 'arabic' || ARABIC_EXAMPLE_QUERIES.has(example);
      return (
        <Pressable
          key={example}
          testID={`quran-search-example-${example}`}
          onPress={() => setQuery(example)}
          style={[
            styles.exampleChip,
            { backgroundColor: theme.card, borderColor: theme.cardBorder },
          ]}
        >
          <Text
            style={[
              styles.exampleChipText,
              {
                color: theme.tint,
                fontFamily: useIndopak ? ARABIC_FONT : UI_FONT,
                fontSize: useIndopak ? 18 : Typography.ui.body,
                lineHeight: useIndopak ? 28 : 22,
              },
            ]}
          >
            {example}
          </Text>
        </Pressable>
      );
    },
    [theme, searchMode],
  );

  const renderResult = useCallback(
    ({ item, index }: { item: SearchResult; index: number }) => {
      const matchedSnippet =
        item.matchedLanguage === 'dari'
          ? item.translation?.dari || item.snippet || ''
          : item.matchedLanguage === 'pashto'
            ? item.translation?.pashto || item.snippet || ''
            : item.matchedLanguage === 'english'
              ? item.translation?.english || item.snippet || ''
              : item.matchedLanguage === 'turkish'
                ? item.translation?.turkish || item.snippet || ''
                : item.matchedLanguage === 'arabicMeaning'
                  ? item.translation?.arabic || item.snippet || ''
                  : '';
      const isEnglishMatch = item.matchedLanguage === 'english' || item.matchedLanguage === 'turkish';
      const showTranslation = item.matchedLanguage !== 'arabic' && !!matchedSnippet;
      const showLangBadge = searchMode === 'all' && !!item.matchedLanguage;

      return (
        <Pressable
          testID={`quran-search-result-${index}`}
          onPress={() => handleResultPress(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.surahName} ${t('quran.ayahLabel', { number: n(item.ayahNumber) })}`}
          style={({ pressed }) => [
            styles.resultItem,
            {
              backgroundColor: theme.card,
              borderColor: theme.cardBorder,
            },
            pressed && styles.resultItemPressed,
          ]}
        >
          <View style={styles.resultHeader}>
            <View style={styles.headerBadges}>
              {showLangBadge ? (
                <View style={[styles.langBadge, { backgroundColor: `${theme.tint}18`, borderColor: `${theme.tint}44` }]}>
                  <CenteredText style={[styles.langBadgeText, { color: theme.tint, fontFamily: UI_FONT }]}>
                    {languageLabel(item.matchedLanguage)}
                  </CenteredText>
                </View>
              ) : null}
              <View style={[styles.ayahBadge, { borderColor: theme.ayahNumber }]}>
                <CenteredText style={[styles.ayahBadgeText, { color: theme.ayahNumber, fontFamily: UI_FONT_BOLD }]}>
                  {n(item.ayahNumber)}
                </CenteredText>
              </View>
            </View>
            <Text
              style={[
                styles.surahName,
                { color: theme.text, fontFamily: ARABIC_FONT },
              ]}
              numberOfLines={1}
            >
              {item.surahName}
            </Text>
          </View>

          <HighlightedText
            text={keepWaqfMarks(item.text)}
            query={item.matchedLanguage === 'arabic' ? query : ''}
            language="arabic"
            highlightColor={highlightColor}
            style={[styles.arabicText, { color: theme.arabicText, fontFamily: ARABIC_FONT }]}
            numberOfLines={3}
          />

          {showTranslation ? (
            <View style={[styles.translationContainer, { borderTopColor: theme.cardBorder }]}>
              <HighlightedText
                text={matchedSnippet}
                query={query}
                language={item.matchedLanguage || 'dari'}
                highlightColor={highlightColor}
                style={[
                  styles.translationText,
                  isEnglishMatch && styles.translationTextEnglish,
                  { color: theme.translationText, fontFamily: UI_FONT },
                ]}
                numberOfLines={3}
              />
            </View>
          ) : null}

          <View style={styles.resultFooter}>
            <CenteredText style={[styles.footerLabel, { color: theme.textSecondary, fontFamily: UI_FONT }]}>
              {t('quran.search.openTranslation')}
            </CenteredText>
            <MaterialIcons name={forwardChevronName(language)} size={18} color={theme.icon} />
          </View>
        </Pressable>
      );
    },
    [theme, handleResultPress, query, languageLabel, n, t, language, highlightColor, searchMode],
  );

  const trimmedQuery = query.trim();
  const showMinChars = trimmedQuery.length === 1 && !parseAyahReference(trimmedQuery);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]} testID="quran-search-screen">
      <Stack.Screen
        options={{
          title: t('quran.search.title'),
          headerStyle: { backgroundColor: theme.surahHeader },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: '600',
            fontFamily: UI_FONT_BOLD,
          },
        }}
      />

      <View style={[styles.searchHeader, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.searchInputContainer,
            {
              backgroundColor: theme.card,
              borderColor: inputFocused ? theme.tint : theme.cardBorder,
              borderWidth: inputFocused ? 1.5 : 1,
            },
          ]}
        >
          <MaterialIcons name="search" size={22} color={inputFocused ? theme.tint : theme.icon} />
          <LocalizedTextInput
            testID="quran-search-input"
            style={[
              styles.searchInput,
              {
                color: theme.text,
                fontFamily: useArabicInputFont ? ARABIC_FONT : UI_FONT,
                fontSize: useArabicInputFont ? 20 : Typography.ui.body + 2,
                lineHeight: useArabicInputFont ? 32 : undefined,
              },
              (isEnglishUi || searchMode === 'english' || searchMode === 'turkish') && styles.searchInputEnglish,
            ]}
            placeholder={placeholder}
            placeholderTextColor={theme.textSecondary}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            returnKeyType="search"
            textAlign={inputTextAlign}
            autoFocus
          />
          {query.length > 0 ? (
            <Pressable testID="quran-search-clear" onPress={() => setQuery('')} hitSlop={8}>
              <MaterialIcons name="close" size={20} color={theme.icon} />
            </Pressable>
          ) : null}
          {isSearching && results.length > 0 ? (
            <ActivityIndicator size="small" color={theme.tint} style={styles.inlineSpinner} />
          ) : null}
        </View>

        {showMinChars ? (
          <CenteredText style={[styles.minCharsHint, { color: theme.textSecondary, fontFamily: UI_FONT }]}>
            {t('quran.search.minChars')}
          </CenteredText>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.modeScroll}
          contentContainerStyle={styles.modeToggle}
        >
          {MODE_IDS.map((id) => {
            const active = searchMode === id;
            const endonym = LANGUAGE_ENDONYMS[id];
            const label = endonym?.label ?? t(MODE_LABEL_KEYS[id]);
            return (
              <Pressable
                key={id}
                testID={`quran-search-mode-${id}`}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                onPress={() => setSearchMode(id)}
                style={[
                  styles.modeButton,
                  {
                    backgroundColor: active ? theme.tint : theme.card,
                    borderColor: active ? theme.tint : theme.cardBorder,
                  },
                ]}
              >
                {endonym ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      languageChoiceStyle(endonym.language, fonts, { bold: active, fontSize: 14 }),
                      { color: active ? theme.onTint : theme.text },
                    ]}
                  >
                    {endonym.label}
                  </Text>
                ) : (
                  <CenteredText
                    numberOfLines={1}
                    style={[
                      styles.modeButtonText,
                      { color: active ? theme.onTint : theme.text, fontFamily: active ? UI_FONT_BOLD : UI_FONT },
                    ]}
                  >
                    {label}
                  </CenteredText>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={styles.emptyContainer} testID="quran-search-error">
          <CenteredText style={[styles.emptyTitle, { color: theme.text, fontFamily: UI_FONT_BOLD }]}>{error}</CenteredText>
          <Pressable
            testID="quran-search-retry"
            onPress={() => runSearch(query, 0, false)}
            style={[styles.retryButton, { backgroundColor: theme.tint }]}
          >
            <CenteredText style={[styles.retryButtonText, { color: theme.onTint, fontFamily: UI_FONT_BOLD }]}>
              {t('common.retry')}
            </CenteredText>
          </Pressable>
        </View>
      ) : isSearching && results.length === 0 ? (
        <View style={styles.loadingContainer} testID="quran-search-loading">
          <ActivityIndicator size="large" color={theme.tint} />
          <CenteredText style={[styles.loadingText, { color: theme.textSecondary, fontFamily: UI_FONT }]}>
            {t('quran.search.searching')}
          </CenteredText>
        </View>
      ) : results.length > 0 ? (
        <FlatList
          testID="quran-search-results"
          data={results}
          keyExtractor={(item, index) =>
            `${item.surahNumber}-${item.ayahNumber}-${item.matchedLanguage || 'x'}-${index}`
          }
          renderItem={renderResult}
          contentContainerStyle={styles.resultsContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={7}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <CenteredText
              testID="quran-search-results-count"
              style={[styles.resultsCount, { color: theme.textSecondary, fontFamily: UI_FONT }]}
            >
              {capped
                ? t('quran.search.resultsCountCapped', { count: n(total) })
                : t('quran.search.resultsCount', { count: n(total) })}
            </CenteredText>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator style={{ marginVertical: Spacing.md }} color={theme.tint} />
            ) : null
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      ) : trimmedQuery.length >= 2 ? (
        <View style={styles.emptyContainer} testID="quran-search-empty">
          <CenteredText style={[styles.emptyTitle, { color: theme.text, fontFamily: UI_FONT_BOLD }]}>
            {t('common.noResults')}
          </CenteredText>
          <CenteredText style={[styles.emptyText, { color: theme.textSecondary, fontFamily: UI_FONT }]}>
            {t('quran.search.noResultsHint')}
          </CenteredText>
        </View>
      ) : (
        <ScrollView
          testID="quran-search-idle"
          contentContainerStyle={styles.idleContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <CenteredText style={[styles.idleHint, { color: theme.textSecondary, fontFamily: UI_FONT }]}>
            {t('quran.search.idleHint')}
          </CenteredText>

          <View style={styles.exampleSection}>
            <CenteredText style={[styles.examplesTitle, { color: theme.text, fontFamily: UI_FONT_BOLD }]}>
              {t('quran.search.examplesWords')}
            </CenteredText>
            <View style={styles.examplesRow}>
              {exampleGroups.words.map((example) => renderExampleChip(example))}
            </View>
          </View>

          <View style={styles.exampleSection}>
            <CenteredText style={[styles.examplesTitle, { color: theme.text, fontFamily: UI_FONT_BOLD }]}>
              {t('quran.search.examplesAyah')}
            </CenteredText>
            <View style={styles.examplesRow}>
              {exampleGroups.ayahRefs.map((example) => renderExampleChip(example))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchHeader: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.xl,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Spacing.xs,
  },
  searchInputEnglish: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  minCharsHint: {
    fontSize: Typography.ui.caption,
    textAlign: 'center',
    marginTop: 2,
  },
  inlineSpinner: {
    marginStart: 2,
  },
  modeScroll: {
    flexGrow: 0,
    marginTop: Spacing.xs,
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingBottom: 2,
  },
  modeButton: {
    height: 38,
    paddingHorizontal: Spacing.md - 2,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  modeButtonText: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: Typography.ui.body,
  },
  resultsContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  resultsCount: {
    fontSize: Typography.ui.caption,
    marginBottom: Spacing.md,
  },
  separator: {
    height: Spacing.sm + 2,
  },
  resultItem: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm + 2,
    borderRadius: BorderRadius.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  resultItemPressed: {
    opacity: 0.9,
  },
  resultHeader: {
    // Force physical left/right: ayah number left, surah name right (app is RTL).
    direction: 'ltr',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  surahName: {
    flex: 1,
    fontSize: 20,
    lineHeight: 32,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  ayahBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 6,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  ayahBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  langBadge: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  langBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  arabicText: {
    fontSize: Typography.arabic.small,
    lineHeight: 40,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  translationContainer: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  translationText: {
    fontSize: Typography.translation.medium,
    lineHeight: 26,
  },
  translationTextEnglish: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  resultFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: Spacing.sm,
    gap: 4,
  },
  footerLabel: {
    fontSize: Typography.ui.caption,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyTitle: {
    fontSize: Typography.ui.title,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyText: {
    fontSize: Typography.ui.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
    lineHeight: 24,
  },
  idleContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
    alignItems: 'center',
  },
  idleHint: {
    fontSize: Typography.ui.body,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing.xl,
  },
  exampleSection: {
    width: '100%',
    marginBottom: Spacing.lg,
    alignItems: 'center',
  },
  examplesTitle: {
    fontSize: Typography.ui.caption,
    marginBottom: Spacing.sm,
    opacity: 0.9,
  },
  examplesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  exampleChip: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  exampleChipText: {
    fontWeight: '600',
  },
  retryButton: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    fontWeight: '600',
  },
});
