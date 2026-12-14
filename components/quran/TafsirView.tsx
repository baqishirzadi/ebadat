/**
 * Offline tafsir reader. Source comes from preferences (follow_app or manual pick).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewToken,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { useApp } from '@/context/AppContext';
import { useQuranData } from '@/hooks/useQuranData';
import {
  getDariBoldFontFamily,
  getDariFontFamily,
  getHonorificFontFamily,
  getPashtoBoldFontFamily,
  getPashtoFontFamily,
  getQuranFontFamily,
} from '@/hooks/useFonts';
import type { QuranReaderTokens } from '@/hooks/useQuranReaderSettings';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import type { TafsirPassage, TafsirSourceId, TafsirSurahData } from '@/types/quran';
import { toArabicNumerals } from '@/data/surahNames';
import {
  defaultTafsirSourceForLanguage,
  findTafsirPassageIndexForAyah,
  getTafsirSource,
  getTafsirSurah,
  isTafsirSourceId,
} from '@/utils/tafsirCatalog';
import {
  attributionRepeatsAuthor,
  splitTafsirHonorifics,
  splitTafsirParagraph,
} from '@/utils/tafsirText';
import { keepWaqfMarks, splitLeadingBismillah } from '@/utils/quranText';
import { useI18n } from '@/utils/i18n/useI18n';
import { QuranAyahArabic } from './QuranAyahArabic';

type ListItem =
  | { key: string; kind: 'header' }
  | { key: string; kind: 'intro' }
  | { key: string; kind: 'passage'; passage: TafsirPassage; index: number }
  | { key: string; kind: 'unavailable' };

interface TafsirViewProps {
  surahNumber: number;
  initialAyah?: number;
  jumpToken?: string;
  onPlayAyah?: (surah: number, ayah: number) => void;
  onAyahChange?: (surah: number, ayah: number) => void;
  onSwitchToTranslation?: () => void;
  onSwitchToHifz15?: () => void;
  activePlayingAyah?: number | null;
  /** True while audio is actively playing (false when paused on an ayah). */
  isPlaying?: boolean;
  contentPaddingTop?: number;
  contentPaddingBottom?: number;
  readerTokens?: QuranReaderTokens;
}

/** Comfortable long-form commentary spacing (Dari/Pashto prose). */
const COMMENTARY_LINE_HEIGHT = 2.08;
const androidCommentaryPad = Platform.OS === 'android' ? ({ includeFontPadding: true } as const) : null;
const FALLBACK_ITEM_HEIGHT = 220;
/** Passage card flush under the reader header (Arabic first). */
const FOLLOW_VIEW_POSITION = 0;

function formatAyahRange(start: number, end: number, useEastern: boolean): string {
  const format = (value: number) => (useEastern ? toArabicNumerals(value) : String(value));
  return start === end ? format(start) : `${format(start)}–${format(end)}`;
}

function listIndexForPassage(passageIndex: number): number {
  return passageIndex + 2;
}

function withHexAlpha(color: string, alpha: string): string {
  if (/^#[0-9A-Fa-f]{6}$/.test(color)) return `${color}${alpha}`;
  return color;
}

/** Physical-right RTL isolate (same idea as QuranText, for commentary titles/body). */
function RtlProse({ children, style }: { children: React.ReactNode; style?: TextStyle | TextStyle[] }) {
  return (
    <View style={styles.rtlIsolate}>
      <Text style={[styles.rtlProseBase, style]}>{children}</Text>
    </View>
  );
}

function RtlBlock({
  children,
  style,
  testID,
  onLayout,
}: {
  children: React.ReactNode;
  style?: object | object[];
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  return (
    <View testID={testID} style={[styles.rtlIsolate, style]} onLayout={onLayout}>
      {children}
    </View>
  );
}

export const TafsirView = React.memo(function TafsirView({
  surahNumber,
  initialAyah = 1,
  jumpToken,
  onPlayAyah,
  onAyahChange,
  onSwitchToTranslation,
  onSwitchToHifz15,
  activePlayingAyah = null,
  isPlaying = false,
  contentPaddingTop = 0,
  contentPaddingBottom = 0,
  readerTokens,
}: TafsirViewProps) {
  const { theme, state } = useApp();
  const { t, language } = useI18n();
  const { getSurah } = useQuranData();
  // Ensure honorific ligature face is available (FD40+ not in Vazirmatn).
  const [honorificFontsLoaded] = useFonts({
    'Scheherazade New': require('../../assets/fonts/ScheherazadeNew-Regular.ttf'),
    ScheherazadeNew: require('../../assets/fonts/ScheherazadeNew-Regular.ttf'),
    'ScheherazadeNew-Regular': require('../../assets/fonts/ScheherazadeNew-Regular.ttf'),
  });
  const listRef = useRef<FlatList<ListItem>>(null);
  const lastReportedAyahRef = useRef<number | null>(null);
  const activePlayingAyahRef = useRef<number | null>(activePlayingAyah);
  activePlayingAyahRef.current = activePlayingAyah;
  const lastFollowedAyahRef = useRef<number | null>(null);
  /** Ayah we still need to pin under the header; cleared only after a successful jump. */
  const pendingFollowAyahRef = useRef<number | null>(null);
  const pendingFollowAnimatedRef = useRef(false);
  /**
   * When opening tafsir from a tapped ayah while another ayah in the same surah
   * is playing, keep the open target until playback advances.
   */
  const openSeedPlayingRef = useRef<number | null>(null);
  const itemHeightsRef = useRef<Map<number, number>>(new Map());
  const listPaddingTop = contentPaddingTop + Spacing.sm;

  const sourceId = (
    isTafsirSourceId(state.preferences.tafsirSourceId)
      ? state.preferences.tafsirSourceId
      : defaultTafsirSourceForLanguage(state.preferences.appLanguage)
  ) as TafsirSourceId;
  const source = useMemo(() => getTafsirSource(sourceId), [sourceId]);

  const [tafsir, setTafsir] = useState<TafsirSurahData | null>(null);
  const [localReady, setLocalReady] = useState(false);
  const [loading, setLoading] = useState(true);

  const surah = useMemo(() => getSurah(surahNumber), [getSurah, surahNumber]);
  const isPashtoSource = source?.language === 'pashto';
  const commentaryFontFamily = isPashtoSource
    ? getPashtoFontFamily(state.preferences.pashtoFont)
    : getDariFontFamily(state.preferences.dariFont);
  const commentaryBoldFontFamily = isPashtoSource
    ? getPashtoBoldFontFamily(state.preferences.pashtoFont)
    : getDariBoldFontFamily(state.preferences.dariFont);
  const quranFontFamily = getQuranFontFamily(state.preferences.quranFont);
  const arabicSize = Typography.arabic[state.preferences.arabicFontSize];
  const translationSize = Typography.translation[state.preferences.translationFontSize];
  const commentaryLineHeight = Math.round(translationSize * COMMENTARY_LINE_HEIGHT);
  const lineHeightRatio = readerTokens?.lineHeightRatio ?? 2.1;
  const arabicLineHeight = Math.round(arabicSize * lineHeightRatio);
  const arabicColor = readerTokens?.arabic ?? theme.arabicText;
  const translationColor = readerTokens?.translation ?? theme.translationText;
  const dividerColor = readerTokens?.divider ?? theme.divider;
  const surfaceColor = readerTokens?.surface ?? theme.surface;
  const accentColor = readerTokens?.accent ?? theme.primary;
  const useEastern = language === 'dari' || language === 'pashto' || language === 'arabic';
  const authorLine = source?.author ?? tafsir?.author ?? '';
  const attributionLine = source?.attribution ?? '';
  const showAttribution = Boolean(attributionLine) && !attributionRepeatsAuthor(authorLine, attributionLine);

  const honorificFontFamily = getHonorificFontFamily();
  // Keep ligatures near body size so FD40+ glyphs stay readable and match ﷺ/ﷻ.
  const honorificSize = Math.max(13, Math.round(translationSize * 0.92));
  const honorificLineHeight = Math.round(commentaryLineHeight * 1.02);

  const bodyStyle = useMemo<TextStyle>(() => ({
    color: translationColor,
    fontSize: translationSize,
    fontFamily: commentaryFontFamily,
    lineHeight: commentaryLineHeight,
    ...androidCommentaryPad,
  }), [commentaryFontFamily, commentaryLineHeight, translationColor, translationSize]);

  const boldLabelStyle = useMemo<TextStyle>(() => ({
    color: accentColor,
    fontSize: translationSize,
    fontFamily: commentaryBoldFontFamily,
    lineHeight: commentaryLineHeight,
    ...androidCommentaryPad,
  }), [accentColor, commentaryBoldFontFamily, commentaryLineHeight, translationSize]);

  const honorificStyle = useMemo<TextStyle>(() => ({
    color: translationColor,
    fontSize: honorificSize,
    fontFamily: honorificFontsLoaded ? honorificFontFamily : commentaryFontFamily,
    lineHeight: honorificLineHeight,
    ...androidCommentaryPad,
  }), [
    commentaryFontFamily,
    honorificFontFamily,
    honorificFontsLoaded,
    honorificLineHeight,
    honorificSize,
    translationColor,
  ]);

  const reloadLocal = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getTafsirSurah(sourceId, surahNumber);
      setTafsir(data);
      setLocalReady(Boolean(data));
    } finally {
      setLoading(false);
    }
  }, [sourceId, surahNumber]);

  useEffect(() => {
    void reloadLocal();
  }, [reloadLocal, jumpToken]);

  useEffect(() => {
    itemHeightsRef.current.clear();
  }, [jumpToken, sourceId, surahNumber]);

  const items = useMemo<ListItem[]>(() => {
    if (!localReady || !tafsir) {
      return [{ key: 'unavailable', kind: 'unavailable' }];
    }
    return [
      { key: 'header', kind: 'header' },
      { key: 'intro', kind: 'intro' },
      ...tafsir.passages.map((passage, index) => ({
        key: `passage-${passage.ayahStart}-${passage.ayahEnd}`,
        kind: 'passage' as const,
        passage,
        index,
      })),
    ];
  }, [localReady, tafsir]);

  const offsetForIndex = useCallback((index: number) => {
    // Sum of row heights only. contentContainerStyle.paddingTop clears the absolute
    // reader chrome at rest; for mid-list jumps we subtract that padding via viewOffset
    // / scrollToOffset so the passage sits under the bar instead of beneath it.
    let offset = 0;
    for (let i = 0; i < index; i += 1) {
      offset += itemHeightsRef.current.get(i) ?? FALLBACK_ITEM_HEIGHT;
    }
    return offset;
  }, []);

  const heightsReadyThrough = useCallback((index: number) => {
    for (let i = 0; i <= index; i += 1) {
      if (!itemHeightsRef.current.has(i)) return false;
    }
    return true;
  }, []);

  const markFollowSucceeded = useCallback((ayah: number) => {
    lastFollowedAyahRef.current = ayah;
    if (pendingFollowAyahRef.current === ayah) {
      pendingFollowAyahRef.current = null;
    }
  }, []);

  const attemptPendingFollow = useCallback(() => {
    if (!tafsir || !localReady) return;
    const ayahNumber = pendingFollowAyahRef.current;
    if (ayahNumber == null) return;
    const passageIndex = findTafsirPassageIndexForAyah(tafsir, ayahNumber);
    const index = listIndexForPassage(passageIndex);
    if (index < 0 || index >= items.length) return;
    const animated = pendingFollowAnimatedRef.current;

    // Prefer measured offset once the prefix is laid out — scrollToIndex alone
    // often fails for mid-surah jumps before those rows exist. Estimated
    // offsets before heights settle land mid-surah on the wrong passage.
    if (!heightsReadyThrough(index)) {
      try {
        listRef.current?.scrollToIndex({
          index,
          animated,
          viewPosition: FOLLOW_VIEW_POSITION,
          viewOffset: listPaddingTop,
        });
      } catch {
        // Wait for onLayout / onScrollToIndexFailed to re-attempt.
      }
      return;
    }

    try {
      listRef.current?.scrollToOffset({
        offset: Math.max(0, offsetForIndex(index)),
        animated,
      });
      markFollowSucceeded(ayahNumber);
    } catch {
      lastFollowedAyahRef.current = null;
      try {
        listRef.current?.scrollToIndex({
          index,
          animated: false,
          viewPosition: FOLLOW_VIEW_POSITION,
          viewOffset: listPaddingTop,
        });
      } catch {
        // Layout retry will run after rememberItemHeight.
      }
    }
  }, [heightsReadyThrough, items.length, listPaddingTop, localReady, markFollowSucceeded, offsetForIndex, tafsir]);

  const requestFollowAyah = useCallback((ayahNumber: number, animated: boolean) => {
    pendingFollowAyahRef.current = ayahNumber;
    pendingFollowAnimatedRef.current = animated;
    lastFollowedAyahRef.current = null;
    attemptPendingFollow();
  }, [attemptPendingFollow]);

  const rememberItemHeight = useCallback((index: number, height: number) => {
    if (!Number.isFinite(height) || height <= 0) return;
    const prev = itemHeightsRef.current.get(index);
    if (prev != null && Math.abs(prev - height) < 1) return;
    itemHeightsRef.current.set(index, height);
    if (pendingFollowAyahRef.current != null) {
      requestAnimationFrame(() => attemptPendingFollow());
    }
  }, [attemptPendingFollow]);

  const reportAyah = useCallback((ayah: number) => {
    if (lastReportedAyahRef.current === ayah) return;
    lastReportedAyahRef.current = ayah;
    onAyahChange?.(surahNumber, ayah);
  }, [onAyahChange, surahNumber]);

  useEffect(() => {
    if (!localReady || !tafsir) return;
    reportAyah(activePlayingAyah != null && activePlayingAyah > 0 ? activePlayingAyah : initialAyah);
  }, [activePlayingAyah, initialAyah, localReady, reportAyah, tafsir]);

  // Mode-switch / jumpToken: land on the route/forced ayah (chip or row bridge).
  useEffect(() => {
    if (!localReady || !tafsir) return;
    // Seed the playing ayah even when it matches the landing ayah so the
    // follow effect does not fire a second animated scroll on the same row.
    if (activePlayingAyah != null && activePlayingAyah > 0) {
      openSeedPlayingRef.current = activePlayingAyah;
    } else {
      openSeedPlayingRef.current = null;
    }
    const frame = requestAnimationFrame(() => {
      requestFollowAyah(initialAyah, false);
      if (activePlayingAyah != null && activePlayingAyah === initialAyah) {
        lastFollowedAyahRef.current = activePlayingAyah;
      }
    });
    return () => cancelAnimationFrame(frame);
    // Only re-jump on open/reload — playback follow has its own effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: jumpToken + initialAyah open
  }, [jumpToken, initialAyah, localReady, requestFollowAyah, tafsir]);

  useEffect(() => {
    if (!localReady || !tafsir || activePlayingAyah == null) return;
    // Row bridge / mode chip: stay on the seeded ayah until audio advances.
    if (openSeedPlayingRef.current === activePlayingAyah) return;
    openSeedPlayingRef.current = null;
    if (lastFollowedAyahRef.current === activePlayingAyah && pendingFollowAyahRef.current == null) {
      return;
    }
    requestFollowAyah(activePlayingAyah, true);
  }, [activePlayingAyah, localReady, requestFollowAyah, tafsir]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (activePlayingAyahRef.current != null) return;
    const passage = viewableItems.find((token) => token.isViewable && token.item?.kind === 'passage');
    if (!passage?.item || passage.item.kind !== 'passage') return;
    const ayah = passage.item.passage.ayahStart;
    if (lastReportedAyahRef.current === ayah) return;
    lastReportedAyahRef.current = ayah;
    onAyahChange?.(surahNumber, ayah);
  }).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 35 }).current;

  const playAyahFromPassage = useCallback((passage: TafsirPassage) => {
    const playing = activePlayingAyahRef.current;
    const ayah =
      playing != null && playing >= passage.ayahStart && playing <= passage.ayahEnd
        ? playing
        : passage.ayahStart;
    onPlayAyah?.(surahNumber, ayah);
  }, [onPlayAyah, surahNumber]);

  const renderHonorificRichText = useCallback((text: string) => {
    return splitTafsirHonorifics(text).map((piece, index) =>
      piece.kind === 'honorific' ? (
        <Text key={`h-${index}`} style={honorificStyle}>
          {piece.value}
        </Text>
      ) : (
        <Text key={`t-${index}`} style={bodyStyle}>
          {piece.value}
        </Text>
      ),
    );
  }, [bodyStyle, honorificStyle]);

  const renderCommentaryParagraph = useCallback((paragraph: string, key: string) => {
    const parts = splitTafsirParagraph(paragraph);
    const lead = parts.bullet ? '• ' : '';
    return (
      <View key={key} style={[styles.paragraphRow, parts.bullet && styles.bulletRow]}>
        {parts.label ? (
          <RtlProse style={bodyStyle}>
            {lead}
            <Text style={boldLabelStyle}>{parts.label} </Text>
            {renderHonorificRichText(parts.body)}
          </RtlProse>
        ) : (
          <RtlProse style={bodyStyle}>
            {lead ? <Text style={bodyStyle}>{lead}</Text> : null}
            {renderHonorificRichText(parts.body)}
          </RtlProse>
        )}
      </View>
    );
  }, [bodyStyle, boldLabelStyle, renderHonorificRichText]);

  const renderAyahArabic = useCallback(
    (ayahStart: number, ayahEnd: number, highlightAyah: number | null, live: boolean) => {
      if (!surah) return null;
      const ayahs = surah.ayahs.filter(
        (ayah) => ayah.number >= ayahStart && ayah.number <= ayahEnd,
      );
      // Playing ayah first so the card opens on the verse being heard.
      const ordered =
        highlightAyah != null && highlightAyah > 0
          ? [
              ...ayahs.filter((ayah) => ayah.number === highlightAyah),
              ...ayahs.filter((ayah) => ayah.number !== highlightAyah),
            ]
          : ayahs;
      return ordered.map((ayah) => {
        const isActive = highlightAyah === ayah.number;
        const washAlpha = live ? '18' : '0C';
        const borderAlpha = live ? '72' : '40';
        const cleaned = keepWaqfMarks(ayah.text);
        const { bismillah, body } = splitLeadingBismillah(
          cleaned,
          surahNumber,
          ayah.number,
        );
        return (
          <View
            key={ayah.number}
            style={[
              styles.ayahBlock,
              bismillah ? styles.ayahBlockSplit : null,
              isActive && {
                backgroundColor: withHexAlpha(accentColor, washAlpha),
                borderColor: withHexAlpha(accentColor, borderAlpha),
                borderWidth: 1,
                borderRadius: BorderRadius.md,
                paddingHorizontal: 8,
                paddingVertical: 8,
              },
            ]}
          >
            {bismillah ? (
              <QuranAyahArabic
                text={bismillah}
                fontFamily={quranFontFamily}
                fontKey={state.preferences.quranFont}
                fontSize={arabicSize}
                lineHeight={arabicLineHeight}
                color={arabicColor}
              />
            ) : null}
            <QuranAyahArabic
              text={body}
              ayahNumber={ayah.number}
              fontFamily={quranFontFamily}
              fontKey={state.preferences.quranFont}
              fontSize={arabicSize}
              lineHeight={arabicLineHeight}
              color={arabicColor}
              numberColor={theme.ayahNumber}
              numberFillColor={surfaceColor}
            />
          </View>
        );
      });
    },
    [
      accentColor,
      arabicColor,
      arabicLineHeight,
      arabicSize,
      quranFontFamily,
      state.preferences.quranFont,
      surfaceColor,
      surah,
      surahNumber,
      theme.ayahNumber,
    ],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: ListItem; index: number }) => {
      const onItemLayout = (event: LayoutChangeEvent) => {
        rememberItemHeight(index, event.nativeEvent.layout.height);
      };

      if (item.kind === 'unavailable') {
        return (
          <View
            onLayout={onItemLayout}
            style={[styles.unavailableCard, { backgroundColor: surfaceColor, borderColor: dividerColor }]}
          >
            <RtlProse style={[styles.unavailableTitle, { color: readerTokens?.text ?? theme.text, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.unavailableTitle')}
            </RtlProse>
            <RtlProse style={[styles.unavailableBody, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}>
              {t('quran.tafsir.unavailableBody')}
            </RtlProse>
            <View style={styles.unavailableActions}>
              <Pressable
                testID="quran-tafsir-fallback-hifz"
                onPress={onSwitchToHifz15}
                style={[styles.fallbackButtonOutline, { borderColor: accentColor }]}
              >
                <Text style={[styles.fallbackButtonOutlineText, { color: accentColor }]}>
                  {t('quran.reading.hifz16.chip')}
                </Text>
              </Pressable>
              <Pressable
                testID="quran-tafsir-fallback-translation"
                onPress={onSwitchToTranslation}
                style={[styles.fallbackButtonOutline, { borderColor: accentColor }]}
              >
                <Text style={[styles.fallbackButtonOutlineText, { color: accentColor }]}>
                  {t('quran.reading.translation')}
                </Text>
              </Pressable>
            </View>
          </View>
        );
      }

      if (item.kind === 'header') {
        return (
          <RtlBlock onLayout={onItemLayout} style={styles.headerBlock}>
            <RtlProse
              style={[styles.bookTitle, { color: accentColor, fontFamily: commentaryBoldFontFamily }]}
            >
              {source?.title ?? ''}
            </RtlProse>
            {authorLine ? (
              <RtlProse
                style={[styles.bookAuthor, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}
              >
                {authorLine}
              </RtlProse>
            ) : null}
            {showAttribution ? (
              <RtlProse
                style={[styles.bookAttribution, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}
              >
                {attributionLine}
              </RtlProse>
            ) : null}
          </RtlBlock>
        );
      }

      if (item.kind === 'intro') {
        const intro = (tafsir as TafsirSurahData).intro;
        if (!intro.length) {
          return <View onLayout={onItemLayout} style={{ height: 8 }} />;
        }
        return (
          <RtlBlock
            onLayout={onItemLayout}
            style={[styles.introCard, { backgroundColor: surfaceColor, borderColor: dividerColor }]}
          >
            <RtlProse style={[styles.sectionLabel, { color: accentColor, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.intro')}
            </RtlProse>
            {intro.map((paragraph, introIndex) => renderCommentaryParagraph(paragraph, `intro-${introIndex}`))}
          </RtlBlock>
        );
      }

      const { passage } = item;
      const passageHasActive =
        activePlayingAyah != null
        && activePlayingAyah >= passage.ayahStart
        && activePlayingAyah <= passage.ayahEnd;
      const live = passageHasActive && isPlaying;
      const paused = passageHasActive && !isPlaying;
      const cardWash = live
        ? withHexAlpha(accentColor, '12')
        : paused
          ? withHexAlpha(accentColor, '08')
          : 'transparent';
      const railColor = live ? accentColor : withHexAlpha(accentColor, '66');
      const badgeLive = passageHasActive;
      const showPauseIcon = live;

      return (
        <RtlBlock
          testID={`quran-tafsir-passage-${surahNumber}-${passage.ayahStart}`}
          onLayout={onItemLayout}
          style={[
            styles.passageCard,
            {
              borderBottomColor: dividerColor,
              backgroundColor: cardWash,
            },
            passageHasActive && styles.passageCardActive,
          ]}
        >
          {passageHasActive ? (
            <View
              pointerEvents="none"
              style={[
                styles.accentRail,
                { backgroundColor: railColor, opacity: live ? 1 : 0.55 },
              ]}
            />
          ) : null}

          {/* Arabic first under the reader header; play/badge and Persian follow. */}
          {renderAyahArabic(
            passage.ayahStart,
            passage.ayahEnd,
            passageHasActive ? activePlayingAyah : null,
            live,
          )}

          <View style={styles.passageHeader}>
            <Pressable
              testID={`quran-tafsir-play-${surahNumber}-${passage.ayahStart}`}
              onPress={() => playAyahFromPassage(passage)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('quran.reader.play')}
              style={styles.playButton}
            >
              <MaterialIcons
                name={showPauseIcon ? 'pause-circle-filled' : 'play-circle-filled'}
                size={26}
                color={passageHasActive ? (live ? theme.playing : accentColor) : theme.icon}
              />
            </Pressable>
            {passage.ayahStart !== passage.ayahEnd ? (
              <View
                style={[
                  styles.ayahBadge,
                  {
                    backgroundColor: badgeLive
                      ? withHexAlpha(accentColor, live ? '22' : '14')
                      : surfaceColor,
                    borderColor: badgeLive
                      ? withHexAlpha(accentColor, live ? '88' : '55')
                      : dividerColor,
                  },
                ]}
              >
                <Text style={[styles.ayahBadgeText, { color: accentColor }]}>
                  {formatAyahRange(passage.ayahStart, passage.ayahEnd, useEastern)}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.commentaryBlock, { borderTopColor: dividerColor }]}>
            {passage.paragraphs.map((paragraph, paragraphIndex) =>
              renderCommentaryParagraph(paragraph, `${passage.ayahStart}-${paragraphIndex}`),
            )}
          </View>
        </RtlBlock>
      );
    },
    [
      accentColor,
      activePlayingAyah,
      attributionLine,
      authorLine,
      commentaryBoldFontFamily,
      commentaryFontFamily,
      dividerColor,
      isPlaying,
      onSwitchToHifz15,
      onSwitchToTranslation,
      playAyahFromPassage,
      readerTokens?.text,
      readerTokens?.textSecondary,
      rememberItemHeight,
      renderAyahArabic,
      renderCommentaryParagraph,
      showAttribution,
      source?.title,
      surfaceColor,
      surahNumber,
      t,
      tafsir,
      theme.icon,
      theme.playing,
      theme.text,
      theme.textSecondary,
      useEastern,
    ],
  );

  if (loading) {
    return (
      <View style={[styles.loading, { paddingTop: contentPaddingTop + 40 }]}>
        <ActivityIndicator color={accentColor} />
      </View>
    );
  }

  return (
    <FlatList
      ref={listRef}
      testID="quran-tafsir-list"
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      onScrollToIndexFailed={({ index }) => {
        // Keep pending so layout / follow effect can retry — never settle on a 220×index guess.
        lastFollowedAyahRef.current = null;
        listRef.current?.scrollToOffset({
          offset: Math.max(0, offsetForIndex(index)),
          animated: false,
        });
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            attemptPendingFollow();
          });
        });
      }}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={viewabilityConfig}
      contentContainerStyle={{
        paddingTop: listPaddingTop,
        paddingBottom: contentPaddingBottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
      initialNumToRender={Math.max(
        8,
        listIndexForPassage(findTafsirPassageIndexForAyah(tafsir, initialAyah)) + 2,
      )}
      maxToRenderPerBatch={8}
      windowSize={11}
      removeClippedSubviews={false}
    />
  );
});

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
  },
  rtlIsolate: {
    width: '100%',
    alignSelf: 'stretch',
    direction: 'ltr',
  },
  rtlProseBase: {
    textAlign: 'right',
    writingDirection: 'rtl',
    width: '100%',
    ...(Platform.OS === 'android' ? { includeFontPadding: true } : null),
  },
  headerBlock: {
    paddingVertical: Spacing.md,
    gap: 8,
  },
  bookTitle: {
    fontSize: 20,
    lineHeight: 32,
  },
  bookAuthor: {
    fontSize: 14,
    lineHeight: 24,
  },
  bookAttribution: {
    fontSize: 12,
    lineHeight: 20,
    marginTop: 2,
  },
  introCard: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 16,
  },
  sectionLabel: {
    fontSize: 16,
    lineHeight: 26,
    marginBottom: 4,
  },
  passageCard: {
    position: 'relative',
    paddingVertical: Spacing.lg,
    paddingRight: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
    overflow: 'visible',
  },
  passageCardActive: {
    borderRadius: BorderRadius.md,
    marginVertical: 2,
  },
  accentRail: {
    position: 'absolute',
    top: 8,
    bottom: 8,
    right: 0,
    width: 3,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  passageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playButton: {
    padding: 2,
  },
  ayahBadge: {
    minWidth: 42,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  ayahBadgeText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 13,
    writingDirection: 'rtl',
  },
  ayahBlock: {
    marginBottom: 6,
  },
  ayahBlockSplit: {
    gap: 8,
  },
  commentaryBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
    gap: 16,
  },
  paragraphRow: {
    width: '100%',
  },
  bulletRow: {
    paddingRight: Spacing.sm,
  },
  unavailableCard: {
    marginTop: Spacing.xl,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  unavailableTitle: {
    fontSize: 17,
    lineHeight: 28,
  },
  unavailableBody: {
    fontSize: 14,
    lineHeight: 26,
  },
  unavailableActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  fallbackButtonOutline: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackButtonOutlineText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 13,
  },
});
