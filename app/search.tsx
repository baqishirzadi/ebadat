/**
 * Search Screen
 * Disk-backed Quran search: Arabic, Dari, Pashto, English
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';

import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, Keyboard, ScrollView, Text } from 'react-native';
import { LocalizedText, LocalizedTextInput } from '@/components/ui/LocalizedText';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter, Stack, useLocalSearchParams } from 'expo-router';
import { useApp, useLocalizedFontPreferences } from '@/context/AppContext';
import { useQuranData } from '@/hooks/useQuranData';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import { SearchResult, type AppLanguage } from '@/types/quran';
import CenteredText from '@/components/CenteredText';
import { stripQuranicMarks } from '@/utils/quranText';
import type { QuranSearchMode } from '@/utils/quranSearchEngine';
import {
  findHighlightRanges,
  normalizeArabicForSearch,
  normalizeDariForSearch,
  normalizeEnglishForSearch,
  normalizePashtoForSearch,
  type SearchLanguage,
} from '@/utils/quranSearchNormalize';
import { findHifzPageForAyah } from '@/utils/hifz16';
import { useI18n } from '@/utils/i18n/useI18n';
import { isLatinLanguage } from '@/utils/i18n/languages';
import { forwardChevronName } from '@/utils/i18n/direction';
import { languageChoiceStyle } from '@/utils/i18n/languageChoiceStyle';
import type { UiMessageKey } from '@/utils/i18n/catalog';

const PAGE_SIZE = 25;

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

function HighlightedText({
  text,
  query,
  language,
  style,
  numberOfLines,
}: {
  text: string;
  query: string;
  language: SearchLanguage;
  style: any;
  numberOfLines?: number;
}) {
  const needle = normalizeQueryForLanguage(query, language);
  if (!needle || needle.length < 2) {
    return (
      <CenteredText style={style} numberOfLines={numberOfLines}>
        {text}
      </CenteredText>
    );
  }

  const ranges = findHighlightRanges(text, needle, language);
  const range = ranges[0];
  if (!range || range.end <= range.start) {
    return (
      <CenteredText style={style} numberOfLines={numberOfLines}>
        {text}
      </CenteredText>
    );
  }

  const before = text.slice(0, range.start);
  const match = text.slice(range.start, range.end);
  const after = text.slice(range.end);

  return (
    <LocalizedText style={style} numberOfLines={numberOfLines}>
      {before}
      <LocalizedText style={[style, styles.highlight]}>{match}</LocalizedText>
      {after}
    </LocalizedText>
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
  const initialMode = parseMode(params.mode) || (
    language === 'turkish' ? 'turkish' : language === 'english' ? 'english' : 'arabic'
  );

  const [query, setQuery] = useState(initialQuery || '');
  const [searchMode, setSearchMode] = useState<QuranSearchMode>(initialMode);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationGuardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestSearchRequestIdRef = useRef(0);
  const isNavigatingRef = useRef(false);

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

  const runSearch = useCallback(
    (text: string, offset = 0, append = false) => {
      const requestId = ++latestSearchRequestIdRef.current;

      if (!text.trim() || text.length < 2) {
        setResults([]);
        setTotal(0);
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
        setResults([]);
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
    [searchMode, searchQuran, t],
  );

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    if (!query.trim() || query.length < 2) {
      latestSearchRequestIdRef.current += 1;
      setResults([]);
      setTotal(0);
      setHasMore(false);
      setIsSearching(false);
      setError(null);
      return;
    }

    setIsSearching(true);
    setResults([]);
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
    if (!hasMore || isSearching || isLoadingMore || query.length < 2) return;
    runSearch(query, results.length, true);
  }, [hasMore, isSearching, isLoadingMore, query, results.length, runSearch]);

  const handleResultPress = useCallback(
    (result: SearchResult) => {
      if (isNavigatingRef.current) {
        return;
      }

      isNavigatingRef.current = true;
      if (navigationGuardTimerRef.current) {
        clearTimeout(navigationGuardTimerRef.current);
      }
      navigationGuardTimerRef.current = setTimeout(() => {
        isNavigatingRef.current = false;
        navigationGuardTimerRef.current = null;
      }, 600);

      const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const hifzPage = findHifzPageForAyah(result.surahNumber, result.ayahNumber);
      router.push({
        pathname: '/quran/[surah]',
        params: {
          surah: String(result.surahNumber),
          ayah: String(result.ayahNumber),
          ...(hifzPage != null ? { hifzPage: String(hifzPage) } : {}),
          jump: 'search_exact',
          jumpToken,
          from: 'search',
          q: query,
          lang: result.matchedLanguage || searchMode,
        },
      });
    },
    [router, query, searchMode],
  );

  useEffect(() => {
    return () => {
      if (navigationGuardTimerRef.current) {
        clearTimeout(navigationGuardTimerRef.current);
      }
    };
  }, []);

  const renderResult = useCallback(
    ({ item }: { item: SearchResult }) => {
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
                  : stripQuranicMarks(item.text);
      const isEnglishMatch = item.matchedLanguage === 'english' || item.matchedLanguage === 'turkish';

      return (
        <Pressable
          onPress={() => handleResultPress(item)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.resultItem,
            { backgroundColor: theme.card, borderColor: theme.cardBorder },
            pressed && styles.resultItemPressed,
          ]}
        >
          <View style={styles.resultHeader}>
            <CenteredText style={[styles.surahName, { color: theme.text }]}>
              {item.surahName}
            </CenteredText>
            <View style={styles.headerBadges}>
              {!!item.matchedLanguage && (
                <View style={[styles.langBadge, { backgroundColor: theme.tint }]}>
                  <CenteredText style={[styles.langBadgeText, { color: theme.onTint }]}>
                    {languageLabel(item.matchedLanguage)}
                  </CenteredText>
                </View>
              )}
              <View style={[styles.ayahBadge, { backgroundColor: theme.ayahNumber }]}>
                <CenteredText style={styles.ayahBadgeText}>
                  {n(item.ayahNumber)}
                </CenteredText>
              </View>
            </View>
          </View>

          <HighlightedText
            text={stripQuranicMarks(item.text)}
            query={item.matchedLanguage === 'arabic' ? query : ''}
            language="arabic"
            style={[styles.arabicText, { color: theme.arabicText }]}
            numberOfLines={2}
          />

          {item.matchedLanguage !== 'arabic' && !!matchedSnippet && (
            <View style={styles.translationContainer}>
              <HighlightedText
                text={matchedSnippet}
                query={query}
                language={item.matchedLanguage || 'dari'}
                style={[
                  styles.translationText,
                  isEnglishMatch && styles.translationTextEnglish,
                  { color: theme.translationText },
                ]}
                numberOfLines={3}
              />
            </View>
          )}

          <View style={styles.resultFooter}>
            <CenteredText style={[styles.surahNumber, { color: theme.textSecondary }]}>
              {t('quran.search.surahLabel', { number: n(item.surahNumber) })}
            </CenteredText>
            <MaterialIcons name={forwardChevronName(language)} size={20} color={theme.icon} />
          </View>
        </Pressable>
      );
    },
    [theme, handleResultPress, query, languageLabel, n, t, language],
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: t('quran.search.title'),
          headerStyle: { backgroundColor: theme.surahHeader },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: '600',
          },
        }}
      />

      <View style={[styles.searchHeader, { backgroundColor: theme.backgroundSecondary }]}>
        <View
          style={[
            styles.searchInputContainer,
            { backgroundColor: theme.card, borderColor: theme.cardBorder },
          ]}
        >
          <MaterialIcons name="search" size={22} color={theme.icon} />
          <LocalizedTextInput
            style={[styles.searchInput, { color: theme.text }, isEnglishUi && styles.searchInputEnglish]}
            placeholder={placeholder}
            placeholderTextColor={theme.textSecondary}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
            textAlign={isEnglishUi || searchMode === 'english' || searchMode === 'turkish' ? 'left' : 'right'}
            autoFocus
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <MaterialIcons name="close" size={20} color={theme.icon} />
            </Pressable>
          )}
        </View>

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
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: active }}
                onPress={() => setSearchMode(id)}
                style={[
                  styles.modeButton,
                  {
                    backgroundColor: active ? theme.surahHeader : theme.card,
                    borderColor: active ? theme.surahHeader : theme.cardBorder,
                  },
                ]}
              >
                {endonym ? (
                  <Text
                    numberOfLines={1}
                    style={[
                      languageChoiceStyle(endonym.language, fonts, { bold: active, fontSize: 15 }),
                      { color: active ? '#fff' : theme.text },
                    ]}
                  >
                    {endonym.label}
                  </Text>
                ) : (
                  <CenteredText
                    numberOfLines={1}
                    style={[styles.modeButtonText, { color: active ? '#fff' : theme.text }]}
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
        <View style={styles.emptyContainer}>
          <MaterialIcons name="error-outline" size={64} color={theme.textSecondary} />
          <CenteredText style={[styles.emptyTitle, { color: theme.text }]}>{error}</CenteredText>
          <Pressable
            onPress={() => runSearch(query, 0, false)}
            style={[styles.retryButton, { backgroundColor: theme.tint }]}
          >
            <CenteredText style={[styles.retryButtonText, { color: theme.onTint }]}>{t('common.retry')}</CenteredText>
          </Pressable>
        </View>
      ) : isSearching && results.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.tint} />
          <CenteredText style={[styles.loadingText, { color: theme.textSecondary }]}>
            {t('quran.search.searching')}
          </CenteredText>
        </View>
      ) : results.length > 0 ? (
        <FlatList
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
          ListHeaderComponent={
            <CenteredText style={[styles.resultsCount, { color: theme.textSecondary }]}>
              {t('quran.search.resultsCount', { count: n(total) })}
            </CenteredText>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator style={{ marginVertical: Spacing.md }} color={theme.tint} />
            ) : null
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      ) : query.length >= 2 ? (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="search-off" size={64} color={theme.textSecondary} />
          <CenteredText style={[styles.emptyTitle, { color: theme.text }]}>
            {t('common.noResults')}
          </CenteredText>
          <CenteredText style={[styles.emptyText, { color: theme.textSecondary }]}>
            {t('quran.search.placeholder.all')}
          </CenteredText>
        </View>
      ) : (
        <View style={styles.emptyContainer}>
          <MaterialIcons name="search" size={64} color={theme.textSecondary} />
          <CenteredText style={[styles.emptyTitle, { color: theme.text }]}>
            {t('quran.search.title')}
          </CenteredText>
          <CenteredText style={[styles.emptyText, { color: theme.textSecondary }]}>
            {t('quran.search.placeholder.all')}
          </CenteredText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchHeader: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg + 4,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.ui.body,
    paddingVertical: Spacing.xs,
  },
  searchInputEnglish: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  modeScroll: {
    flexGrow: 0,
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  modeButton: {
    height: 48,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  modeButtonText: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    lineHeight: 22,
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
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  resultsCount: {
    fontSize: Typography.ui.caption,
    marginBottom: Spacing.md,
  },
  separator: {
    height: Spacing.sm,
  },
  resultItem: {
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  resultItemPressed: {
    opacity: 0.9,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  headerBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  surahName: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '600',
    fontFamily: 'serif',
  },
  ayahBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ayahBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  langBadge: {
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  langBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  arabicText: {
    fontSize: Typography.arabic.small,
    lineHeight: 32,
    fontFamily: 'serif',
  },
  highlight: {
    backgroundColor: 'rgba(212, 175, 55, 0.35)',
  },
  translationContainer: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  translationText: {
    fontSize: Typography.translation.medium,
    lineHeight: 24,
  },
  translationTextEnglish: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  resultFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  surahNumber: {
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
    marginTop: Spacing.lg,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: Typography.ui.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  retryButton: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});
