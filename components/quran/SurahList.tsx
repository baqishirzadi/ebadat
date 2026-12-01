/**
 * SurahList Component
 * Displays the list of all 114 surahs with search functionality
 * All text in Dari/Arabic - No English
 */

import { BorderRadius, Spacing, Typography, NAAT_GRADIENT } from '@/constants/theme';
import { useApp, useReadingPosition } from '@/context/AppContext';
import { JUZ_RANGES } from '@/data/juzRanges';
import { SURAH_NAMES, SurahNameData, toArabicNumerals } from '@/data/surahNames';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useMemo, useState } from 'react';

import { Pressable, StyleSheet, View, Platform } from 'react-native';
import { LocalizedTextInput } from '@/components/ui/LocalizedText';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CenteredText from '@/components/CenteredText';
import { TabHeaderMotif, TabHeaderOrnament } from '@/components/ui/TabHeaderDecor';
import { QuranNumberBadge } from './QuranNumberBadge';
import { getUthmaniFont } from '@/hooks/useFonts';
import { RtlView } from '@/components/ui/RtlView';
import { normalizeArabicForSearch, normalizeDariForSearch, normalizePashtoForSearch } from '@/utils/quranSearchNormalize';
import { findHifzJuzStartAyah, getHifzJuzPageRange, getHifzSurahStartPage } from '@/utils/hifz16';
import { SearchButton } from './SearchButton';
import { JuzList } from './JuzList';
import { forwardChevronName, rowStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';
import {
  defaultTafsirSourceForLanguage,
  getTafsirSource,
  isTafsirSourceId,
} from '@/utils/tafsirCatalog';
import type { UiMessageKey } from '@/utils/i18n/catalog';

const ITEM_HEIGHT = 108;
const SEPARATOR_HEIGHT = Spacing.md;
const TOTAL_ROW_HEIGHT = ITEM_HEIGHT + SEPARATOR_HEIGHT;

interface SurahItemProps {
  surah: SurahNameData;
  isLastRead?: boolean;
  testID?: string;
  onPress: () => void;
}

const SurahItem = React.memo(function SurahItem({
  surah,
  isLastRead,
  testID,
  onPress,
}: SurahItemProps) {
  const { theme } = useApp();
  const { t, n, content, language } = useI18n();
  const directionalRow = rowStyle(language);

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.surahItem,
        directionalRow,
        {
          backgroundColor: isLastRead ? `${theme.bookmark}0d` : theme.card,
          borderColor: isLastRead ? theme.bookmark : theme.cardBorder,
          shadowColor: theme.shadow,
        },
        pressed && {
          ...styles.surahItemPressed,
          backgroundColor: theme.card, // Keep background visible when pressed
        },
      ]}
    >
      <CenteredText style={[styles.starWatermark, { color: theme.bookmark }]}>۞</CenteredText>
      {/* Meta + badge sit on the reading-start side; chevron on the end. */}
      <View style={[styles.metaContainer, { flexShrink: 0 }]}>
        <View style={[styles.metaRow, directionalRow]}>
          <MaterialIcons
            name={surah.revelation === 'meccan' ? 'brightness-5' : 'brightness-2'}
            size={12}
            color={theme.textSecondary}
          />
          <CenteredText style={[styles.metaText, { color: theme.textSecondary }]}>
            {surah.revelation === 'meccan' ? t('quran.meccan') : t('quran.medinan')}
          </CenteredText>
        </View>
        <CenteredText style={[styles.ayahCount, { color: theme.textSecondary }]}>
          {t('quran.ayahs', { count: n(surah.ayahCount) })}
        </CenteredText>
      </View>

      <QuranNumberBadge value={n(surah.number)} color={theme.surahHeader} />

      <View style={styles.infoContainer}>
        <CenteredText style={[styles.arabicName, { color: theme.text }]} numberOfLines={1} ellipsizeMode="tail">
          {t('quran.mode.surah')} {surah.arabic}
        </CenteredText>
        {language === 'arabic' ? null : (
        <CenteredText
          style={[styles.dariName, { color: theme.textSecondary }]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {content(surah, null)} ({content(surah, 'meaning')})
        </CenteredText>
        )}
      </View>

      <View style={{ flexShrink: 0 }}>
        <MaterialIcons name={forwardChevronName(language)} size={24} color={theme.icon} />
      </View>

      {/* Continue Reading Badge - absolute */}
      {isLastRead && (
        <View style={[styles.continueReading, { backgroundColor: theme.playing }]}>
          <MaterialIcons name="play-arrow" size={14} color={theme.onTint} />
        </View>
      )}
    </Pressable>
  );
});

type GlassOption = {
  key: string;
  active: boolean;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  a11y?: string;
  testID?: string;
  onPress: () => void;
};

function rgbOf(hex: string): { r: number; g: number; b: number } {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((channel) => channel + channel).join('');
  const n = Number.parseInt(h, 16);
  if (!Number.isFinite(n) || h.length !== 6) return { r: 26, g: 77, b: 62 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Selected chip follows the active theme, lifted so it stays readable on the header. */
function themeGlassFill(tint: string): string {
  const { r, g, b } = rgbOf(tint);
  const lift = (channel: number) => Math.round(channel + (255 - channel) * 0.42);
  return `rgba(${lift(r)}, ${lift(g)}, ${lift(b)}, 0.94)`;
}

/** Juz / surah / fixed 15-line / translation. The selected side uses the theme tint. */
function GlassSegment({
  options,
  tint,
  onTint,
  accent,
}: {
  options: GlassOption[];
  tint: string;
  onTint: string;
  accent: string;
}) {
  const activeFill = themeGlassFill(tint);
  return (
    // Force LTR so chip order matches the reader (قرآنکریم | ترجمه | تفسیر)
    // and I18nManager.forceRTL cannot reverse press targets vs labels.
    <View style={styles.glassToggle} accessibilityRole="tablist">
      {options.map((option) => (
        <View
          key={option.key}
          style={[
            styles.glassButtonShadow,
            option.active && {
              shadowColor: accent,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.45,
              shadowRadius: 8,
              elevation: 0,
            },
          ]}
        >
          <Pressable
            testID={option.testID}
            accessibilityRole="tab"
            accessibilityLabel={option.a11y ?? option.label}
            accessibilityState={{ selected: option.active }}
            onPress={option.onPress}
            style={({ pressed }) => [
              styles.glassButton,
              option.active && {
                borderColor: accent,
                backgroundColor: activeFill,
              },
              pressed && styles.glassButtonPressed,
            ]}
          >
            {option.active ? (
              <View style={styles.glassSheenClip} pointerEvents="none">
                <View style={styles.glassSheen} />
              </View>
            ) : null}
            <MaterialIcons
              name={option.active ? 'check-circle' : option.icon}
              size={18}
              color={option.active ? onTint : 'rgba(255,255,255,0.78)'}
            />
            <CenteredText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={[styles.glassButtonText, option.active && { color: onTint, fontWeight: '700' }]}
            >
              {option.label}
            </CenteredText>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

export function SurahList() {
  const { theme, themeMode, state, setQuranReadingMode } = useApp();
  const { t, n, language } = useI18n();
  const readingMode = state.preferences.quranReadingMode
    ?? (state.preferences.hifz16Line === false ? 'translation' : 'hifz15');
  const hifz16Line = readingMode === 'hifz15';
  const isTafsirMode = readingMode === 'tafsir';
  const isTranslationMode = readingMode === 'translation';
  const tafsirSourceId = isTafsirSourceId(state.preferences.tafsirSourceId)
    ? state.preferences.tafsirSourceId
    : defaultTafsirSourceForLanguage(state.preferences.appLanguage);
  const tafsirSubtitleKey = (
    tafsirSourceId === 'mokhtasar-pashto'
      ? 'quran.reading.subtitle.tafsir.mokhtasar-pashto'
      : 'quran.reading.subtitle.tafsir.anwar'
  ) as UiMessageKey;
  const tafsirSource = getTafsirSource(tafsirSourceId);
  const directionalRow = rowStyle(language);
  const { position } = useReadingPosition();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [browseMode, setBrowseMode] = useState<'surah' | 'juz'>('surah');
  const [searchQuery, setSearchQuery] = useState('');
  // Header is now part of the list (no absolute overlay)

  // Filter surahs based on search
  const filteredSurahs = useMemo(() => {
    if (!searchQuery.trim()) return SURAH_NAMES;

    const query = searchQuery.trim();
    const arabicQuery = normalizeArabicForSearch(query);
    const dariQuery = normalizeDariForSearch(query);
    const pashtoQuery = normalizePashtoForSearch(query);
    const latinQuery = query.toLocaleLowerCase('en');

    return SURAH_NAMES.filter((surah) => {
      const arabicName = normalizeArabicForSearch(surah.arabic);
      const dariName = normalizeDariForSearch(surah.dari);
      const meaning = normalizeDariForSearch(surah.meaning);
      const pashtoName = normalizePashtoForSearch(surah.pashto);
      const pashtoMeaning = normalizePashtoForSearch(surah.meaningPashto);
      const englishName = surah.english.toLocaleLowerCase('en');
      const turkishName = surah.turkish.toLocaleLowerCase('tr');

      return (
        (arabicQuery.length >= 1 && arabicName.includes(arabicQuery)) ||
        (dariQuery.length >= 1 && (dariName.includes(dariQuery) || meaning.includes(dariQuery))) ||
        (pashtoQuery.length >= 1 && (pashtoName.includes(pashtoQuery) || pashtoMeaning.includes(pashtoQuery))) ||
        (latinQuery.length >= 2 && (englishName.includes(latinQuery) || turkishName.includes(latinQuery))) ||
        surah.number.toString() === query ||
        toArabicNumerals(surah.number).includes(query)
      );
    });
  }, [searchQuery]);

  const surahByNumber = useMemo(() => {
    return new Map(SURAH_NAMES.map((surah) => [surah.number, surah]));
  }, []);

  const filteredJuzs = useMemo(() => {
    if (!searchQuery.trim()) return JUZ_RANGES;

    const query = searchQuery.trim();
    const arabicQuery = normalizeArabicForSearch(query);
    const dariQuery = normalizeDariForSearch(query);
    const pashtoQuery = normalizePashtoForSearch(query);

    return JUZ_RANGES.filter((juz) => {
      const startSurah = surahByNumber.get(juz.startSurah);
      const endSurah = surahByNumber.get(juz.endSurah);

      return (
        juz.juzNumber.toString() === query ||
        toArabicNumerals(juz.juzNumber).includes(query) ||
        (startSurah &&
          ((arabicQuery && normalizeArabicForSearch(startSurah.arabic).includes(arabicQuery)) ||
            (dariQuery && normalizeDariForSearch(startSurah.dari).includes(dariQuery)) ||
            (pashtoQuery && normalizePashtoForSearch(startSurah.pashto).includes(pashtoQuery)))) ||
        (endSurah &&
          ((arabicQuery && normalizeArabicForSearch(endSurah.arabic).includes(arabicQuery)) ||
            (dariQuery && normalizeDariForSearch(endSurah.dari).includes(dariQuery)) ||
            (pashtoQuery && normalizePashtoForSearch(endSurah.pashto).includes(pashtoQuery))))
      );
    });
  }, [searchQuery, surahByNumber]);

  const displayedJuzs = useMemo(() => {
    if (!hifz16Line) return filteredJuzs;
    return filteredJuzs.map((juz) => {
      const range = getHifzJuzPageRange(juz.juzNumber);
      return range ? { ...juz, startPage: range.start, endPage: range.end } : juz;
    });
  }, [filteredJuzs, hifz16Line]);

  const handleSurahPress = useCallback((surahNumber: number) => {
    if (hifz16Line) {
      const page = getHifzSurahStartPage(surahNumber);
      // Make the 548-page mushaf index explicit. A surah can start midway
      // through a shared page, so an ayah-only route is ambiguous.
      router.push(`/quran/${surahNumber}?ayah=1&hifzPage=${page}&mode=hifz15`);
      return;
    }
    router.push(`/quran/${surahNumber}?mode=${readingMode}`);
  }, [hifz16Line, readingMode, router]);

  const handleJuzPress = useCallback((juzNumber: number) => {
    if (hifz16Line) {
      const start = findHifzJuzStartAyah(juzNumber);
      if (start) {
        // Page is the source of truth in the 548-page Hafiz mushaf. Passing it
        // avoids the shared-page / RTL pager path that could land on page 548.
        router.push(`/quran/${start.surah}?ayah=${start.ayah}&hifzPage=${start.page}&mode=hifz15`);
        return;
      }
    }
    router.push(`/quran/juz/${juzNumber}?mode=${readingMode}`);
  }, [hifz16Line, readingMode, router]);

  const handleContinueReading = useCallback(() => {
    if (position.surahNumber <= 0 || position.ayahNumber <= 0) {
      return;
    }

    const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    router.push({
      pathname: '/quran/[surah]',
      params: {
        surah: String(position.surahNumber),
        ayah: String(position.ayahNumber),
        jump: 'continue',
        jumpToken,
        mode: readingMode,
      },
    });
  }, [router, position.ayahNumber, position.surahNumber, readingMode]);

  const handleBrowseModeChange = useCallback((mode: 'surah' | 'juz') => {
    setBrowseMode(mode);
    setSearchQuery('');
  }, []);

  const renderSurah = useCallback(
    ({ item }: { item: SurahNameData }) => (
      <SurahItem
        surah={item}
        isLastRead={item.number === position.surahNumber}
        testID={`quran-surah-${item.number}`}
        onPress={() => handleSurahPress(item.number)}
      />
    ),
    [position.surahNumber, handleSurahPress]
  );

  const headerPaddingTop = insets.top;

  const headerContent = (
    <LinearGradient
      colors={NAAT_GRADIENT[themeMode] || NAAT_GRADIENT.light}
      style={styles.headerWrapper}
    >
      <TabHeaderOrnament color={theme.bookmark} />
      <View style={[styles.header, { paddingTop: headerPaddingTop }]}>
        <CenteredText style={styles.headerTitle}>القرآن الکریم</CenteredText>
        <CenteredText style={styles.headerSubtitle}>
          {hifz16Line
            ? t('quran.reading.subtitle.hifz16')
            : isTafsirMode
              ? t(tafsirSubtitleKey)
              : t('quran.reading.subtitle.translation')}
        </CenteredText>
        <TabHeaderMotif color={theme.bookmark} icon="menu-book" />
      </View>

      {position.surahNumber > 0 && (
        <Pressable
          onPress={handleContinueReading}
          testID="quran-continue-reading"
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.continueCard,
            directionalRow,
            { backgroundColor: theme.card, borderColor: theme.playing },
            pressed && styles.continueCardPressed,
          ]}
        >
          <View style={styles.continueIconSlot}>
            <View style={[styles.continueSeal, { borderColor: `${theme.bookmark}70`, backgroundColor: `${theme.bookmark}16` }]}>
              <MaterialIcons name="bookmark" size={22} color={theme.bookmark} />
            </View>
          </View>
          <View style={styles.continueInfo}>
            <CenteredText
              testID="quran-continue-title"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.continueTitle, { color: theme.text }]}
            >
              {t('quran.continue')}
            </CenteredText>
            <CenteredText
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.continueDetails, { color: theme.textSecondary }]}
            >
              {t('quran.mode.surah')} {n(position.surahNumber)}{language === 'pashto' ? '، ' : ' • '}{t('quran.ayah', { number: n(position.ayahNumber) })}
            </CenteredText>
          </View>
          <View style={[styles.continueIconSlot, styles.continuePlaySlot]}>
            <MaterialIcons name="play-circle-filled" size={36} color={theme.playing} />
          </View>
        </Pressable>
      )}

      <GlassSegment
        tint={theme.tint}
        onTint={theme.onTint}
        accent={theme.bookmark}
        options={[
          {
            key: 'hifz16',
            active: hifz16Line,
            icon: 'menu-book',
            label: t('quran.reading.hifz16.chip'),
            a11y: t('quran.hifz16.hint'),
            testID: 'quran-reading-hifz16',
            onPress: () => setQuranReadingMode('hifz15'),
          },
          {
            key: 'translation',
            active: isTranslationMode,
            icon: 'translate',
            label: t('quran.reading.translation'),
            a11y: t('quran.reading.translation'),
            testID: 'quran-reading-translation',
            onPress: () => setQuranReadingMode('translation'),
          },
          {
            key: 'tafsir',
            active: isTafsirMode,
            icon: 'chrome-reader-mode',
            label: t('quran.reading.tafsir.chip'),
            a11y: tafsirSource
              ? `${tafsirSource.title} — ${tafsirSource.author}`
              : t(tafsirSubtitleKey),
            testID: 'quran-reading-tafsir',
            onPress: () => setQuranReadingMode('tafsir'),
          },
        ]}
      />

      <GlassSegment
        tint={theme.tint}
        onTint={theme.onTint}
        accent={theme.bookmark}
        options={[
          {
            key: 'surah',
            active: browseMode === 'surah',
            icon: 'format-list-numbered-rtl',
            label: t('quran.mode.surah'),
            testID: 'quran-browse-surah',
            onPress: () => handleBrowseModeChange('surah'),
          },
          {
            key: 'juz',
            active: browseMode === 'juz',
            icon: 'auto-stories',
            label: t('quran.mode.juz'),
            testID: 'quran-browse-juz',
            onPress: () => handleBrowseModeChange('juz'),
          },
        ]}
      />

      <View style={[styles.searchContainer, styles.glassSearch, directionalRow]}>
        <MaterialIcons name="search" size={20} color="rgba(255,255,255,0.85)" />
        <LocalizedTextInput
          style={[styles.searchInput, styles.glassSearchInput]}
          placeholder={
            browseMode === 'juz' ? t('quran.search.juzPlaceholder') : t('quran.search.surahPlaceholder')
          }
          placeholderTextColor="rgba(255,255,255,0.7)"
          value={searchQuery}
          onChangeText={setSearchQuery}
          textAlign="center"
        />
        {searchQuery.length > 0 && (
          <Pressable onPress={() => setSearchQuery('')}>
            <MaterialIcons name="close" size={20} color="rgba(255,255,255,0.85)" />
          </Pressable>
        )}
      </View>

      <View testID="quran-list-heading" style={styles.listHeading} pointerEvents="none">
        <View style={[styles.listHeadingDot, { backgroundColor: theme.bookmark }]} />
        <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}66` }]} />
        <CenteredText style={styles.listHeadingText}>
          {browseMode === 'surah'
            ? `${t('quran.mode.surah')} • ${n(filteredSurahs.length)}`
            : `${t('quran.mode.juz')} • ${n(displayedJuzs.length)}`}
        </CenteredText>
        <View style={[styles.listHeadingLine, { backgroundColor: `${theme.bookmark}66` }]} />
        <View style={[styles.listHeadingDot, { backgroundColor: theme.bookmark }]} />
      </View>
    </LinearGradient>
  );

  return (
    <View
      testID="ios-home-ready"
      style={[styles.container, { backgroundColor: (NAAT_GRADIENT[themeMode] || NAAT_GRADIENT.light)[0] }]}
    >
      <StatusBar style="light" />
      {browseMode === 'surah' ? (
        <Animated.FlatList
          data={filteredSurahs}
          keyExtractor={(item) => `surah-${item.number}`}
          renderItem={renderSurah}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={headerContent}
          ListEmptyComponent={
            <CenteredText style={[styles.emptyText, { color: theme.textSecondary }]}>
              {t('common.noResults')}
            </CenteredText>
          }
          contentContainerStyle={styles.listContent}
          style={[styles.list, { backgroundColor: theme.background }]}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          scrollEventThrottle={16}
          removeClippedSubviews={Platform.OS === 'android'}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          getItemLayout={(_, index) =>
            index < 0
              ? { index: 0, length: 0, offset: 0 }
              : {
                  length: TOTAL_ROW_HEIGHT,
                  offset: TOTAL_ROW_HEIGHT * index,
                  index,
                }
          }
          updateCellsBatchingPeriod={50}
          maintainVisibleContentPosition={null}
          contentInsetAdjustmentBehavior="never"
        />
      ) : (
        <Animated.ScrollView
          style={[styles.list, { backgroundColor: theme.background }]}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
        >
          {headerContent}
          <View style={styles.juzListWrapper}>
            <JuzList
              juzItems={displayedJuzs}
              currentPosition={position}
              onPressJuz={(juz) => handleJuzPress(juz.juzNumber)}
            />
          </View>
        </Animated.ScrollView>
      )}

      {/* Search FAB */}
      <SearchButton />
    </View>
  );
}

/** One frosted recipe for every language and every header theme. */
const GLASS_IDLE_BORDER = 'rgba(255,255,255,0.16)';
const GLASS_IDLE_FILL = 'rgba(255,255,255,0.05)';

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerWrapper: {
    marginHorizontal: -Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  header: {
    paddingTop: 60,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 36,
    fontWeight: '700',
    color: '#fff',
    fontFamily: getUthmaniFont(),
    writingDirection: 'rtl',
  },
  headerSubtitle: {
    fontSize: Typography.ui.body,
    color: 'rgba(255,255,255,0.8)',
    marginTop: Spacing.xs,
    fontFamily: 'Vazirmatn',
  },
  headerMotif: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  headerMotifLine: {
    height: 1,
    width: 56,
    opacity: 0.8,
  },
  headerMotifDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  listHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
  },
  listHeadingLine: {
    height: 1,
    width: 48,
  },
  listHeadingText: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
    textAlign: 'center',
  },
  starWatermark: {
    position: 'absolute',
    top: -8,
    left: 6,
    fontSize: 46,
    fontFamily: getUthmaniFont(),
    opacity: 0.13,
  },
  continueSeal: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueCard: {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
    minHeight: 72,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  continueCardPressed: {
    opacity: 0.9,
  },
  continueIconSlot: {
    width: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueInfo: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  continueTitle: {
    width: '100%',
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
    lineHeight: 23,
    textAlign: 'center',
  },
  continueDetails: {
    width: '100%',
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
    lineHeight: 18,
    textAlign: 'center',
  },
  continuePlaySlot: {
    alignItems: 'flex-start',
  },
  searchContainer: {
    alignItems: 'center',
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.ui.body,
    paddingVertical: Spacing.xs,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  glassSearch: {
    minHeight: 48,
    borderRadius: BorderRadius.lg + 4,
    borderWidth: 1,
    borderColor: GLASS_IDLE_BORDER,
    backgroundColor: GLASS_IDLE_FILL,
  },
  glassSearchInput: {
    color: '#fff',
  },
  glassToggle: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    padding: 5,
    gap: 6,
    borderRadius: BorderRadius.lg + 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  glassButton: {
    flex: 1,
    flexDirection: 'row',
    direction: 'ltr',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: GLASS_IDLE_BORDER,
    backgroundColor: GLASS_IDLE_FILL,
    overflow: 'hidden',
  },
  glassButtonShadow: {
    flex: 1,
    height: 46,
    borderRadius: BorderRadius.lg,
  },
  glassButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  /** Top highlight that reads as a glass surface on the selected option. */
  glassSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  glassSheenClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  glassButtonText: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: Typography.ui.subtitle,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
    fontWeight: '600',
    color: 'rgba(255,255,255,0.82)',
    includeFontPadding: false,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: 0,
    paddingBottom: Spacing.xxl,
  },
  separator: {
    height: Spacing.md,
  },
  emptyText: {
    paddingVertical: Spacing.xl,
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn',
  },
  juzListWrapper: {
    paddingHorizontal: 0,
  },
  surahItem: {
    alignItems: 'center',
    height: ITEM_HEIGHT,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    gap: Spacing.md,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  surahItemPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  infoContainer: {
    flex: 1,
    alignItems: 'center', // Center-aligned for surah names
    justifyContent: 'center',
  },
  arabicName: {
    fontSize: Typography.ui.title,
    fontWeight: '600',
    fontFamily: getUthmaniFont(),
    textAlign: 'center',
    writingDirection: 'rtl',
    width: '100%',
  },
  dariName: {
    fontSize: Typography.ui.caption,
    marginTop: 2,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
    writingDirection: 'rtl',
    width: '100%',
  },
  metaContainer: {
    alignItems: 'flex-start', // Far left in RTL
    justifyContent: 'center',
    minWidth: 70,
  },
  metaRow: {
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  ayahCount: {
    fontSize: Typography.ui.caption,
    marginTop: 2,
    fontFamily: 'Vazirmatn',
  },
  continueReading: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
