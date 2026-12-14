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
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ReciterPortrait } from '@/components/quran/ReciterPortrait';
import { RECITER_PORTRAITS } from '@/utils/quranReciterPortraits';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Content height reserved under the 15-line mushaf (excludes safe-area inset). */
export const QURAN_COMPACT_PLAYER_HEIGHT = 64;
/**
 * First-paint height of the full translation/tafsir player, excluding the system inset.
 * Card min height 122 + top inset pad 4 + bottom pad 8.
 */
export const QURAN_FULL_PLAYER_RESERVED_HEIGHT = 134;

const PORTRAIT_CREAM = '#F4EFE6';
const PORTRAIT_INK = '#1E2421';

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
  // The full card is direction-locked to LTR, so transport icons follow the physical row.
  const fullPrevIcon: keyof typeof MaterialIcons.glyphMap = 'skip-previous';
  const fullNextIcon: keyof typeof MaterialIcons.glyphMap = 'skip-next';
  const playIconColor = '#FFFFFF';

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
          backgroundColor: compact ? palette.surface : 'transparent',
          borderTopColor: compact ? palette.divider : 'transparent',
          paddingBottom: compact ? insets.bottom : Math.max(insets.bottom, Spacing.sm),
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
            : [styles.card, { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: StyleSheet.hairlineWidth }],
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
              <View style={styles.compactReciterRow}>
                <ReciterPortrait reciter={currentReciter} size={28} borderColor={palette.accent} />
                <View style={styles.compactReciterCopy}>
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
                </View>
              </View>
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
              testID="quran-audio-reciter"
              onPress={() => setShowReciterModal(true)}
              accessibilityRole="button"
              accessibilityLabel={t('quran.audio.selectReciter')}
              style={({ pressed }) => [styles.portraitRail, pressed && styles.controlButtonPressed]}
            >
              <Image
                source={RECITER_PORTRAITS[currentReciter]}
                style={styles.playerPortrait}
                resizeMode="cover"
                accessibilityIgnoresInvertColors
              />
              <LinearGradient
                colors={['transparent', palette.surface]}
                start={{ x: 0.35, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.portraitFade}
                pointerEvents="none"
              />
              <LinearGradient
                colors={['transparent', 'rgba(8, 18, 14, 0.88)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.portraitNameScrim}
                pointerEvents="none"
              />
              <View style={styles.portraitChangeBadge} pointerEvents="none">
                <MaterialIcons name="swap-horiz" size={13} color={PORTRAIT_INK} />
                <Text style={[styles.portraitChangeText, { color: PORTRAIT_INK }]} numberOfLines={1}>
                  {t('quran.audio.changeReciter')}
                </Text>
              </View>
              <CenteredText style={styles.portraitName} numberOfLines={2}>
                {RECITERS[currentReciter].name}
              </CenteredText>
            </Pressable>

            <View style={styles.fullBody}>
              <View style={styles.fullHeader}>
                <Text
                  style={[styles.fullSurahName, { fontFamily: getQuranFontFamily(), color: palette.text }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {`سورة ${surahArabic}`}
                </Text>
                <CenteredText
                  testID="quran-audio-current-ayah"
                  accessibilityLabel={`سوره ${toArabicNumerals(surahNumber)} · آیه ${toArabicNumerals(ayahNumber)}. ${ayahOfLabel}`}
                  style={[styles.ayahCounter, { color: palette.textSecondary }]}
                  numberOfLines={1}
                >
                  {toArabicNumerals(ayahNumber)} / {toArabicNumerals(resolvedScopeEnd)}
                </CenteredText>
              </View>

              <View style={[styles.fullProgressTrack, { backgroundColor: palette.divider }]}>
                <View style={[styles.fullProgressFill, { width: progressWidth, backgroundColor: palette.accent }]} />
              </View>

              <View style={styles.controlsSection}>
                <Pressable
                  testID="quran-playback-speed"
                  onPress={() => setShowSpeedModal(true)}
                  style={({ pressed }) => [
                    styles.sideButton,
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
                    name={fullPrevIcon}
                    size={28}
                    color={canSkipPrevious ? palette.text : palette.textSecondary}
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
                    <ActivityIndicator size="small" color={playIconColor} />
                  ) : (
                    <MaterialIcons name={isPlaying ? 'pause' : 'play-arrow'} size={28} color={playIconColor} />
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
                    name={fullNextIcon}
                    size={28}
                    color={canSkipNext ? palette.text : palette.textSecondary}
                  />
                </Pressable>

                <Pressable
                  testID="quran-audio-close"
                  accessibilityLabel={t('common.close')}
                  onPress={handleClose}
                  style={({ pressed }) => [
                    styles.sideButton,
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
            </View>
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
          <View style={[styles.modalContent, { backgroundColor: palette.page, direction: 'ltr' }]}>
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
                <ReciterPortrait reciter={reciter.key} size={44} borderColor={palette.accent} />
                <View style={styles.reciterOptionText}>
                  <CenteredText style={[styles.reciterOptionName, { color: palette.text }]}>
                    {reciter.name}
                  </CenteredText>
                  <CenteredText style={[styles.reciterOptionQuality, { color: palette.textSecondary }]}>
                    {reciter.quality}
                  </CenteredText>
                </View>
                {currentReciter === reciter.key ? (
                  <MaterialIcons name="check" size={24} color={palette.accent} />
                ) : (
                  <View style={styles.reciterCheckSpacer} />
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
    flexDirection: 'row',
    direction: 'ltr',
    minHeight: 122,
    alignItems: 'stretch',
  },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  portraitRail: {
    width: 84,
    alignSelf: 'stretch',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  playerPortrait: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 84,
    height: '100%',
  },
  portraitFade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 28,
  },
  portraitNameScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 52,
  },
  portraitChangeBadge: {
    position: 'absolute',
    top: 6,
    left: 5,
    right: 5,
    minHeight: 20,
    borderRadius: 10,
    backgroundColor: PORTRAIT_CREAM,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  portraitChangeText: {
    fontFamily: 'Vazirmatn',
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  portraitName: {
    paddingHorizontal: 6,
    paddingBottom: 8,
    paddingTop: 4,
    fontFamily: 'Vazirmatn',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    color: PORTRAIT_CREAM,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  fullBody: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingLeft: 4,
    paddingRight: 12,
    paddingVertical: 10,
    gap: 8,
  },
  fullHeader: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    gap: 12,
  },
  fullProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fullProgressFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 2,
  },
  ayahCounter: {
    fontFamily: 'Vazirmatn',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    marginLeft: 4,
  },
  sideButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
  compactReciterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  compactReciterCopy: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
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
  fullSurahName: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  controlsSection: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
    lineHeight: 16,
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
    width: 46,
    height: 46,
    borderRadius: 23,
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
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderBottomWidth: 1,
    gap: Spacing.sm,
  },
  reciterCheckSpacer: {
    width: 24,
    height: 24,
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
