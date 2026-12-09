/**
 * AudioPlayer Component
 * Ayah-by-ayah controls with reciter switch, scope progress, and prev/next.
 * Compact dock fills the reserved hifz bottom inset; full bar serves
 * translation, tafsir, and juz readers.
 */

import CenteredText from '@/components/CenteredText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { getSurah as getSurahName } from '@/data/surahNames';
import { getQuranFontFamily } from '@/hooks/useFonts';
import type { QuranReaderTokens } from '@/hooks/useQuranReaderSettings';
import { isRtlLanguage } from '@/utils/i18n/languages';
import { useI18n } from '@/utils/i18n/useI18n';
import { toArabicNumerals } from '@/utils/numbers';
import audioManager, {
  ReciterKey,
  RECITERS,
  QURAN_PLAYBACK_RATES,
  type QuranPlaybackRate,
  QuranPlaybackScopeType,
  type QuranPlaybackSnapshot,
  getQuranPlaybackErrorMessage,
  DEFAULT_QURAN_RECITER,
} from '@/utils/quranAudio';
import { MaterialIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Content height reserved under the 15-line mushaf (excludes safe-area inset). */
export const QURAN_COMPACT_PLAYER_HEIGHT = 64;

interface AudioPlayerProps {
  surahNumber: number;
  ayahNumber: number;
  totalAyahs: number;
  scopeType?: QuranPlaybackScopeType;
  scopeStartAyah?: number;
  scopeEndAyah?: number;
  juzNumber?: number | null;
  isVisible?: boolean;
  /** Compact docked bar under the mushaf (hifz) — does not reserve page height. */
  compact?: boolean;
  /** Page-tone palette shared with the active Quran reader. */
  readerTokens?: QuranReaderTokens;
  isPlaying: boolean;
  /** Reports the rendered bar height so the reader can pad content exactly. */
  onHeightChange?: (height: number) => void;
  onPlayContinuous: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onClose?: () => void;
}

export function AudioPlayer({
  surahNumber,
  ayahNumber,
  totalAyahs,
  isVisible = true,
  compact = false,
  readerTokens,
  scopeType = 'surah',
  scopeStartAyah = 1,
  scopeEndAyah,
  juzNumber = null,
  isPlaying,
  onHeightChange,
  onPlayContinuous,
  onPause,
  onResume,
  onStop,
  onClose,
}: AudioPlayerProps) {
  const { theme } = useApp();
  const { t, n, language } = useI18n();
  const insets = useSafeAreaInsets();
  const [currentReciter, setCurrentReciter] = useState<ReciterKey>(() => audioManager.getReciter() || DEFAULT_QURAN_RECITER);
  const [showReciterModal, setShowReciterModal] = useState(false);
  const [showSpeedModal, setShowSpeedModal] = useState(false);
  const [playback, setPlayback] = useState<QuranPlaybackSnapshot>(() => audioManager.getPlaybackSnapshot());
  const [playbackRate, setPlaybackRate] = useState<QuranPlaybackRate>(() => audioManager.getPlaybackRate());
  const onAccent = (readerTokens?.accent ?? theme.tint) === theme.tint ? theme.onTint : '#fff';
  const palette = readerTokens ?? {
    page: theme.background,
    surface: theme.backgroundSecondary,
    border: theme.cardBorder,
    text: theme.text,
    textSecondary: theme.textSecondary,
    accent: theme.tint,
    divider: theme.divider,
  };
  const isRtl = isRtlLanguage(language);
  const prevIcon: keyof typeof MaterialIcons.glyphMap = isRtl ? 'skip-next' : 'skip-previous';
  const nextIcon: keyof typeof MaterialIcons.glyphMap = isRtl ? 'skip-previous' : 'skip-next';

  useEffect(() => {
    setCurrentReciter(audioManager.getReciter());
    const unsubscribe = audioManager.subscribe((snapshot) => {
      setPlayback(snapshot);
      setCurrentReciter(snapshot.reciter);
      setPlaybackRate(snapshot.playbackRate);
    });
    return unsubscribe;
  }, []);

  const resolvedScopeStart = playback.scopeStartAyah || scopeStartAyah || 1;
  const resolvedScopeEnd = playback.scopeEndAyah || scopeEndAyah || totalAyahs;
  const scopeSpan = Math.max(1, resolvedScopeEnd - resolvedScopeStart + 1);
  const withinAyah =
    playback.duration > 0 ? Math.min(Math.max(playback.position / playback.duration, 0), 1) : 0;
  const scopeProgress = Math.min(
    Math.max((ayahNumber - resolvedScopeStart + withinAyah) / scopeSpan, 0),
    1,
  );

  const progressWidth = `${Math.round(scopeProgress * 1000) / 10}%` as const;

  const surahArabic = useMemo(
    () => getSurahName(surahNumber)?.arabic ?? toArabicNumerals(surahNumber),
    [surahNumber],
  );
  const ayahOfLabel = t('quran.audio.ayahOf', {
    ayah: n(ayahNumber),
    total: n(resolvedScopeEnd),
  });
  const canSkipPrevious = ayahNumber > resolvedScopeStart || playback.position > 3;
  const canSkipNext = ayahNumber < resolvedScopeEnd;

  const handleReciterChange = useCallback(
    async (reciter: ReciterKey) => {
      setShowReciterModal(false);
      if (reciter === currentReciter) return;

      try {
        await audioManager.setReciter(reciter);
        setCurrentReciter(reciter);
        void audioManager
          .playAyah(surahNumber, ayahNumber, totalAyahs, true, true, {
            type: scopeType,
            startAyah: scopeStartAyah,
            endAyah: scopeEndAyah ?? totalAyahs,
            juzNumber,
          })
          .catch((error) => {
            Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
          });
      } catch (error) {
        Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
      }
    },
    [
      currentReciter,
      surahNumber,
      ayahNumber,
      totalAyahs,
      scopeType,
      scopeStartAyah,
      scopeEndAyah,
      juzNumber,
      t,
      language,
    ],
  );

  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      onPause();
      return;
    }

    if (audioManager.getCurrentSurah() === surahNumber && audioManager.getCurrentAyah() === ayahNumber) {
      onResume();
    } else {
      onPlayContinuous();
    }
  }, [isPlaying, onPause, onPlayContinuous, onResume, surahNumber, ayahNumber]);

  const handleRateChange = useCallback(async (rate: QuranPlaybackRate) => {
    setShowSpeedModal(false);
    setPlaybackRate(rate);
    await audioManager.setPlaybackRate(rate);
  }, []);

  const handleSkip = useCallback(async (delta: 1 | -1) => {
    await audioManager.skipAyah(delta);
  }, []);

  const handleClose = useCallback(() => {
    onStop();
    onClose?.();
  }, [onStop, onClose]);

  if (!isVisible) return null;

  const isPreparing = playback.status === 'preparing' || playback.status === 'buffering';
  // Preparing and buffering copy sits under the controls and changes the
  // player height, so the page jumps up and back down. The spinner on the
  // play button is the loading indicator. Errors stay, because they are rare.
  const statusText = playback.errorMessage ?? '';

  return (
    <View
      testID="quran-audio-player"
      style={[
        styles.container,
        compact ? styles.containerCompact : styles.containerFull,
        {
          backgroundColor: compact ? palette.surface : palette.page,
          borderTopColor: palette.divider,
          paddingBottom: compact ? insets.bottom : Math.max(insets.bottom - 10, Spacing.sm),
          // Compact: height comes from the fixed controls band + safe-area padding.
          // Do not set an outer height — Android was crushing the row into the inset.
        },
      ]}
      pointerEvents="box-none"
      onLayout={(event) => onHeightChange?.(event.nativeEvent.layout.height)}
    >
      {compact ? (
        <View
          style={[styles.progressTrack, { backgroundColor: palette.divider }]}
          pointerEvents="none"
        >
          <View
            style={[
              styles.progressFill,
              { backgroundColor: palette.accent, width: progressWidth },
            ]}
          />
        </View>
      ) : null}

      <View
        style={[
          compact ? null : styles.content,
          compact
            ? styles.contentCompact
            : [styles.card, { backgroundColor: palette.surface, borderColor: palette.border }],
        ]}
        pointerEvents="auto"
      >
        {compact ? (
          <View style={styles.compactRow}>
            <Pressable
              testID="quran-audio-close"
              accessibilityLabel={t('common.close')}
              onPress={handleClose}
              style={({ pressed }) => [styles.controlButtonCompact, pressed && styles.controlButtonPressed]}
            >
              <MaterialIcons name="close" size={20} color={palette.accent} />
            </Pressable>

            <Pressable
              testID="quran-playback-speed"
              onPress={() => setShowSpeedModal(true)}
              style={({ pressed }) => [
                styles.speedButtonCompact,
                { borderColor: palette.divider, backgroundColor: palette.page },
                pressed && styles.controlButtonPressed,
              ]}
            >
              <CenteredText style={[styles.speedButtonText, { color: palette.text }]}>
                {playbackRate === 1 ? '1x' : `${playbackRate}x`}
              </CenteredText>
            </Pressable>

            <Pressable
              testID="quran-audio-current-ayah"
              onPress={() => setShowReciterModal(true)}
              accessibilityLabel={t('quran.audio.selectReciter')}
              style={[styles.metaButtonCompact, { backgroundColor: palette.page }]}
            >
              <CenteredText
                style={[styles.metaTitleCompact, { color: palette.text }]}
                numberOfLines={1}
              >
                {`سورة ${surahArabic} · ${ayahOfLabel}`}
              </CenteredText>
              <CenteredText
                style={[styles.metaSubtitleCompact, { color: palette.textSecondary }]}
                numberOfLines={1}
              >
                {RECITERS[currentReciter].name}
              </CenteredText>
            </Pressable>

            <Pressable
              testID="quran-audio-prev"
              accessibilityLabel={t('quran.audio.prevAyah')}
              disabled={!canSkipPrevious}
              onPress={() => void handleSkip(-1)}
              style={({ pressed }) => [
                styles.controlButtonCompact,
                (!canSkipPrevious || pressed) && styles.controlButtonPressed,
              ]}
            >
              <MaterialIcons
                name={prevIcon}
                size={22}
                color={canSkipPrevious ? palette.accent : palette.textSecondary}
              />
            </Pressable>

            <Pressable
              testID="quran-audio-toggle"
              onPress={handlePlayPause}
              disabled={playback.status === 'preparing'}
              style={({ pressed }) => [
                styles.playButtonCompact,
                { backgroundColor: palette.accent, opacity: playback.status === 'preparing' ? 0.75 : 1 },
                pressed && styles.playButtonPressed,
              ]}
            >
              {isPreparing ? (
                <ActivityIndicator size="small" color={onAccent} />
              ) : (
                <MaterialIcons name={isPlaying ? 'pause' : 'play-arrow'} size={24} color={onAccent} />
              )}
            </Pressable>

            <Pressable
              testID="quran-audio-next"
              accessibilityLabel={t('quran.audio.nextAyah')}
              disabled={!canSkipNext}
              onPress={() => void handleSkip(1)}
              style={({ pressed }) => [
                styles.controlButtonCompact,
                (!canSkipNext || pressed) && styles.controlButtonPressed,
              ]}
            >
              <MaterialIcons
                name={nextIcon}
                size={22}
                color={canSkipNext ? palette.accent : palette.textSecondary}
              />
            </Pressable>
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => setShowReciterModal(true)}
              accessibilityLabel={t('quran.audio.selectReciter')}
              style={({ pressed }) => [styles.fullHeader, pressed && styles.controlButtonPressed]}
            >
              <View style={[styles.ayahMedallion, { borderColor: palette.accent, backgroundColor: palette.page }]}>
                <CenteredText
                  style={[styles.ayahMedallionText, { color: palette.accent }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                >
                  {toArabicNumerals(ayahNumber)}
                </CenteredText>
              </View>
              <View style={styles.fullMeta}>
                <CenteredText
                  style={[styles.fullSurahName, { color: palette.text, fontFamily: getQuranFontFamily() }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {`سورة ${surahArabic}`}
                </CenteredText>
                <View style={styles.reciterLine}>
                  <MaterialIcons name="person" size={14} color={palette.accent} />
                  <CenteredText
                    style={[styles.reciterLineText, { color: palette.textSecondary }]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {RECITERS[currentReciter].name}
                  </CenteredText>
                  <MaterialIcons name="expand-more" size={16} color={palette.accent} />
                </View>
              </View>
            </Pressable>

            <View style={styles.fullProgressBlock}>
              <View style={[styles.fullProgressTrack, { backgroundColor: palette.divider }]}>
                <View
                  style={[styles.progressFill, { backgroundColor: palette.accent, width: progressWidth }]}
                />
              </View>
              <View style={styles.fullProgressLabels}>
                <CenteredText
                  testID="quran-audio-current-ayah"
                  style={[styles.fullProgressText, { color: palette.textSecondary }]}
                  numberOfLines={1}
                >
                  سوره {toArabicNumerals(surahNumber)} · آیه {toArabicNumerals(ayahNumber)}
                </CenteredText>
                <CenteredText
                  accessibilityLabel={ayahOfLabel}
                  style={[styles.fullProgressText, { color: palette.textSecondary }]}
                  numberOfLines={1}
                >
                  {toArabicNumerals(ayahNumber)} / {toArabicNumerals(resolvedScopeEnd)}
                </CenteredText>
              </View>
            </View>

            <View style={styles.controlsSection}>
              <Pressable
                testID="quran-playback-speed"
                onPress={() => setShowSpeedModal(true)}
                style={({ pressed }) => [
                  styles.sideButton,
                  { backgroundColor: palette.page, borderColor: palette.divider },
                  pressed && styles.controlButtonPressed,
                ]}
              >
                <CenteredText style={[styles.speedButtonText, { color: palette.text }]}>
                  {playbackRate === 1 ? '1x' : `${playbackRate}x`}
                </CenteredText>
              </Pressable>

              <Pressable
                testID="quran-audio-prev"
                accessibilityLabel={t('quran.audio.prevAyah')}
                disabled={!canSkipPrevious}
                onPress={() => void handleSkip(-1)}
                style={({ pressed }) => [
                  styles.skipButton,
                  (!canSkipPrevious || pressed) && styles.controlButtonPressed,
                ]}
              >
                <MaterialIcons
                  name={prevIcon}
                  size={30}
                  color={canSkipPrevious ? palette.text : palette.divider}
                />
              </Pressable>

              <Pressable
                testID="quran-audio-toggle"
                onPress={handlePlayPause}
                disabled={playback.status === 'preparing'}
                style={({ pressed }) => [
                  styles.playButton,
                  {
                    backgroundColor: palette.accent,
                    opacity: playback.status === 'preparing' ? 0.75 : 1,
                  },
                  pressed && styles.playButtonPressed,
                ]}
              >
                {isPreparing ? (
                  <ActivityIndicator size="small" color={onAccent} />
                ) : (
                  <MaterialIcons name={isPlaying ? 'pause' : 'play-arrow'} size={34} color={onAccent} />
                )}
              </Pressable>

              <Pressable
                testID="quran-audio-next"
                accessibilityLabel={t('quran.audio.nextAyah')}
                disabled={!canSkipNext}
                onPress={() => void handleSkip(1)}
                style={({ pressed }) => [
                  styles.skipButton,
                  (!canSkipNext || pressed) && styles.controlButtonPressed,
                ]}
              >
                <MaterialIcons
                  name={nextIcon}
                  size={30}
                  color={canSkipNext ? palette.text : palette.divider}
                />
              </Pressable>

              <Pressable
                testID="quran-audio-close"
                accessibilityLabel={t('common.close')}
                onPress={handleClose}
                style={({ pressed }) => [
                  styles.sideButton,
                  { backgroundColor: palette.page, borderColor: palette.divider },
                  pressed && styles.controlButtonPressed,
                ]}
              >
                <MaterialIcons name="close" size={20} color={palette.textSecondary} />
              </Pressable>
            </View>

            {statusText ? (
              <CenteredText
                style={[
                  styles.statusText,
                  { color: playback.status === 'error' ? '#DC2626' : palette.textSecondary },
                ]}
                numberOfLines={1}
              >
                {statusText}
              </CenteredText>
            ) : null}
          </>
        )}
      </View>

      <Modal
        visible={showReciterModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReciterModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowReciterModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: palette.page }]}>
            <CenteredText style={[styles.modalTitle, { color: palette.text }]}>
              {t('quran.audio.selectReciter')}
            </CenteredText>
            <CenteredText style={[styles.modalSubtitle, { color: palette.textSecondary }]}>
              {t('quran.audio.selectReciterHint')}
            </CenteredText>

            {Object.values(RECITERS).map((reciter) => (
              <Pressable
                key={reciter.key}
                onPress={() => void handleReciterChange(reciter.key)}
                style={[
                  styles.modalOption,
                  { borderBottomColor: palette.divider },
                  currentReciter === reciter.key && { backgroundColor: palette.surface },
                ]}
              >
                <View style={styles.reciterOptionText}>
                  <CenteredText style={[styles.reciterOptionName, { color: palette.text }]}>
                    {reciter.name}
                  </CenteredText>
                  <CenteredText style={[styles.reciterOptionQuality, { color: palette.textSecondary }]}>
                    {reciter.quality}
                  </CenteredText>
                </View>
                {currentReciter === reciter.key && (
                  <MaterialIcons name="check" size={24} color={palette.accent} />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      <Modal
        visible={showSpeedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSpeedModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowSpeedModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: palette.page }]}>
            <CenteredText style={[styles.modalTitle, { color: palette.text }]}>
              {t('quran.audio.playbackSpeed')}
            </CenteredText>
            <View style={styles.speedOptions}>
              {QURAN_PLAYBACK_RATES.map((rate) => (
                <Pressable
                  key={rate}
                  testID={`quran-playback-speed-${rate}`}
                  onPress={() => void handleRateChange(rate)}
                  style={[
                    styles.speedOption,
                    {
                      borderColor: rate === playbackRate ? palette.accent : palette.divider,
                      backgroundColor: rate === playbackRate ? `${palette.accent}22` : palette.surface,
                    },
                  ]}
                >
                  <CenteredText
                    style={[
                      styles.speedOptionText,
                      { color: rate === playbackRate ? palette.accent : palette.text },
                    ]}
                  >
                    {rate === 1 ? '1x' : `${rate}x`}
                  </CenteredText>
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
  },
  containerCompact: {
    // Above the native mushaf canvas (Android elevation) and page-turn chrome.
    elevation: 40,
    zIndex: 400,
  },
  containerFull: {
    borderTopWidth: 0,
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.xs,
    elevation: 30,
    zIndex: 300,
  },
  progressTrack: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    borderRadius: 2,
  },
  content: {
    flexDirection: 'column',
    minHeight: 122,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  card: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  fullHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ayahMedallion: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  ayahMedallionText: {
    fontFamily: 'Vazirmatn',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  reciterLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
  },
  reciterLineText: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: 'Vazirmatn',
    fontWeight: '600',
    writingDirection: 'rtl',
  },
  fullProgressBlock: {
    gap: 4,
  },
  fullProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fullProgressLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fullProgressText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
    fontWeight: '600',
  },
  sideButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentCompact: {
    height: QURAN_COMPACT_PLAYER_HEIGHT - 3,
    minHeight: QURAN_COMPACT_PLAYER_HEIGHT - 3,
    paddingHorizontal: Spacing.md,
    paddingTop: 0,
    paddingBottom: 0,
    gap: 0,
    justifyContent: 'center',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 52,
  },
  metaButtonCompact: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  metaTitleCompact: {
    width: '100%',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  metaSubtitleCompact: {
    width: '100%',
    fontSize: 11,
    lineHeight: 14,
    fontFamily: 'Vazirmatn',
    fontWeight: '600',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  speedButtonCompact: {
    minWidth: 34,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  playButtonCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlButtonCompact: {
    padding: 4,
    borderRadius: BorderRadius.full,
  },
  fullMeta: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: 2,
  },
  fullSurahName: {
    fontSize: 20,
    lineHeight: 32,
    textAlign: 'left',
    writingDirection: 'rtl',
  },
  controlsSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  statusText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
    lineHeight: 16,
    minHeight: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  speedButtonText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  playButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  playButtonPressed: {
    opacity: 0.8,
  },
  controlButtonPressed: {
    opacity: 0.7,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '80%',
    maxWidth: 320,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  modalTitle: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
    textAlign: 'center',
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xs,
    fontFamily: 'Vazirmatn',
  },
  modalSubtitle: {
    textAlign: 'center',
    fontSize: Typography.ui.caption,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    fontFamily: 'Vazirmatn',
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
    borderBottomWidth: 1,
    gap: Spacing.sm,
  },
  reciterOptionText: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
  },
  reciterOptionName: {
    fontSize: Typography.ui.body,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  reciterOptionQuality: {
    fontSize: 11,
    fontFamily: 'Vazirmatn',
    fontWeight: '500',
    textAlign: 'center',
  },
  speedOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  speedOption: {
    minWidth: 58,
    height: 40,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  speedOptionText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    fontWeight: '800',
    textAlign: 'center',
  },
});
