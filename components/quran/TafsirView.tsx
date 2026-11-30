/**
 * Multi-source tafsir reader with optional per-surah downloads.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type ViewToken,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { LocalizedText } from '@/components/ui/LocalizedText';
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
  findTafsirPassageIndexForAyah,
  getTafsirSource,
  getTafsirSources,
  getTafsirSurah,
  isBundledTafsirSurah,
  isTafsirSurahAvailableLocally,
  type TafsirSourceInfo,
} from '@/utils/tafsirCatalog';
import {
  downloadMissingPublishedTafsirSurahs,
  downloadTafsirSurah,
  getTafsirRemoteManifest,
  isTafsirSurahPublished,
} from '@/utils/tafsirDownloadService';
import { keepWaqfMarks } from '@/utils/quranText';
import { useI18n } from '@/utils/i18n/useI18n';
import type { UiMessageKey } from '@/utils/i18n/catalog';
import { QuranAyahArabic, ayahEndMarker } from './QuranAyahArabic';
import { QuranText } from './QuranText';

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

const SOURCE_LABEL_KEYS: Record<TafsirSourceId, UiMessageKey> = {
  anwar: 'quran.tafsir.source.anwar',
  'maarif-pashto': 'quran.tafsir.source.maarif-pashto',
};

/** Comfortable long-form commentary spacing (Dari/Pashto prose). */
const COMMENTARY_LINE_HEIGHT = 1.9;

function formatAyahRange(start: number, end: number, useEastern: boolean): string {
  const format = (value: number) => (useEastern ? toArabicNumerals(value) : String(value));
  return start === end ? format(start) : `${format(start)}–${format(end)}`;
}

function listIndexForPassage(passageIndex: number): number {
  // header + intro precede passages when content is available
  return passageIndex + 2;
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
  const { theme, state, setTafsirSourceId } = useApp();
  const { t, language } = useI18n();
  const { getSurah } = useQuranData();
  const listRef = useRef<FlatList<ListItem>>(null);
  const lastReportedAyahRef = useRef<number | null>(null);
  const activePlayingAyahRef = useRef<number | null>(activePlayingAyah);
  activePlayingAyahRef.current = activePlayingAyah;
  const lastFollowedAyahRef = useRef<number | null>(null);

  const sourceId = (state.preferences.tafsirSourceId ?? 'anwar') as TafsirSourceId;
  const sources = useMemo(() => getTafsirSources(), []);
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
  const useEastern = language === 'dari' || language === 'pashto' || language === 'arabic';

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

  // Initial / jump report — prefer the exact target ayah, not only passage start.
  useEffect(() => {
    if (!localReady || !tafsir) return;
    reportAyah(initialAyah);
  }, [initialAyah, localReady, reportAyah, tafsir]);

  // While audio is active, report the exact playing ayah (same as translation mode).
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
    // Audio owns the reported ayah while playing.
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
                backgroundColor: `${readerTokens?.accent ?? theme.playing}14`,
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

  const sourcePicker = useMemo(
    () => (
      <View style={styles.sourceRow}>
        {sources.map((item: TafsirSourceInfo) => {
          const selected = item.id === sourceId;
          return (
            <Pressable
              key={item.id}
              testID={`quran-tafsir-source-${item.id}`}
              onPress={() => setTafsirSourceId(item.id)}
              style={[
                styles.sourceChip,
                {
                  borderColor: selected ? (readerTokens?.accent ?? theme.primary) : dividerColor,
                  backgroundColor: selected
                    ? `${readerTokens?.accent ?? theme.primary}18`
                    : (readerTokens?.surface ?? theme.surface),
                },
              ]}
            >
              <LocalizedText
                style={[
                  styles.sourceChipText,
                  { color: selected ? (readerTokens?.accent ?? theme.primary) : (readerTokens?.text ?? theme.text) },
                ]}
                numberOfLines={1}
              >
                {t(SOURCE_LABEL_KEYS[item.id])}
              </LocalizedText>
            </Pressable>
          );
        })}
      </View>
    ),
    [
      dividerColor,
      readerTokens?.accent,
      readerTokens?.surface,
      readerTokens?.text,
      setTafsirSourceId,
      sourceId,
      sources,
      t,
      theme.primary,
      theme.surface,
      theme.text,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.kind === 'unavailable') {
        return (
          <View style={[styles.unavailableCard, { backgroundColor: readerTokens?.surface ?? theme.surface, borderColor: dividerColor }]}>
            {sourcePicker}
            <LocalizedText style={[styles.unavailableTitle, { color: readerTokens?.text ?? theme.text, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.unavailableTitle')}
            </LocalizedText>
            <LocalizedText style={[styles.unavailableBody, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}>
              {published ? t('quran.tafsir.unavailableBody') : t('quran.tafsir.unpublishedBody')}
            </LocalizedText>
            {downloadError ? (
              <LocalizedText style={[styles.errorText, { color: '#B00020' }]}>
                {downloadError}
              </LocalizedText>
            ) : null}
            {published ? (
              <View style={styles.unavailableActions}>
                <Pressable
                  testID="quran-tafsir-download-surah"
                  disabled={downloading}
                  onPress={() => { void handleDownloadSurah(); }}
                  style={[styles.fallbackButton, { backgroundColor: readerTokens?.accent ?? theme.primary, opacity: downloading ? 0.6 : 1 }]}
                >
                  <LocalizedText style={styles.fallbackButtonText}>
                    {downloading ? t('quran.tafsir.downloading') : t('quran.tafsir.downloadSurah')}
                  </LocalizedText>
                </Pressable>
                <Pressable
                  testID="quran-tafsir-download-remaining"
                  disabled={downloading}
                  onPress={() => { void handleDownloadRemaining(); }}
                  style={[styles.fallbackButtonOutline, { borderColor: readerTokens?.accent ?? theme.primary, opacity: downloading ? 0.6 : 1 }]}
                >
                  <LocalizedText style={[styles.fallbackButtonOutlineText, { color: readerTokens?.accent ?? theme.primary }]}>
                    {batchProgress ? batchProgress : t('quran.tafsir.downloadRemaining')}
                  </LocalizedText>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.unavailableActions}>
              <Pressable
                testID="quran-tafsir-fallback-hifz"
                onPress={onSwitchToHifz15}
                style={[styles.fallbackButtonOutline, { borderColor: readerTokens?.accent ?? theme.primary }]}
              >
                <LocalizedText style={[styles.fallbackButtonOutlineText, { color: readerTokens?.accent ?? theme.primary }]}>
                  {t('quran.reading.hifz16.chip')}
                </LocalizedText>
              </Pressable>
              <Pressable
                testID="quran-tafsir-fallback-translation"
                onPress={onSwitchToTranslation}
                style={[styles.fallbackButtonOutline, { borderColor: readerTokens?.accent ?? theme.primary }]}
              >
                <LocalizedText style={[styles.fallbackButtonOutlineText, { color: readerTokens?.accent ?? theme.primary }]}>
                  {t('quran.reading.translation')}
                </LocalizedText>
              </Pressable>
            </View>
          </View>
        );
      }

      if (item.kind === 'header') {
        return (
          <View style={styles.headerBlock}>
            {sourcePicker}
            <LocalizedText
              style={[styles.bookTitle, { color: readerTokens?.accent ?? theme.primary, fontFamily: commentaryBoldFontFamily }]}
              numberOfLines={2}
            >
              {source?.title ?? ''}
            </LocalizedText>
            <LocalizedText
              style={[styles.bookAuthor, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}
              numberOfLines={2}
            >
              {source?.author ?? tafsir?.author ?? ''}
            </LocalizedText>
            <LocalizedText
              style={[styles.bookAttribution, { color: readerTokens?.textSecondary ?? theme.textSecondary, fontFamily: commentaryFontFamily }]}
              numberOfLines={3}
            >
              {source?.attribution ?? ''}
            </LocalizedText>
          </View>
        );
      }

      if (item.kind === 'intro') {
        const intro = (tafsir as TafsirSurahData).intro;
        if (!intro.length) return <View style={{ height: 8 }} />;
        return (
          <View style={[styles.introBlock, { borderBottomColor: dividerColor }]}>
            <LocalizedText style={[styles.sectionLabel, { color: readerTokens?.accent ?? theme.primary, fontFamily: commentaryBoldFontFamily }]}>
              {t('quran.tafsir.intro')}
            </LocalizedText>
            {intro.map((paragraph, index) => (
              <QuranText
                key={`intro-${index}`}
                style={[
                  styles.tafsirParagraph,
                  {
                    color: translationColor,
                    fontSize: translationSize,
                    fontFamily: commentaryFontFamily,
                    fontWeight: '400',
                    lineHeight: commentaryLineHeight,
                  },
                ]}
              >
                {paragraph}
              </QuranText>
            ))}
          </View>
        );
      }

      const { passage } = item;
      const playing =
        activePlayingAyah != null
        && activePlayingAyah >= passage.ayahStart
        && activePlayingAyah <= passage.ayahEnd;

      return (
        <View
          testID={`quran-tafsir-passage-${surahNumber}-${passage.ayahStart}`}
          style={[
            styles.passageCard,
            {
              borderBottomColor: dividerColor,
              backgroundColor: playing ? `${readerTokens?.accent ?? theme.playing}12` : 'transparent',
            },
          ]}
        >
          <View style={styles.passageHeader}>
            <View style={[styles.ayahBadge, { backgroundColor: readerTokens?.surface ?? theme.surface, borderColor: dividerColor }]}>
              <LocalizedText style={[styles.ayahBadgeText, { color: readerTokens?.accent ?? theme.primary }]}>
                {formatAyahRange(passage.ayahStart, passage.ayahEnd, useEastern)}
              </LocalizedText>
            </View>
            <Pressable
              testID={`quran-tafsir-play-${surahNumber}-${passage.ayahStart}`}
              onPress={() => playAyahFromPassage(passage)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('quran.reader.play')}
            >
              <MaterialIcons
                name={playing ? 'pause-circle-filled' : 'play-circle-filled'}
                size={26}
                color={playing ? theme.playing : theme.icon}
              />
            </Pressable>
          </View>

          {renderAyahArabic(passage.ayahStart, passage.ayahEnd, playing ? activePlayingAyah : null)}

          <View style={[styles.commentaryBlock, { borderTopColor: dividerColor }]}>
            {passage.paragraphs.map((paragraph, index) => (
              <QuranText
                key={`${passage.ayahStart}-${index}`}
                style={[
                  styles.tafsirParagraph,
                  {
                    color: translationColor,
                    fontSize: translationSize,
                    fontFamily: commentaryFontFamily,
                    fontWeight: '400',
                    lineHeight: commentaryLineHeight,
                  },
                ]}
              >
                {paragraph}
              </QuranText>
            ))}
          </View>
        </View>
      );
    },
    [
      activePlayingAyah,
      batchProgress,
      commentaryBoldFontFamily,
      commentaryFontFamily,
      commentaryLineHeight,
      dividerColor,
      downloadError,
      downloading,
      handleDownloadRemaining,
      handleDownloadSurah,
      onSwitchToHifz15,
      onSwitchToTranslation,
      playAyahFromPassage,
      published,
      readerTokens,
      renderAyahArabic,
      source,
      sourcePicker,
      surahNumber,
      t,
      tafsir,
      theme,
      translationColor,
      translationSize,
      useEastern,
    ],
  );

  if (loading) {
    return (
      <View style={[styles.loading, { paddingTop: contentPaddingTop + 40 }]}>
        <ActivityIndicator color={readerTokens?.accent ?? theme.primary} />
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
  sourceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  sourceChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceChipText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 12,
  },
  headerBlock: {
    paddingVertical: Spacing.md,
    gap: 6,
  },
  bookTitle: {
    fontSize: 18,
    textAlign: 'center',
    writingDirection: 'rtl',
    lineHeight: 28,
  },
  bookAuthor: {
    fontSize: 14,
    textAlign: 'center',
    writingDirection: 'rtl',
    lineHeight: 24,
    paddingHorizontal: 8,
  },
  bookAttribution: {
    fontSize: 12,
    textAlign: 'center',
    writingDirection: 'rtl',
    marginTop: 4,
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  introBlock: {
    paddingBottom: Spacing.lg,
    marginBottom: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 16,
  },
  sectionLabel: {
    fontSize: 13,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  passageCard: {
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  passageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  },
  ayahBlock: {
    marginBottom: 6,
  },
  commentaryBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
    gap: 16,
  },
  tafsirParagraph: {
    textAlign: 'right',
    writingDirection: 'rtl',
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
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  unavailableBody: {
    fontSize: 14,
    lineHeight: 26,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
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
