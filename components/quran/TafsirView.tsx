/**
 * Language-locked tafsir reader (Dari→Anwar, Pashto→Maarif) with optional downloads.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewToken,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { useQuranData } from '@/hooks/useQuranData';
import {
  getDariBoldFontFamily,
  getDariFontFamily,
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
  isBundledTafsirSurah,
  isTafsirSurahAvailableLocally,
} from '@/utils/tafsirCatalog';
import {
  downloadMissingPublishedTafsirSurahs,
  downloadTafsirSurah,
  getTafsirRemoteManifest,
  isTafsirSurahPublished,
} from '@/utils/tafsirDownloadService';
import { attributionRepeatsAuthor, splitTafsirParagraph } from '@/utils/tafsirText';
import { keepWaqfMarks } from '@/utils/quranText';
import { useI18n } from '@/utils/i18n/useI18n';
import { QuranAyahArabic, ayahEndMarker } from './QuranAyahArabic';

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
  contentPaddingTop?: number;
  contentPaddingBottom?: number;
  readerTokens?: QuranReaderTokens;
}

/** Comfortable long-form commentary spacing (Dari/Pashto prose). */
const COMMENTARY_LINE_HEIGHT = 1.95;

function formatAyahRange(start: number, end: number, useEastern: boolean): string {
  const format = (value: number) => (useEastern ? toArabicNumerals(value) : String(value));
  return start === end ? format(start) : `${format(start)}–${format(end)}`;
}

function listIndexForPassage(passageIndex: number): number {
  return passageIndex + 2;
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
}: {
  children: React.ReactNode;
  style?: object | object[];
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.rtlIsolate, style]}>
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
  contentPaddingTop = 0,
  contentPaddingBottom = 0,
  readerTokens,
}: TafsirViewProps) {
  const { theme, state } = useApp();
  const { t, language } = useI18n();
  const { getSurah } = useQuranData();
  const listRef = useRef<FlatList<ListItem>>(null);
  const lastReportedAyahRef = useRef<number | null>(null);
  const activePlayingAyahRef = useRef<number | null>(activePlayingAyah);
  activePlayingAyahRef.current = activePlayingAyah;
  const lastFollowedAyahRef = useRef<number | null>(null);

  // Locked to app language so Dari Anwar and Pashto Maarif never mix.
  const sourceId = defaultTafsirSourceForLanguage(state.preferences.appLanguage) as TafsirSourceId;
  const source = useMemo(() => getTafsirSource(sourceId), [sourceId]);

  const [tafsir, setTafsir] = useState<TafsirSurahData | null>(null);
  const [localReady, setLocalReady] = useState(false);
  const [published, setPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);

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

  const bodyStyle = useMemo<TextStyle>(() => ({
    color: translationColor,
    fontSize: translationSize,
    fontFamily: commentaryFontFamily,
    lineHeight: commentaryLineHeight,
  }), [commentaryFontFamily, commentaryLineHeight, translationColor, translationSize]);

  const boldLabelStyle = useMemo<TextStyle>(() => ({
    color: accentColor,
    fontSize: translationSize,
    fontFamily: commentaryBoldFontFamily,
    lineHeight: commentaryLineHeight,
  }), [accentColor, commentaryBoldFontFamily, commentaryLineHeight, translationSize]);

  const reloadLocal = useCallback(async () => {
    setLoading(true);
    setDownloadError(null);
    try {
      const [available, data, manifest] = await Promise.all([
        isTafsirSurahAvailableLocally(sourceId, surahNumber),
        getTafsirSurah(sourceId, surahNumber),
        getTafsirRemoteManifest(false),
      ]);
      setLocalReady(available);
      setTafsir(data);
      setPublished(isTafsirSurahPublished(manifest, sourceId, surahNumber) || isBundledTafsirSurah(sourceId, surahNumber));
    } finally {
      setLoading(false);
    }
  }, [sourceId, surahNumber]);

  useEffect(() => {
    void reloadLocal();
  }, [reloadLocal, jumpToken]);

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

  const targetPassageIndex = useMemo(() => {
    if (!tafsir) return 0;
    return findTafsirPassageIndexForAyah(tafsir, initialAyah);
  }, [initialAyah, tafsir]);

  const initialScrollIndex = useMemo(() => {
    if (!localReady || !tafsir) return 0;
    return Math.min(items.length - 1, listIndexForPassage(targetPassageIndex));
  }, [items.length, localReady, targetPassageIndex, tafsir]);

  const reportAyah = useCallback((ayah: number) => {
    if (lastReportedAyahRef.current === ayah) return;
    lastReportedAyahRef.current = ayah;
    onAyahChange?.(surahNumber, ayah);
  }, [onAyahChange, surahNumber]);

  useEffect(() => {
    if (!localReady || !tafsir) return;
    reportAyah(initialAyah);
  }, [initialAyah, localReady, reportAyah, tafsir]);

  useEffect(() => {
    if (activePlayingAyah == null) return;
    reportAyah(activePlayingAyah);
  }, [activePlayingAyah, reportAyah]);

  const followPlayingAyah = useCallback((ayahNumber: number) => {
    if (!tafsir || !localReady) return;
    const passageIndex = findTafsirPassageIndexForAyah(tafsir, ayahNumber);
    const index = listIndexForPassage(passageIndex);
    if (index < 0 || index >= items.length) return;
    try {
      listRef.current?.scrollToIndex({
        index,
        animated: true,
        viewPosition: 0.08,
      });
    } catch {
      listRef.current?.scrollToOffset({
        offset: Math.max(0, index * 220),
        animated: true,
      });
    }
  }, [items.length, localReady, tafsir]);

  useEffect(() => {
    if (!localReady || !tafsir || activePlayingAyah == null) return;
    if (lastFollowedAyahRef.current === activePlayingAyah) return;
    lastFollowedAyahRef.current = activePlayingAyah;
    followPlayingAyah(activePlayingAyah);
  }, [activePlayingAyah, followPlayingAyah, localReady, tafsir]);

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

  const handleDownloadSurah = useCallback(async () => {
    setDownloading(true);
    setDownloadError(null);
    setBatchProgress(null);
    try {
      await downloadTafsirSurah(sourceId, surahNumber);
      await reloadLocal();
    } catch {
      setDownloadError(t('quran.tafsir.downloadFailed'));
    } finally {
      setDownloading(false);
    }
  }, [reloadLocal, sourceId, surahNumber, t]);

  const handleDownloadRemaining = useCallback(async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadMissingPublishedTafsirSurahs(sourceId, {
        onProgress: ({ index, queue, surahNumber: current }) => {
          setBatchProgress(`${current} (${index}/${queue})`);
        },
        isLocal: (value) => isTafsirSurahAvailableLocally(sourceId, value),
      });
      await reloadLocal();
    } catch {
      setDownloadError(t('quran.tafsir.downloadFailed'));
    } finally {
      setDownloading(false);
      setBatchProgress(null);
    }
  }, [reloadLocal, sourceId, t]);

  const playAyahFromPassage = useCallback((passage: TafsirPassage) => {
    const playing = activePlayingAyahRef.current;
    const ayah =
      playing != null && playing >= passage.ayahStart && playing <= passage.ayahEnd
        ? playing
        : passage.ayahStart;
    onPlayAyah?.(surahNumber, ayah);
  }, [onPlayAyah, surahNumber]);

  const renderCommentaryParagraph = useCallback((paragraph: string, key: string) => {
    const parts = splitTafsirParagraph(paragraph);
    const lead = parts.bullet ? '• ' : '';
    return (
      <View key={key} style={[styles.paragraphRow, parts.bullet && styles.bulletRow]}>
        {parts.label ? (
          <RtlProse style={bodyStyle}>
            {lead}
            <Text style={boldLabelStyle}>{parts.label} </Text>
            <Text style={bodyStyle}>{parts.body}</Text>
          </RtlProse>
        ) : (
          <RtlProse style={bodyStyle}>{`${lead}${parts.body}`}</RtlProse>
        )}
      </View>
    );
  }, [bodyStyle, boldLabelStyle]);

  const renderAyahArabic = useCallback(
    (ayahStart: number, ayahEnd: number, highlightAyah: number | null) => {
      if (!surah) return null;
      const ayahs = surah.ayahs.filter(
        (ayah) => ayah.number >= ayahStart && ayah.number <= ayahEnd,
      );
      return ayahs.map((ayah) => {
        const isActive = highlightAyah === ayah.number;
        return (
          <View
            key={ayah.number}
            style={[
              styles.ayahBlock,
              isActive && {
                backgroundColor: `${accentColor}14`,
                borderRadius: BorderRadius.sm,
                paddingHorizontal: 4,
              },
            ]}
          >
            <QuranAyahArabic
              text={keepWaqfMarks(ayah.text)}
              marker={ayahEndMarker(state.preferences.quranFont, ayah.number)}
              fontFamily={quranFontFamily}
              fontKey={state.preferences.quranFont}
              fontSize={arabicSize}
              lineHeight={arabicLineHeight}
              color={isActive ? (readerTokens?.accent ?? theme.playing) : arabicColor}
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
      readerTokens?.accent,
      state.preferences.quranFont,
      surah,
      theme.playing,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.kind === 'unavailable') {
        return (
          <View style={[styles.unavailableCard, { backgroundColor: surfaceColor, borderColor: dividerColor }]}>
            <RtlProse style={[styles.unavailableTitle, { color: readerTokens?.text ?? theme.text, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.unavailableTitle')}
            </RtlProse>
            <RtlProse style={[styles.unavailableBody, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}>
              {published ? t('quran.tafsir.unavailableBody') : t('quran.tafsir.unpublishedBody')}
            </RtlProse>
            {downloadError ? (
              <RtlProse style={[styles.errorText, { color: '#B00020' }]}>
                {downloadError}
              </RtlProse>
            ) : null}
            {published ? (
              <View style={styles.unavailableActions}>
                <Pressable
                  testID="quran-tafsir-download-surah"
                  disabled={downloading}
                  onPress={() => { void handleDownloadSurah(); }}
                  style={[styles.fallbackButton, { backgroundColor: accentColor, opacity: downloading ? 0.6 : 1 }]}
                >
                  <Text style={styles.fallbackButtonText}>
                    {downloading ? t('quran.tafsir.downloading') : t('quran.tafsir.downloadSurah')}
                  </Text>
                </Pressable>
                <Pressable
                  testID="quran-tafsir-download-remaining"
                  disabled={downloading}
                  onPress={() => { void handleDownloadRemaining(); }}
                  style={[styles.fallbackButtonOutline, { borderColor: accentColor, opacity: downloading ? 0.6 : 1 }]}
                >
                  <Text style={[styles.fallbackButtonOutlineText, { color: accentColor }]}>
                    {batchProgress ? batchProgress : t('quran.tafsir.downloadRemaining')}
                  </Text>
                </Pressable>
              </View>
            ) : null}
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
          <RtlBlock style={styles.headerBlock}>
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
        if (!intro.length) return <View style={{ height: 8 }} />;
        return (
          <RtlBlock style={[styles.introCard, { backgroundColor: surfaceColor, borderColor: dividerColor }]}>
            <RtlProse style={[styles.sectionLabel, { color: accentColor, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.intro')}
            </RtlProse>
            {intro.map((paragraph, index) => renderCommentaryParagraph(paragraph, `intro-${index}`))}
          </RtlBlock>
        );
      }

      const { passage } = item;
      const playing =
        activePlayingAyah != null
        && activePlayingAyah >= passage.ayahStart
        && activePlayingAyah <= passage.ayahEnd;

      return (
        <RtlBlock
          testID={`quran-tafsir-passage-${surahNumber}-${passage.ayahStart}`}
          style={[
            styles.passageCard,
            {
              borderBottomColor: dividerColor,
              backgroundColor: playing ? `${accentColor}12` : 'transparent',
            },
          ]}
        >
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
                name={playing ? 'pause-circle-filled' : 'play-circle-filled'}
                size={26}
                color={playing ? theme.playing : theme.icon}
              />
            </Pressable>
            <View style={[styles.ayahBadge, { backgroundColor: surfaceColor, borderColor: dividerColor }]}>
              <Text style={[styles.ayahBadgeText, { color: accentColor }]}>
                {formatAyahRange(passage.ayahStart, passage.ayahEnd, useEastern)}
              </Text>
            </View>
          </View>

          {renderAyahArabic(passage.ayahStart, passage.ayahEnd, playing ? activePlayingAyah : null)}

          <View style={[styles.commentaryBlock, { borderTopColor: dividerColor }]}>
            {passage.paragraphs.map((paragraph, index) =>
              renderCommentaryParagraph(paragraph, `${passage.ayahStart}-${index}`),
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
      batchProgress,
      commentaryBoldFontFamily,
      commentaryFontFamily,
      dividerColor,
      downloadError,
      downloading,
      handleDownloadRemaining,
      handleDownloadSurah,
      onSwitchToHifz15,
      onSwitchToTranslation,
      playAyahFromPassage,
      published,
      readerTokens?.text,
      readerTokens?.textSecondary,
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
      initialScrollIndex={localReady ? initialScrollIndex : 0}
      onScrollToIndexFailed={({ index }) => {
        listRef.current?.scrollToOffset({
          offset: Math.max(0, index * 220),
          animated: false,
        });
        requestAnimationFrame(() => {
          try {
            listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0.08 });
          } catch {
            // offset fallback already applied
          }
        });
      }}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={viewabilityConfig}
      contentContainerStyle={{
        paddingTop: contentPaddingTop + Spacing.sm,
        paddingBottom: contentPaddingBottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={9}
      removeClippedSubviews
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
    paddingVertical: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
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
  errorText: {
    fontSize: 13,
    lineHeight: 20,
  },
  unavailableActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  fallbackButton: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackButtonText: {
    color: '#FFFFFF',
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 13,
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
