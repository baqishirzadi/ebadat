/**
 * Offline tafsir reader. Source comes from preferences (follow_app or manual pick).
 * Passages are windowed from the landing ayah (like MushafView) so deep jumps
 * do not mount the whole surah. Playback follow is per-passage, not per-ayah.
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
import { BorderRadius, Spacing, Typography, type QuranFontFamily } from '@/constants/theme';
import type { Surah, TafsirPassage, TafsirSourceId, TafsirSurahData } from '@/types/quran';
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
  | { key: string; kind: 'passage'; passage: TafsirPassage; passageIndex: number }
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
/** How many earlier passages to reveal when the reader scrolls toward the start. */
const WINDOW_PREPEND_CHUNK = 12;

function formatAyahRange(start: number, end: number, useEastern: boolean): string {
  const format = (value: number) => (useEastern ? toArabicNumerals(value) : String(value));
  return start === end ? format(start) : `${format(start)}–${format(end)}`;
}

function listIndexForPassage(passageIndex: number, windowStart: number): number {
  if (windowStart === 0) return passageIndex + 2;
  return passageIndex - windowStart;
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

type PassageCardProps = {
  passage: TafsirPassage;
  surahNumber: number;
  surah: Surah | undefined;
  activePlayingAyah: number | null;
  isPlaying: boolean;
  accentColor: string;
  arabicColor: string;
  arabicLineHeight: number;
  arabicSize: number;
  quranFontFamily: string;
  quranFont: QuranFontFamily;
  surfaceColor: string;
  dividerColor: string;
  ayahNumberColor: string;
  themePlaying: string;
  themeIcon: string;
  useEastern: boolean;
  bodyStyle: TextStyle;
  boldLabelStyle: TextStyle;
  honorificStyle: TextStyle;
  playLabel: string;
  onPlay: (passage: TafsirPassage) => void;
};

const TafsirPassageCard = React.memo(function TafsirPassageCard({
  passage,
  surahNumber,
  surah,
  activePlayingAyah,
  isPlaying,
  accentColor,
  arabicColor,
  arabicLineHeight,
  arabicSize,
  quranFontFamily,
  quranFont,
  surfaceColor,
  dividerColor,
  ayahNumberColor,
  themePlaying,
  themeIcon,
  useEastern,
  bodyStyle,
  boldLabelStyle,
  honorificStyle,
  playLabel,
  onPlay,
}: PassageCardProps) {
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
  const washAlpha = live ? '18' : '0C';
  const borderAlpha = live ? '72' : '40';

  const ayahs = useMemo(() => {
    if (!surah) return [];
    return surah.ayahs.filter(
      (ayah) => ayah.number >= passage.ayahStart && ayah.number <= passage.ayahEnd,
    );
  }, [passage.ayahEnd, passage.ayahStart, surah]);

  const renderHonorificRichText = (text: string) =>
    splitTafsirHonorifics(text).map((piece, index) =>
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

  const renderCommentaryParagraph = (paragraph: string, key: string) => {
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
  };

  return (
    <RtlBlock
      testID={`quran-tafsir-passage-${surahNumber}-${passage.ayahStart}`}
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

      {ayahs.map((ayah) => {
        const isActive = passageHasActive && activePlayingAyah === ayah.number;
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
                fontKey={quranFont}
                fontSize={arabicSize}
                lineHeight={arabicLineHeight}
                color={arabicColor}
              />
            ) : null}
            <QuranAyahArabic
              text={body}
              ayahNumber={ayah.number}
              fontFamily={quranFontFamily}
              fontKey={quranFont}
              fontSize={arabicSize}
              lineHeight={arabicLineHeight}
              color={arabicColor}
              numberColor={ayahNumberColor}
              numberFillColor={surfaceColor}
            />
          </View>
        );
      })}

      <View style={styles.passageHeader}>
        <Pressable
          testID={`quran-tafsir-play-${surahNumber}-${passage.ayahStart}`}
          onPress={() => onPlay(passage)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={playLabel}
          style={styles.playButton}
        >
          <MaterialIcons
            name={showPauseIcon ? 'pause-circle-filled' : 'play-circle-filled'}
            size={26}
            color={passageHasActive ? (live ? themePlaying : accentColor) : themeIcon}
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
});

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
  const lastFollowedPassageRef = useRef<number | null>(null);
  /** Ayah we still need to pin under the header; cleared only after a successful jump. */
  const pendingFollowAyahRef = useRef<number | null>(null);
  const pendingFollowAnimatedRef = useRef(false);
  /**
   * When opening tafsir from a tapped ayah while another ayah in the same surah
   * is playing, keep the open target until playback advances.
   */
  const openSeedPlayingRef = useRef<number | null>(null);
  const itemHeightsRef = useRef<Map<number, number>>(new Map());
  const prependArmedRef = useRef(true);
  /** Blocks onStartReached while the landing window is still settling. */
  const landingHoldAyahRef = useRef<number | null>(null);
  const windowStartRef = useRef(0);
  const onAyahChangeRef = useRef(onAyahChange);
  onAyahChangeRef.current = onAyahChange;
  const surahNumberRef = useRef(surahNumber);
  surahNumberRef.current = surahNumber;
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
  const [windowStart, setWindowStart] = useState(0);
  /** False until the open/jump effect pins windowStart to the landing passage. */
  const [landingReady, setLandingReady] = useState(false);
  windowStartRef.current = windowStart;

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
    setLandingReady(false);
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
  }, [reloadLocal]);

  useEffect(() => {
    setLandingReady(false);
  }, [jumpToken, initialAyah]);

  useEffect(() => {
    itemHeightsRef.current.clear();
  }, [jumpToken, sourceId, surahNumber, windowStart]);

  const items = useMemo<ListItem[]>(() => {
    if (!localReady || !tafsir) {
      return [{ key: 'unavailable', kind: 'unavailable' }];
    }
    const passages = tafsir.passages.slice(windowStart).map((passage, offset) => ({
      key: `passage-${passage.ayahStart}-${passage.ayahEnd}`,
      kind: 'passage' as const,
      passage,
      passageIndex: windowStart + offset,
    }));
    if (windowStart === 0) {
      return [
        { key: 'header', kind: 'header' },
        { key: 'intro', kind: 'intro' },
        ...passages,
      ];
    }
    return passages;
  }, [localReady, tafsir, windowStart]);

  const offsetForIndex = useCallback((index: number) => {
    let offset = 0;
    for (let i = 0; i < index; i += 1) {
      offset += itemHeightsRef.current.get(i) ?? FALLBACK_ITEM_HEIGHT;
    }
    return offset;
  }, []);

  const markFollowSucceeded = useCallback((ayah: number, passageIndex: number) => {
    lastFollowedAyahRef.current = ayah;
    lastFollowedPassageRef.current = passageIndex;
    if (pendingFollowAyahRef.current === ayah) {
      pendingFollowAyahRef.current = null;
    }
  }, []);

  const attemptPendingFollow = useCallback(() => {
    if (!tafsir || !localReady) return;
    const ayahNumber = pendingFollowAyahRef.current;
    if (ayahNumber == null) return;
    const passageIndex = findTafsirPassageIndexForAyah(tafsir, ayahNumber);
    const start = windowStartRef.current;
    if (passageIndex < start) {
      setWindowStart(passageIndex);
      markFollowSucceeded(ayahNumber, passageIndex);
      return;
    }
    const index = listIndexForPassage(passageIndex, start);
    if (index < 0 || index >= items.length) return;
    const animated = pendingFollowAnimatedRef.current;
    try {
      listRef.current?.scrollToIndex({
        index,
        animated,
        viewPosition: FOLLOW_VIEW_POSITION,
        viewOffset: listPaddingTop,
      });
      markFollowSucceeded(ayahNumber, passageIndex);
    } catch {
      lastFollowedAyahRef.current = null;
      try {
        listRef.current?.scrollToOffset({
          offset: Math.max(0, offsetForIndex(index)),
          animated: false,
        });
        markFollowSucceeded(ayahNumber, passageIndex);
      } catch {
        // Layout retry via onScrollToIndexFailed.
      }
    }
  }, [items.length, listPaddingTop, localReady, markFollowSucceeded, offsetForIndex, tafsir]);

  const requestFollowAyah = useCallback((ayahNumber: number, animated: boolean) => {
    if (!tafsir) return;
    const passageIndex = findTafsirPassageIndexForAyah(tafsir, ayahNumber);
    // Same multi-ayah passage: update highlight only — do not yank scroll.
    if (lastFollowedPassageRef.current === passageIndex) {
      lastFollowedAyahRef.current = ayahNumber;
      pendingFollowAyahRef.current = null;
      return;
    }
    pendingFollowAyahRef.current = ayahNumber;
    pendingFollowAnimatedRef.current = animated;
    lastFollowedAyahRef.current = null;
    attemptPendingFollow();
  }, [attemptPendingFollow, tafsir]);

  const rememberItemHeight = useCallback((index: number, height: number) => {
    if (!Number.isFinite(height) || height <= 0) return;
    const prev = itemHeightsRef.current.get(index);
    if (prev != null && Math.abs(prev - height) < 1) return;
    itemHeightsRef.current.set(index, height);
  }, []);

  const reportAyah = useCallback((ayah: number) => {
    if (lastReportedAyahRef.current === ayah) return;
    lastReportedAyahRef.current = ayah;
    onAyahChangeRef.current?.(surahNumber, ayah);
  }, [surahNumber]);

  useEffect(() => {
    if (!localReady || !tafsir) return;
    reportAyah(activePlayingAyah != null && activePlayingAyah > 0 ? activePlayingAyah : initialAyah);
  }, [activePlayingAyah, initialAyah, localReady, reportAyah, tafsir]);

  const releaseLandingHold = useCallback(() => {
    if (landingHoldAyahRef.current == null) return;
    landingHoldAyahRef.current = null;
  }, []);

  // Mode-switch / jumpToken: window at the landing passage so deep opens stay cheap.
  useEffect(() => {
    if (!localReady || !tafsir) return;
    const landingAyah = Math.max(1, Number(initialAyah) || 1);
    if (activePlayingAyah != null && activePlayingAyah > 0) {
      openSeedPlayingRef.current = activePlayingAyah;
    } else {
      openSeedPlayingRef.current = null;
    }
    const passageIndex = findTafsirPassageIndexForAyah(tafsir, landingAyah);
    // Hold before enabling onStartReached — first layout is inside the start
    // threshold and would prepend away from the landing passage.
    landingHoldAyahRef.current = landingAyah;
    prependArmedRef.current = false;
    setWindowStart(passageIndex);
    markFollowSucceeded(landingAyah, passageIndex);
    pendingFollowAyahRef.current = null;
    setLandingReady(true);
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      // Release after the list has settled past the start-reached window.
      setTimeout(() => {
        releaseLandingHold();
        prependArmedRef.current = true;
      }, 450);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: jumpToken + initialAyah open
  }, [jumpToken, initialAyah, localReady, tafsir, releaseLandingHold]);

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
    if (landingHoldAyahRef.current != null) return;
    const passage = viewableItems.find((token) => token.isViewable && token.item?.kind === 'passage');
    if (!passage?.item || passage.item.kind !== 'passage') return;
    const ayah = passage.item.passage.ayahStart;
    if (lastReportedAyahRef.current === ayah) return;
    lastReportedAyahRef.current = ayah;
    onAyahChangeRef.current?.(surahNumberRef.current, ayah);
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

  const revealEarlierPassages = useCallback(() => {
    // Jump lands the target at index 0 (inside the start threshold). Prepending
    // during that settle shifts the window and opens the wrong ayah.
    if (landingHoldAyahRef.current != null) return;
    if (!prependArmedRef.current) return;
    if (windowStartRef.current <= 0) return;
    prependArmedRef.current = false;
    setWindowStart((current) => (current === 0 ? current : Math.max(0, current - WINDOW_PREPEND_CHUNK)));
    setTimeout(() => {
      prependArmedRef.current = true;
    }, 300);
  }, []);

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

      const highlightAyah =
        activePlayingAyah != null
        && activePlayingAyah >= item.passage.ayahStart
        && activePlayingAyah <= item.passage.ayahEnd
          ? activePlayingAyah
          : null;

      return (
        <View onLayout={onItemLayout}>
          <TafsirPassageCard
            passage={item.passage}
            surahNumber={surahNumber}
            surah={surah}
            activePlayingAyah={highlightAyah}
            isPlaying={highlightAyah != null && isPlaying}
            accentColor={accentColor}
            arabicColor={arabicColor}
            arabicLineHeight={arabicLineHeight}
            arabicSize={arabicSize}
            quranFontFamily={quranFontFamily}
            quranFont={state.preferences.quranFont}
            surfaceColor={surfaceColor}
            dividerColor={dividerColor}
            ayahNumberColor={theme.ayahNumber}
            themePlaying={theme.playing}
            themeIcon={theme.icon}
            useEastern={useEastern}
            bodyStyle={bodyStyle}
            boldLabelStyle={boldLabelStyle}
            honorificStyle={honorificStyle}
            playLabel={t('quran.reader.play')}
            onPlay={playAyahFromPassage}
          />
        </View>
      );
    },
    [
      accentColor,
      activePlayingAyah,
      arabicColor,
      arabicLineHeight,
      arabicSize,
      attributionLine,
      authorLine,
      bodyStyle,
      boldLabelStyle,
      commentaryBoldFontFamily,
      commentaryFontFamily,
      dividerColor,
      honorificStyle,
      isPlaying,
      onSwitchToHifz15,
      onSwitchToTranslation,
      playAyahFromPassage,
      quranFontFamily,
      readerTokens?.text,
      readerTokens?.textSecondary,
      rememberItemHeight,
      renderCommentaryParagraph,
      showAttribution,
      source?.title,
      state.preferences.quranFont,
      surah,
      surahNumber,
      surfaceColor,
      t,
      tafsir,
      theme.ayahNumber,
      theme.icon,
      theme.playing,
      theme.text,
      theme.textSecondary,
      useEastern,
    ],
  );

  if (loading || !landingReady) {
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
      initialNumToRender={4}
      maxToRenderPerBatch={6}
      windowSize={7}
      removeClippedSubviews={false}
      maintainVisibleContentPosition={windowStart > 0 ? { minIndexForVisible: 0 } : undefined}
      onStartReached={windowStart > 0 ? revealEarlierPassages : undefined}
      onStartReachedThreshold={0.4}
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
