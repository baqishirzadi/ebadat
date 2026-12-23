/**
 * Juz reader — shell, theme, settings, modes, follow, and jumps aligned with the Surah reader.
 * Translation and tafsir stay on this screen. The قرآنکریم chip opens the shared 15-line mushaf.
 */

import AppCenteredText from '@/components/CenteredText';
import { LocalizedText } from '@/components/ui/LocalizedText';
import { AudioPlayer, AyahRow, QuranDownloadCard, SurahDecoratedCard, TafsirView, QURAN_FULL_PLAYER_RESERVED_HEIGHT } from '@/components/quran';
import { QuranReaderSettingsSheet } from '@/components/quran/QuranReaderSettingsSheet';
import { QuranText } from '@/components/quran/QuranText';
import { Spacing, Typography } from '@/constants/theme';
import { useApp, useReadingPosition } from '@/context/AppContext';
import { getJuzNumberForAyah, getJuzRange } from '@/data/juzRanges';
import { getSurah as getSurahName } from '@/data/surahNames';
import { getQuranFontFamily } from '@/hooks/useFonts';
import { getPortraitWindowSize } from '@/hooks/usePortraitLock';
import { useQuranData } from '@/hooks/useQuranData';
import { useQuranReaderSettings } from '@/hooks/useQuranReaderSettings';
import type { Ayah, QuranReadingMode } from '@/types/quran';
import { backIconName, directionStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';
import { findHifzJuzStartAyah, findHifzPageForAyah } from '@/utils/hifz16';
import { audioManager, DEFAULT_QURAN_RECITER, getQuranPlaybackErrorMessage, type ReciterKey } from '@/utils/quranAudio';
import {
  getDownloadManifest,
  getDownloadManifestKey,
  getJuzDownloadScope,
  getPreferredDownloadReciter,
} from '@/utils/quranDownloadService';
import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type JuzAyahItem = {
  surahNumber: number;
  ayah: Ayah;
  dariTranslation?: string;
  pashtoTranslation?: string;
  englishTranslation?: string;
  turkishTranslation?: string;
  arabicTranslation?: string;
  surahAyahCount: number;
};

type JuzSection = {
  surahNumber: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  data: JuzAyahItem[];
};

type JuzListItem =
  | { type: 'surahHeader'; key: string; section: JuzSection; ayahCount: number }
  | { type: 'bismillah'; key: string; surahNumber: number }
  | { type: 'ayah'; key: string; ayahItem: JuzAyahItem };

const AYAH_FOLLOW_VIEW_POSITION = 0;
const JUZ_TOP_BAR_HEIGHT = 56;
const AYAH_FOLLOW_EXTRA_TOP_OFFSET = 8;
const FOLLOW_EDGE_SLACK = 12;
const FOLLOW_HARD_SNAP_DELAY = 160;

export default function JuzReaderScreen() {
  const {
    juz: juzParam,
    surah: resumeSurahParam,
    ayah: resumeAyahParam,
    jump: jumpParam,
    jumpToken: jumpTokenParam,
    resumeSource: resumeSourceParam,
    mode: modeParam,
  } = useLocalSearchParams<{
    juz: string;
    surah?: string | string[];
    ayah?: string | string[];
    jump?: string | string[];
    jumpToken?: string | string[];
    resumeSource?: string | string[];
    mode?: string | string[];
  }>();
  const navigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, state, setQuranReadingMode } = useApp();
  const { t, n, language } = useI18n();
  const { updatePosition } = useReadingPosition();
  const { getAyahsByJuz, getTranslation } = useQuranData();
  const { tokens: readerTokens } = useQuranReaderSettings();
  const quranFontFamily = getQuranFontFamily(state.preferences.quranFont);
  const arabicSize = Typography.arabic[state.preferences.arabicFontSize];
  const backIcon = backIconName(language);
  const isAndroid = Platform.OS === 'android';

  const readingMode: QuranReadingMode = state.preferences.quranReadingMode ?? (
    state.preferences.hifz16Line === false ? 'translation' : 'hifz15'
  );
  // This screen hosts translation and tafsir. A saved hifz15 preference still
  // lands here from deep links; the قرآنکریم chip then opens the mushaf.
  const effectiveMode: 'translation' | 'tafsir' =
    readingMode === 'tafsir' ? 'tafsir' : 'translation';
  const isTafsirMode = effectiveMode === 'tafsir';
  const isTranslationMode = effectiveMode === 'translation';

  const normalizedResumeSurah = Array.isArray(resumeSurahParam) ? resumeSurahParam[0] : resumeSurahParam;
  const normalizedResumeAyah = Array.isArray(resumeAyahParam) ? resumeAyahParam[0] : resumeAyahParam;
  const normalizedJumpParam = Array.isArray(jumpParam) ? jumpParam[0] : jumpParam;
  const normalizedJumpToken = Array.isArray(jumpTokenParam) ? jumpTokenParam[0] : jumpTokenParam;
  const normalizedResumeSource = Array.isArray(resumeSourceParam) ? resumeSourceParam[0] : resumeSourceParam;
  const normalizedModeParam = Array.isArray(modeParam) ? modeParam[0] : modeParam;
  const routeReadingMode: 'translation' | 'tafsir' | null =
    normalizedModeParam === 'translation' || normalizedModeParam === 'tafsir'
      ? normalizedModeParam
      : null;

  const parsedResumeSurah = Number.parseInt(normalizedResumeSurah ?? '', 10);
  const parsedResumeAyah = Number.parseInt(normalizedResumeAyah ?? '', 10);
  const resumeSurahNumber = Number.isFinite(parsedResumeSurah) && parsedResumeSurah > 0 ? parsedResumeSurah : null;
  const resumeAyahNumber = Number.isFinite(parsedResumeAyah) && parsedResumeAyah > 0 ? parsedResumeAyah : null;

  const jumpMode: 'default' | 'exact' | 'continue' | 'search_exact' =
    normalizedJumpParam === 'exact'
      ? 'exact'
      : normalizedJumpParam === 'continue'
        ? 'continue'
        : normalizedJumpParam === 'search_exact'
          ? 'search_exact'
          : 'default';

  const juzNumber = Math.min(30, Math.max(1, parseInt(juzParam || '1', 10) || 1));
  const [juzRange, setJuzRange] = useState(() => getJuzRange(juzNumber));
  const [currentVisibleSurahNumber, setCurrentVisibleSurahNumber] = useState<number>(
    () => getJuzRange(juzNumber)?.startSurah ?? juzNumber,
  );
  const [tafsirFocusSurah, setTafsirFocusSurah] = useState(
    () => resumeSurahNumber ?? getJuzRange(juzNumber)?.startSurah ?? juzNumber,
  );
  const [tafsirFocusAyah, setTafsirFocusAyah] = useState(() => resumeAyahNumber ?? 1);
  /** Landing ayah for TafsirView — only changes on explicit jumps / surah changes, not scroll. */
  const [tafsirAnchorAyah, setTafsirAnchorAyah] = useState(() => resumeAyahNumber ?? 1);
  const [tafsirJumpToken, setTafsirJumpToken] = useState(normalizedJumpToken ?? `juz-tafsir-${Date.now()}`);
  const tafsirFocusSurahRef = useRef(tafsirFocusSurah);
  tafsirFocusSurahRef.current = tafsirFocusSurah;

  const [currentlyPlaying, setCurrentlyPlaying] = useState<{ surah: number; ayah: number } | null>(null);
  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const [audioSnapshotReady, setAudioSnapshotReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playerHeight, setPlayerHeight] = useState(QURAN_FULL_PLAYER_RESERVED_HEIGHT + insets.bottom);
  const [showDownloadSheet, setShowDownloadSheet] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [downloadReciter, setDownloadReciter] = useState<ReciterKey>(DEFAULT_QURAN_RECITER);
  const [juzDownloaded, setJuzDownloaded] = useState(false);
  const [jumpFailureTarget, setJumpFailureTarget] = useState<{ surah: number; ayah: number } | null>(null);

  const flatListRef = useRef<FlatList<JuzListItem>>(null);
  const ayahRowRefs = useRef<Map<string, View>>(new Map());
  const pendingScrollTargetRef = useRef<{ surah: number; ayah: number } | null>(null);
  const activeFollowRequestIdRef = useRef(0);
  const followRetryTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastFirstVisibleAyahRef = useRef<string | null>(null);
  const handledResumeTokenRef = useRef<string>('');
  const handledPlainAyahJumpRef = useRef<string>('');
  const notificationResumeTargetKeyRef = useRef<string | null>(null);
  const notificationResumeSettledRef = useRef(true);
  const currentlyPlayingRef = useRef<{ surah: number; ayah: number } | null>(null);
  /** Last Juz ayah we owned — survives snapshot clear so cross-surah continue still works. */
  const lastJuzPlaybackRef = useRef<{ surah: number; ayah: number } | null>(null);
  const sectionsRef = useRef<JuzSection[]>([]);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50, minimumViewTime: 200 });

  const contentPaddingTop = insets.top + JUZ_TOP_BAR_HEIGHT + Spacing.sm;
  const contentPaddingBottom = showAudioPlayer ? playerHeight : Spacing.xxl + insets.bottom;
  const ayahFollowViewOffset = insets.top + JUZ_TOP_BAR_HEIGHT + AYAH_FOLLOW_EXTRA_TOP_OFFSET;
  const juzDownloadScope = useMemo(() => getJuzDownloadScope(juzNumber), [juzNumber]);
  const juzDownloadKey = useMemo(
    () => getDownloadManifestKey(downloadReciter, { type: 'juz', id: juzNumber }),
    [downloadReciter, juzNumber],
  );

  currentlyPlayingRef.current = currentlyPlaying;
  if (currentlyPlaying) lastJuzPlaybackRef.current = currentlyPlaying;

  useEffect(() => {
    let mounted = true;
    void Promise.all([getPreferredDownloadReciter(), getDownloadManifest()]).then(([preferred, entries]) => {
      if (!mounted) return;
      setDownloadReciter(preferred);
      const entry = entries.find((item) => item.key === getDownloadManifestKey(preferred, { type: 'juz', id: juzNumber }));
      setJuzDownloaded(Boolean(entry && entry.completed === entry.total && entry.total > 0));
    });
    return () => {
      mounted = false;
    };
  }, [juzNumber]);

  useEffect(() => {
    let mounted = true;
    void getDownloadManifest().then((entries) => {
      if (!mounted) return;
      const entry = entries.find((item) => item.key === juzDownloadKey);
      setJuzDownloaded(Boolean(entry && entry.completed === entry.total && entry.total > 0));
    });
    return () => {
      mounted = false;
    };
  }, [juzDownloadKey]);

  // Honor mode from SurahList / deep links (translation | tafsir only on Juz).
  useEffect(() => {
    if (!state.isInitialized || !routeReadingMode) return;
    if (effectiveMode !== routeReadingMode) {
      setQuranReadingMode(routeReadingMode);
      return;
    }
    router.setParams({ mode: undefined });
  }, [state.isInitialized, routeReadingMode, effectiveMode, setQuranReadingMode, router]);

  const sections = useMemo<JuzSection[]>(() => {
    const bySurah = new Map<number, JuzSection>();
    const items = getAyahsByJuz(juzNumber);

    for (const entry of items) {
      const surahNumber = entry.surah.number;
      const existing = bySurah.get(surahNumber);
      const row: JuzAyahItem = {
        surahNumber,
        ayah: entry.ayah,
        dariTranslation: getTranslation(surahNumber, entry.ayah.number, 'dari'),
        pashtoTranslation: getTranslation(surahNumber, entry.ayah.number, 'pashto'),
        englishTranslation: getTranslation(surahNumber, entry.ayah.number, 'english'),
        turkishTranslation: getTranslation(surahNumber, entry.ayah.number, 'turkish'),
        arabicTranslation: getTranslation(surahNumber, entry.ayah.number, 'arabic'),
        surahAyahCount: entry.surah.ayahCount,
      };

      if (!existing) {
        bySurah.set(surahNumber, {
          surahNumber,
          surahName: getSurahName(surahNumber)?.arabic || entry.surah.name,
          startAyah: entry.ayah.number,
          endAyah: entry.ayah.number,
          data: [row],
        });
      } else {
        existing.data.push(row);
        existing.endAyah = entry.ayah.number;
      }
    }

    return Array.from(bySurah.values()).sort((a, b) => a.surahNumber - b.surahNumber);
  }, [getAyahsByJuz, getTranslation, juzNumber]);

  sectionsRef.current = sections;

  const { flatItems, ayahFlatIndexMap } = useMemo(() => {
    const nextFlatItems: JuzListItem[] = [];
    const nextAyahIndexMap = new Map<string, number>();

    for (const section of sections) {
      const ayahCount = section.endAyah - section.startAyah + 1;
      nextFlatItems.push({
        type: 'surahHeader',
        key: `surah-header-${section.surahNumber}`,
        section,
        ayahCount,
      });

      const shouldShowBismillah = section.startAyah === 1 && section.surahNumber !== 1 && section.surahNumber !== 9;
      if (shouldShowBismillah) {
        nextFlatItems.push({
          type: 'bismillah',
          key: `bismillah-${section.surahNumber}`,
          surahNumber: section.surahNumber,
        });
      }

      for (const ayahItem of section.data) {
        const ayahKey = `${ayahItem.surahNumber}:${ayahItem.ayah.number}`;
        nextAyahIndexMap.set(ayahKey, nextFlatItems.length);
        nextFlatItems.push({
          type: 'ayah',
          key: `ayah-${ayahKey}`,
          ayahItem,
        });
      }
    }

    return { flatItems: nextFlatItems, ayahFlatIndexMap: nextAyahIndexMap };
  }, [sections]);

  const getAyahKey = useCallback((surah: number, ayah: number) => `${surah}:${ayah}`, []);

  const surahAyahCountBySurah = useMemo(() => {
    const map = new Map<number, number>();
    for (const section of sections) {
      const ayahCount = section.data[0]?.surahAyahCount;
      if (ayahCount) map.set(section.surahNumber, ayahCount);
    }
    return map;
  }, [sections]);

  const juzBoundsBySurah = useMemo(() => {
    const map = new Map<number, { startAyah: number; endAyah: number; totalAyahs: number }>();
    for (const section of sections) {
      map.set(section.surahNumber, {
        startAyah: section.startAyah,
        endAyah: section.endAyah,
        totalAyahs: section.data[0]?.surahAyahCount ?? section.endAyah,
      });
    }
    return map;
  }, [sections]);

  const shouldSuppressNotificationResumeFollow = useCallback(
    (surah: number, ayah: number) => {
      if (notificationResumeSettledRef.current) return false;
      const ayahKey = getAyahKey(surah, ayah);
      if (notificationResumeTargetKeyRef.current === ayahKey) return true;
      notificationResumeSettledRef.current = true;
      notificationResumeTargetKeyRef.current = null;
      return false;
    },
    [getAyahKey],
  );

  const clearFollowRetryTimeouts = useCallback(() => {
    if (followRetryTimeoutsRef.current.length === 0) return;
    followRetryTimeoutsRef.current.forEach((timeoutId) => clearTimeout(timeoutId));
    followRetryTimeoutsRef.current = [];
  }, []);

  const ayahFitsAbovePlayer = useCallback((surah: number, ayah: number): Promise<boolean> => {
    const node = ayahRowRefs.current.get(getAyahKey(surah, ayah));
    if (!node) return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (fits: boolean) => {
        if (settled) return;
        settled = true;
        resolve(fits);
      };
      const timer = setTimeout(() => finish(false), 80);
      try {
        node.measureInWindow((_x, y, _width, height) => {
          clearTimeout(timer);
          if (!Number.isFinite(y) || !Number.isFinite(height) || height <= 0) {
            finish(false);
            return;
          }
          const windowHeight = getPortraitWindowSize().height;
          const safeTop = contentPaddingTop;
          const safeBottom = windowHeight - Math.max(0, contentPaddingBottom);
          const safeHeight = safeBottom - safeTop;
          const topAligned = y >= safeTop - 1 && y <= safeTop + FOLLOW_EDGE_SLACK;
          if (height > safeHeight && topAligned) {
            finish(true);
            return;
          }
          finish(y >= safeTop - 1 && y + height <= safeBottom + 1);
        });
      } catch {
        clearTimeout(timer);
        finish(false);
      }
    });
  }, [contentPaddingBottom, contentPaddingTop, getAyahKey]);

  const scrollAyahToTop = useCallback(
    (surah: number, ayah: number, animated = true) => {
      const ayahKey = getAyahKey(surah, ayah);
      const targetIndex = ayahFlatIndexMap.get(ayahKey);
      if (targetIndex == null) return false;

      pendingScrollTargetRef.current = { surah, ayah };
      activeFollowRequestIdRef.current += 1;
      const requestId = activeFollowRequestIdRef.current;
      clearFollowRetryTimeouts();

      const scrollToTarget = (shouldAnimate: boolean) => {
        flatListRef.current?.scrollToIndex({
          index: targetIndex,
          viewPosition: AYAH_FOLLOW_VIEW_POSITION,
          viewOffset: ayahFollowViewOffset,
          animated: shouldAnimate,
        });
      };

      scrollToTarget(animated);

      const hardSnapTimeout = setTimeout(() => {
        if (activeFollowRequestIdRef.current !== requestId) return;
        if (lastFirstVisibleAyahRef.current === ayahKey) return;
        scrollToTarget(false);
      }, FOLLOW_HARD_SNAP_DELAY);
      followRetryTimeoutsRef.current.push(hardSnapTimeout);
      return true;
    },
    [ayahFlatIndexMap, ayahFollowViewOffset, clearFollowRetryTimeouts, getAyahKey],
  );

  const followAyahSoft = useCallback(
    (surah: number, ayah: number, animated = true) => {
      void ayahFitsAbovePlayer(surah, ayah).then((fits) => {
        if (fits) return;
        scrollAyahToTop(surah, ayah, animated);
      });
    },
    [ayahFitsAbovePlayer, scrollAyahToTop],
  );

  const followAyahSoftRef = useRef(followAyahSoft);
  useEffect(() => {
    followAyahSoftRef.current = followAyahSoft;
  }, [followAyahSoft]);

  const typographyFollowKey = `${state.preferences.quranFont}:${state.preferences.arabicFontSize}:${state.preferences.translationFontSize}:${readerTokens.lineHeightRatio}`;
  useEffect(() => {
    const playing = currentlyPlayingRef.current;
    if (!playing || !showAudioPlayer || isTafsirMode) return;
    const frame = requestAnimationFrame(() => {
      followAyahSoftRef.current(playing.surah, playing.ayah, false);
    });
    return () => cancelAnimationFrame(frame);
  }, [typographyFollowKey, showAudioPlayer, isTafsirMode]);

  const syncFromAudioSnapshot = useCallback(() => {
    const snapshot = audioManager.getPlaybackSnapshot();
    const snapshotJuz = snapshot.juzNumber
      ?? (snapshot.surah > 0 && snapshot.ayah > 0
        ? getJuzNumberForAyah(snapshot.surah, snapshot.ayah)
        : null);
    const isMatchingJuz =
      snapshot.isActive
      && snapshot.surah > 0
      && snapshot.ayah > 0
      && (
        (snapshot.scopeType === 'juz' && snapshotJuz === juzNumber)
        || (normalizedResumeSource === 'notification' && snapshotJuz === juzNumber)
      );

    if (!isMatchingJuz) {
      if (!audioSnapshotReady) {
        if (
          normalizedResumeSource === 'notification'
          && resumeSurahNumber
          && resumeAyahNumber
        ) {
          setCurrentlyPlaying({ surah: resumeSurahNumber, ayah: resumeAyahNumber });
          setShowAudioPlayer(true);
        }
        return;
      }
      setIsPlaying(false);
      setCurrentlyPlaying(null);
      setShowAudioPlayer(false);
      return;
    }

    setCurrentlyPlaying({ surah: snapshot.surah, ayah: snapshot.ayah });
    setShowAudioPlayer(true);
    setIsPlaying(snapshot.isPlaying);
    if (!shouldSuppressNotificationResumeFollow(snapshot.surah, snapshot.ayah) && isTranslationMode) {
      followAyahSoftRef.current(snapshot.surah, snapshot.ayah, false);
    }
  }, [
    audioSnapshotReady,
    isTranslationMode,
    juzNumber,
    normalizedResumeSource,
    resumeAyahNumber,
    resumeSurahNumber,
    shouldSuppressNotificationResumeFollow,
  ]);

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => {
      const pending = pendingScrollTargetRef.current;
      if (!pending) {
        if (jumpMode === 'exact' || jumpMode === 'search_exact') {
          setJumpFailureTarget(pendingScrollTargetRef.current);
        }
        return;
      }

      const nearIndex = Math.max(0, Math.min(info.index, info.highestMeasuredFrameIndex));
      flatListRef.current?.scrollToIndex({
        index: nearIndex,
        viewPosition: AYAH_FOLLOW_VIEW_POSITION,
        viewOffset: ayahFollowViewOffset,
        animated: false,
      });

      const retryTimeout = setTimeout(() => {
        const latestPending = pendingScrollTargetRef.current;
        if (!latestPending) return;
        const ok = scrollAyahToTop(latestPending.surah, latestPending.ayah, true);
        if (!ok && (jumpMode === 'exact' || jumpMode === 'search_exact')) {
          setJumpFailureTarget(latestPending);
        }
      }, FOLLOW_HARD_SNAP_DELAY);
      followRetryTimeoutsRef.current.push(retryTimeout);
    },
    [ayahFollowViewOffset, jumpMode, scrollAyahToTop],
  );

  const handleHeaderBack = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/quran-tab');
  }, [navigation, router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (navigation.canGoBack()) return false;
        router.replace('/(tabs)/quran-tab');
        return true;
      });
      return () => subscription.remove();
    }, [navigation, router]),
  );

  useEffect(() => {
    const range = getJuzRange(juzNumber);
    setJuzRange(range);
    setCurrentVisibleSurahNumber(range?.startSurah ?? juzNumber);
    setTafsirFocusSurah(resumeSurahNumber ?? range?.startSurah ?? juzNumber);
    setTafsirFocusAyah(resumeAyahNumber ?? 1);
    setTafsirAnchorAyah(resumeAyahNumber ?? 1);
    activeFollowRequestIdRef.current += 1;
    clearFollowRetryTimeouts();
    pendingScrollTargetRef.current = null;
    lastFirstVisibleAyahRef.current = null;
    notificationResumeSettledRef.current = true;
    notificationResumeTargetKeyRef.current = null;
    handledResumeTokenRef.current = '';
    handledPlainAyahJumpRef.current = '';
    setJumpFailureTarget(null);
    ayahRowRefs.current.clear();
  }, [clearFollowRetryTimeouts, juzNumber, resumeAyahNumber, resumeSurahNumber]);

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const startSectionPlayback = useCallback(
    (surah: number, ayah: number) => {
      const bounds = juzBoundsBySurah.get(surah);
      if (!bounds) return;
      const totalAyahs = surahAyahCountBySurah.get(surah) ?? bounds.totalAyahs;
      setIsPlaying(true);
      setShowAudioPlayer(true);
      setCurrentlyPlaying({ surah, ayah });
      void audioManager
        .playAyah(surah, ayah, totalAyahs, true, true, {
          type: 'juz',
          startAyah: bounds.startAyah,
          endAyah: bounds.endAyah,
          juzNumber,
        })
        .catch((error) => {
          Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
        });
    },
    [juzBoundsBySurah, juzNumber, language, surahAyahCountBySurah, t],
  );

  const continueToNextSurahInJuz = useCallback(
    (fromSurah: number, fromAyah: number) => {
      const list = sectionsRef.current;
      const index = list.findIndex((section) => section.surahNumber === fromSurah);
      if (index < 0) return false;
      const section = list[index];
      if (fromAyah < section.endAyah) return false;
      const next = list[index + 1];
      if (!next) return false;
      startSectionPlayback(next.surahNumber, next.startAyah);
      return true;
    },
    [startSectionPlayback],
  );

  useEffect(() => {
    audioManager.setOnAyahChange((surah, ayah) => {
      const snapshot = audioManager.getPlaybackSnapshot();
      if (!(snapshot.isActive && snapshot.scopeType === 'juz' && snapshot.juzNumber === juzNumber)) {
        return;
      }
      setCurrentlyPlaying({ surah, ayah });
      setShowAudioPlayer(true);
      setIsPlaying(true);
      // Same-surah audio only updates focus (no remount). Crossing into a new
      // surah re-anchors TafsirView via jumpToken + surah key.
      if (surah !== tafsirFocusSurahRef.current) {
        setTafsirFocusSurah(surah);
        setTafsirAnchorAyah(ayah);
        setTafsirJumpToken(`audio-surah-${surah}-${ayah}-${Date.now()}`);
      }
      setTafsirFocusAyah(ayah);
      if (!shouldSuppressNotificationResumeFollow(surah, ayah) && isTranslationMode) {
        followAyahSoftRef.current(surah, ayah, true);
      }
    });

    audioManager.setOnPlaybackEnd(() => {
      const playing = currentlyPlayingRef.current ?? lastJuzPlaybackRef.current;
      if (playing && continueToNextSurahInJuz(playing.surah, playing.ayah)) {
        return;
      }
      lastJuzPlaybackRef.current = null;
      setIsPlaying(false);
      setCurrentlyPlaying(null);
      setShowAudioPlayer(false);
    });

    const unsubscribe = audioManager.subscribe(() => {
      syncFromAudioSnapshot();
    });

    void audioManager.initialize().then(() => {
      setAudioSnapshotReady(true);
      syncFromAudioSnapshot();
    });

    return () => {
      unsubscribe();
      activeFollowRequestIdRef.current += 1;
      clearFollowRetryTimeouts();
      audioManager.setOnAyahChange(null);
      audioManager.setOnPlaybackEnd(null);
    };
  }, [
    clearFollowRetryTimeouts,
    continueToNextSurahInJuz,
    isTranslationMode,
    juzNumber,
    shouldSuppressNotificationResumeFollow,
    syncFromAudioSnapshot,
  ]);

  const jumpToAyah = useCallback(
    (surah: number, ayah: number, animated: boolean, markFailure: boolean) => {
      const bounds = juzBoundsBySurah.get(surah);
      if (!bounds || ayah < bounds.startAyah || ayah > bounds.endAyah) {
        if (markFailure) setJumpFailureTarget({ surah, ayah });
        return;
      }
      setJumpFailureTarget(null);
      setCurrentVisibleSurahNumber(surah);
      const ok = scrollAyahToTop(surah, ayah, animated);
      if (!ok && markFailure) setJumpFailureTarget({ surah, ayah });
    },
    [juzBoundsBySurah, scrollAyahToTop],
  );

  // Tokenized jumps (continue / exact / search_exact).
  useEffect(() => {
    if (!normalizedJumpToken || handledResumeTokenRef.current === normalizedJumpToken) return;
    if (
      normalizedJumpParam !== 'continue'
      && normalizedJumpParam !== 'exact'
      && normalizedJumpParam !== 'search_exact'
    ) {
      return;
    }
    if (!resumeSurahNumber || !resumeAyahNumber) return;

    const bounds = juzBoundsBySurah.get(resumeSurahNumber);
    if (!bounds) return;
    if (resumeAyahNumber < bounds.startAyah || resumeAyahNumber > bounds.endAyah) return;

    handledResumeTokenRef.current = normalizedJumpToken;
    const isNotificationResume = normalizedResumeSource === 'notification';
    notificationResumeSettledRef.current = !isNotificationResume;
    notificationResumeTargetKeyRef.current = isNotificationResume
      ? getAyahKey(resumeSurahNumber, resumeAyahNumber)
      : null;
    setCurrentVisibleSurahNumber(resumeSurahNumber);
    setTafsirFocusSurah(resumeSurahNumber);
    setTafsirFocusAyah(resumeAyahNumber);
    setTafsirAnchorAyah(resumeAyahNumber);

    if (isTafsirMode) {
      setTafsirFocusSurah(resumeSurahNumber);
      setTafsirFocusAyah(resumeAyahNumber);
      setTafsirAnchorAyah(resumeAyahNumber);
      setTafsirJumpToken(normalizedJumpToken);
      return;
    }

    requestAnimationFrame(() => {
      jumpToAyah(
        resumeSurahNumber,
        resumeAyahNumber,
        false,
        normalizedJumpParam === 'exact' || normalizedJumpParam === 'search_exact',
      );
    });
  }, [
    getAyahKey,
    isTafsirMode,
    jumpToAyah,
    juzBoundsBySurah,
    normalizedJumpParam,
    normalizedJumpToken,
    normalizedResumeSource,
    resumeAyahNumber,
    resumeSurahNumber,
  ]);

  // Plain ayah param without jump token (deep link / open-from-section).
  useEffect(() => {
    if (normalizedJumpToken) return;
    if (!resumeSurahNumber || !resumeAyahNumber) return;
    const key = `${juzNumber}:${resumeSurahNumber}:${resumeAyahNumber}`;
    if (handledPlainAyahJumpRef.current === key) return;
    const bounds = juzBoundsBySurah.get(resumeSurahNumber);
    if (!bounds) return;
    if (resumeAyahNumber < bounds.startAyah || resumeAyahNumber > bounds.endAyah) return;

    handledPlainAyahJumpRef.current = key;
    setCurrentVisibleSurahNumber(resumeSurahNumber);
    setTafsirFocusSurah(resumeSurahNumber);
    setTafsirFocusAyah(resumeAyahNumber);
    setTafsirAnchorAyah(resumeAyahNumber);
    if (isTafsirMode) {
      setTafsirJumpToken(`plain-${key}`);
      return;
    }
    requestAnimationFrame(() => {
      jumpToAyah(resumeSurahNumber, resumeAyahNumber, false, false);
    });
  }, [
    isTafsirMode,
    jumpToAyah,
    juzBoundsBySurah,
    juzNumber,
    normalizedJumpToken,
    resumeAyahNumber,
    resumeSurahNumber,
  ]);

  const handlePlayAyah = useCallback(
    (item: JuzAyahItem) => {
      const bounds = juzBoundsBySurah.get(item.surahNumber);
      if (!bounds) return;

      const isSameAyah =
        currentlyPlaying?.surah === item.surahNumber && currentlyPlaying?.ayah === item.ayah.number;

      if (isSameAyah && audioManager.getIsPlaying()) {
        lastJuzPlaybackRef.current = null;
        setIsPlaying(false);
        setCurrentlyPlaying(null);
        setShowAudioPlayer(false);
        void audioManager.stop();
        return;
      }

      if (
        isSameAyah
        && !audioManager.getIsPlaying()
        && audioManager.getCurrentSurah() === item.surahNumber
        && audioManager.getCurrentAyah() === item.ayah.number
      ) {
        setIsPlaying(true);
        setShowAudioPlayer(true);
        void audioManager.resume();
        return;
      }

      startSectionPlayback(item.surahNumber, item.ayah.number);
    },
    [currentlyPlaying, juzBoundsBySurah, startSectionPlayback],
  );

  const handlePlayAyahFromTafsir = useCallback(
    (surahNum: number, ayahNum: number) => {
      const bounds = juzBoundsBySurah.get(surahNum);
      if (!bounds) return;
      const clamped = Math.min(Math.max(ayahNum, bounds.startAyah), bounds.endAyah);
      startSectionPlayback(surahNum, clamped);
    },
    [juzBoundsBySurah, startSectionPlayback],
  );

  const handlePlayContinuous = useCallback(() => {
    if (!currentlyPlaying) return;
    startSectionPlayback(currentlyPlaying.surah, currentlyPlaying.ayah);
  }, [currentlyPlaying, startSectionPlayback]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
    void audioManager.pause();
  }, []);

  const handleResume = useCallback(() => {
    setIsPlaying(true);
    void audioManager.resume();
  }, []);

  const handleStop = useCallback(() => {
    lastJuzPlaybackRef.current = null;
    setIsPlaying(false);
    setCurrentlyPlaying(null);
    setShowAudioPlayer(false);
    void audioManager.stop();
  }, []);

  const handleAudioClose = useCallback(() => {
    handleStop();
  }, [handleStop]);

  const applyModeRoute = useCallback((target: { surah: number; ayah: number; mode: 'translation' | 'tafsir' }) => {
    router.setParams({
      surah: String(target.surah),
      ayah: String(target.ayah),
      jump: 'exact',
      jumpToken: `mode-${target.surah}-${target.ayah}-${Date.now()}`,
      mode: target.mode,
    });
  }, [router]);

  const resolveModeSwitchTarget = useCallback(() => {
    const snapshot = audioManager.getPlaybackSnapshot();
    const audioFollowed =
      snapshot.isActive
      && snapshot.scopeType === 'juz'
      && snapshot.juzNumber === juzNumber
      && snapshot.ayah > 0;
    if (audioFollowed) {
      return {
        surah: snapshot.surah,
        ayah: snapshot.ayah,
        audioFollowed: true,
        isPlaying: snapshot.isPlaying,
      };
    }
    return {
      surah: currentVisibleSurahNumber,
      ayah: tafsirFocusAyah > 0 ? tafsirFocusAyah : (resumeAyahNumber ?? 1),
      audioFollowed: false,
      isPlaying: false,
    };
  }, [currentVisibleSurahNumber, juzNumber, resumeAyahNumber, tafsirFocusAyah]);

  const switchToTranslation = useCallback(() => {
    if (isTranslationMode) return;
    const target = resolveModeSwitchTarget();
    setCurrentlyPlaying(target.audioFollowed ? { surah: target.surah, ayah: target.ayah } : null);
    setIsPlaying(target.audioFollowed && target.isPlaying);
    setShowAudioPlayer(target.audioFollowed);
    setTafsirFocusSurah(target.surah);
    setTafsirFocusAyah(target.ayah);
    setTafsirAnchorAyah(target.ayah);
    setQuranReadingMode('translation');
    applyModeRoute({ ...target, mode: 'translation' });
  }, [applyModeRoute, isTranslationMode, resolveModeSwitchTarget, setQuranReadingMode]);

  const switchToTafsir = useCallback(() => {
    if (isTafsirMode) return;
    const target = resolveModeSwitchTarget();
    setCurrentlyPlaying(target.audioFollowed ? { surah: target.surah, ayah: target.ayah } : null);
    setIsPlaying(target.audioFollowed && target.isPlaying);
    setShowAudioPlayer(target.audioFollowed);
    setTafsirFocusSurah(target.surah);
    setTafsirFocusAyah(target.ayah);
    setTafsirAnchorAyah(target.ayah);
    setTafsirJumpToken(`mode-tafsir-${target.surah}-${target.ayah}-${Date.now()}`);
    setQuranReadingMode('tafsir');
    applyModeRoute({ ...target, mode: 'tafsir' });
  }, [applyModeRoute, isTafsirMode, resolveModeSwitchTarget, setQuranReadingMode]);

  const switchToHifz15 = useCallback(() => {
    const target = resolveModeSwitchTarget();
    const juzStart = findHifzJuzStartAyah(juzNumber);
    const surah = target.surah > 0 ? target.surah : (juzStart?.surah ?? 1);
    const ayah = target.ayah > 0 ? target.ayah : (juzStart?.ayah ?? 1);
    const page = findHifzPageForAyah(surah, ayah) ?? juzStart?.page ?? 1;
    setQuranReadingMode('hifz15');
    router.push(`/quran/${surah}?ayah=${ayah}&hifzPage=${page}&mode=hifz15`);
  }, [juzNumber, resolveModeSwitchTarget, router, setQuranReadingMode]);

  const openTafsirForAyah = useCallback((targetSurah: number, targetAyah: number) => {
    const ayah = Math.max(1, targetAyah);
    const snapshot = audioManager.getPlaybackSnapshot();
    const audioOnJuz =
      snapshot.isActive
      && snapshot.scopeType === 'juz'
      && snapshot.juzNumber === juzNumber
      && snapshot.ayah > 0;
    setCurrentlyPlaying(audioOnJuz ? { surah: snapshot.surah, ayah: snapshot.ayah } : null);
    setIsPlaying(audioOnJuz && snapshot.isPlaying);
    setShowAudioPlayer(audioOnJuz);
    setTafsirFocusSurah(targetSurah);
    setTafsirFocusAyah(ayah);
    setTafsirAnchorAyah(ayah);
    setTafsirJumpToken(`open-tafsir-${targetSurah}-${ayah}-${Date.now()}`);
    setQuranReadingMode('tafsir');
    applyModeRoute({ surah: targetSurah, ayah, mode: 'tafsir' });
  }, [applyModeRoute, juzNumber, setQuranReadingMode]);

  const handleOpenFullSurah = useCallback(
    (section: JuzSection) => {
      router.push(`/quran/${section.surahNumber}?ayah=${section.startAyah}&mode=${effectiveMode}`);
    },
    [effectiveMode, router],
  );

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<JuzListItem>[] }) => {
      const firstVisibleAyah = viewableItems.find(
        (token) => token.isViewable && token.item?.type === 'ayah',
      );
      if (!firstVisibleAyah?.item || firstVisibleAyah.item.type !== 'ayah') return;

      const { surahNumber, ayah } = firstVisibleAyah.item.ayahItem;
      lastFirstVisibleAyahRef.current = getAyahKey(surahNumber, ayah.number);
      if (
        !notificationResumeSettledRef.current
        && notificationResumeTargetKeyRef.current === lastFirstVisibleAyahRef.current
      ) {
        notificationResumeSettledRef.current = true;
        notificationResumeTargetKeyRef.current = null;
        pendingScrollTargetRef.current = null;
      }
      setCurrentVisibleSurahNumber((prev) => (prev === surahNumber ? prev : surahNumber));
      if (!isTafsirMode) {
        setTafsirFocusSurah(surahNumber);
        setTafsirFocusAyah(ayah.number);
      }
      updatePosition({
        surahNumber,
        ayahNumber: ayah.number,
        page: ayah.page,
      });
    },
    [getAyahKey, isTafsirMode, updatePosition],
  );

  const handleTafsirAyahChange = useCallback((surahNum: number, ayahNum: number) => {
    setTafsirFocusSurah(surahNum);
    setTafsirFocusAyah(ayahNum);
    setCurrentVisibleSurahNumber(surahNum);
    updatePosition({
      surahNumber: surahNum,
      ayahNumber: ayahNum,
      page: 0,
    });
  }, [updatePosition]);

  const handleJumpRetry = useCallback(() => {
    if (!jumpFailureTarget) return;
    jumpToAyah(jumpFailureTarget.surah, jumpFailureTarget.ayah, true, true);
  }, [jumpFailureTarget, jumpToAyah]);

  const renderSurahHeader = useCallback(
    (section: JuzSection, ayahCount: number) => (
      <SurahDecoratedCard
        surahNumber={section.surahNumber}
        title={t('quran.search.surahLabel', { number: section.surahName })}
        subtitle={t('quran.ayahSpan', { start: n(section.startAyah), end: n(section.endAyah) })}
        metaIcon="menu-book"
        metaTop={t('quran.insideJuz', { number: n(juzNumber) })}
        metaBottom={t('quran.ayahCount', { count: n(ayahCount) })}
        actionIcon="open-in-new"
        onPress={() => handleOpenFullSurah(section)}
        style={[
          styles.sectionHeaderCard,
          {
            backgroundColor: readerTokens.surface,
            borderColor: readerTokens.border,
          },
        ]}
      />
    ),
    [handleOpenFullSurah, juzNumber, n, readerTokens.border, readerTokens.surface, t],
  );

  const renderBismillah = useCallback(() => {
    const bismillahColor = readerTokens.arabic;
    const lineHeight = Math.round(arabicSize * 2.25);
    return (
      <View
        style={[
          styles.bismillahContainer,
          {
            backgroundColor: readerTokens.surface,
            borderColor: `${readerTokens.accent}59`,
          },
        ]}
      >
        <View style={[styles.bismillahTopLine, { backgroundColor: `${readerTokens.accent}40` }]} />
        <View style={[styles.bismillahBottomLine, { backgroundColor: `${readerTokens.accent}40` }]} />
        <QuranText
          style={{
            color: bismillahColor,
            fontFamily: quranFontFamily,
            fontSize: arabicSize,
            lineHeight,
          }}
        >
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </QuranText>
      </View>
    );
  }, [arabicSize, quranFontFamily, readerTokens.accent, readerTokens.arabic, readerTokens.surface]);

  const renderItem = useCallback(
    ({ item }: { item: JuzListItem }) => {
      if (item.type === 'surahHeader') {
        return renderSurahHeader(item.section, item.ayahCount);
      }
      if (item.type === 'bismillah') {
        return renderBismillah();
      }

      const ayahItem = item.ayahItem;
      const ayahKey = getAyahKey(ayahItem.surahNumber, ayahItem.ayah.number);
      const isAyahPlaying =
        currentlyPlaying?.surah === ayahItem.surahNumber
        && currentlyPlaying?.ayah === ayahItem.ayah.number;

      return (
        <View
          ref={(node) => {
            if (node) ayahRowRefs.current.set(ayahKey, node);
            else ayahRowRefs.current.delete(ayahKey);
          }}
          collapsable={false}
        >
          <AyahRow
            ayah={ayahItem.ayah}
            surahNumber={ayahItem.surahNumber}
            dariTranslation={ayahItem.dariTranslation}
            pashtoTranslation={ayahItem.pashtoTranslation}
            englishTranslation={ayahItem.englishTranslation}
            turkishTranslation={ayahItem.turkishTranslation}
            arabicTranslation={ayahItem.arabicTranslation}
            isPlaying={isAyahPlaying}
            onPlayPress={() => handlePlayAyah(ayahItem)}
            onTafsirPress={() => openTafsirForAyah(ayahItem.surahNumber, ayahItem.ayah.number)}
            readerTokens={readerTokens}
          />
        </View>
      );
    },
    [
      currentlyPlaying,
      getAyahKey,
      handlePlayAyah,
      openTafsirForAyah,
      readerTokens,
      renderBismillah,
      renderSurahHeader,
    ],
  );

  if (!juzRange || sections.length === 0) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: readerTokens.page }]}>
        <AppCenteredText style={[styles.errorText, { color: readerTokens.textSecondary }]}>
          {t('quran.juzNotFound')}
        </AppCenteredText>
      </View>
    );
  }

  const currentSurahArabic = getSurahName(currentVisibleSurahNumber)?.arabic ?? '';
  const titleText = currentSurahArabic
    ? `سورة ${currentSurahArabic}`
    : t('quran.juzTitle', { number: n(juzNumber) });
  return (
    <View style={[styles.container, { backgroundColor: readerTokens.page }]}>
      <StatusBar style={readerTokens.isDark ? 'light' : 'dark'} />

      <View
        style={[
          styles.topBar,
          isAndroid ? styles.topBarAndroid : styles.topBarIos,
          {
            paddingTop: insets.top,
            height: insets.top + JUZ_TOP_BAR_HEIGHT,
            backgroundColor: readerTokens.page,
            borderBottomColor: readerTokens.border,
          },
        ]}
      >
        <Pressable
          testID="quran-juz-back"
          accessibilityRole="button"
          onPress={handleHeaderBack}
          hitSlop={isAndroid ? 12 : 8}
          style={[styles.topBarBackButton, isAndroid && styles.topBarIconButtonAndroid, { backgroundColor: readerTokens.surface }]}
        >
          <View style={styles.iconLtr}>
            <MaterialIcons name={backIcon} size={22} color={readerTokens.text} />
          </View>
        </Pressable>

        <LocalizedText
          testID="quran-juz-title"
          style={[styles.topBarTitle, { fontFamily: quranFontFamily, color: readerTokens.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
        >
          {titleText}
        </LocalizedText>

        <View style={[styles.topBarSide, isAndroid && styles.topBarSideAndroid]}>
          <View
            style={[
              styles.modeSwitch,
              isAndroid && styles.modeSwitchAndroid,
              directionStyle(language),
              { borderColor: readerTokens.border, backgroundColor: readerTokens.surface },
            ]}
          >
            {([
              {
                id: 'hifz15' as const,
                testID: 'quran-juz-hifz16',
                label: t('quran.reading.hifz16.chip'),
                selected: false,
                onPress: switchToHifz15,
              },
              {
                id: 'translation' as const,
                testID: 'quran-juz-translation',
                label: t('quran.reading.translation'),
                selected: isTranslationMode,
                onPress: switchToTranslation,
              },
              {
                id: 'tafsir' as const,
                testID: 'quran-juz-tafsir',
                label: t('quran.reading.tafsir.chip'),
                selected: isTafsirMode,
                onPress: switchToTafsir,
              },
            ]).map((segment) => (
              <Pressable
                key={segment.id}
                testID={segment.testID}
                accessibilityLabel={segment.label}
                accessibilityState={{ selected: segment.selected }}
                onPress={segment.onPress}
                hitSlop={isAndroid ? 6 : 4}
                style={[
                  styles.modeSegment,
                  isAndroid && styles.modeSegmentAndroid,
                  segment.selected && [
                    styles.modeSegmentActive,
                    {
                      backgroundColor: readerTokens.page,
                      borderColor: readerTokens.accent,
                    },
                  ],
                ]}
              >
                <LocalizedText
                  style={[
                    styles.modeSegmentText,
                    isAndroid && styles.modeSegmentTextAndroid,
                    { color: segment.selected ? readerTokens.accent : readerTokens.textSecondary },
                    segment.selected && styles.modeSegmentTextActive,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {segment.label}
                </LocalizedText>
              </Pressable>
            ))}
          </View>

          <Pressable
            testID="quran-download-juz-header"
            accessibilityLabel={juzDownloaded ? t('quran.downloaded') : t('quran.download.action')}
            onPress={() => setShowDownloadSheet(true)}
            hitSlop={isAndroid ? 12 : 8}
            style={[styles.topBarDownloadButton, isAndroid && styles.topBarIconButtonAndroid, { backgroundColor: readerTokens.surface }]}
          >
            <MaterialIcons
              name={juzDownloaded ? 'check-circle' : 'download'}
              size={20}
              color={readerTokens.accent}
            />
          </Pressable>

          <Pressable
            testID="quran-juz-settings"
            onPress={() => setSettingsOpen(true)}
            hitSlop={isAndroid ? 12 : 8}
            style={[styles.topBarDownloadButton, isAndroid && styles.topBarIconButtonAndroid, { backgroundColor: readerTokens.surface }]}
          >
            <MaterialIcons name="tune" size={20} color={readerTokens.accent} />
          </Pressable>
        </View>
      </View>

      {isTafsirMode ? (
        <TafsirView
          key={`juz-tafsir-${tafsirFocusSurah}-${tafsirJumpToken}`}
          surahNumber={tafsirFocusSurah}
          initialAyah={tafsirAnchorAyah}
          jumpToken={tafsirJumpToken}
          onPlayAyah={handlePlayAyahFromTafsir}
          onAyahChange={handleTafsirAyahChange}
          onSwitchToTranslation={switchToTranslation}
          activePlayingAyah={
            currentlyPlaying?.surah === tafsirFocusSurah ? currentlyPlaying.ayah : null
          }
          isPlaying={isPlaying}
          contentPaddingTop={contentPaddingTop}
          contentPaddingBottom={contentPaddingBottom}
          readerTokens={readerTokens}
        />
      ) : (
        <>
          {jumpFailureTarget && (jumpMode === 'exact' || jumpMode === 'search_exact') ? (
            <View
              style={[
                styles.jumpFailureBanner,
                {
                  top: contentPaddingTop,
                  backgroundColor: readerTokens.surface,
                  borderColor: readerTokens.border,
                },
              ]}
            >
              <AppCenteredText style={[styles.jumpFailureText, { color: readerTokens.text }]}>
                {jumpMode === 'search_exact' ? t('quran.jump.searchFailed') : t('quran.jump.exactFailed')}
              </AppCenteredText>
              <Pressable
                onPress={handleJumpRetry}
                style={({ pressed }) => [
                  styles.jumpRetryButton,
                  { backgroundColor: readerTokens.accent },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <AppCenteredText style={[styles.jumpRetryButtonText, { color: theme.onTint }]}>
                  {t('common.retry')}
                </AppCenteredText>
              </Pressable>
            </View>
          ) : null}

          <FlatList
            ref={flatListRef}
            data={flatItems}
            keyExtractor={(item) => item.key}
            renderItem={renderItem}
            onScrollToIndexFailed={handleScrollToIndexFailed}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig.current}
            contentContainerStyle={[
              styles.listContent,
              { paddingTop: contentPaddingTop, paddingBottom: contentPaddingBottom },
            ]}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={7}
            removeClippedSubviews
            showsVerticalScrollIndicator={false}
          />
        </>
      )}

      {showAudioPlayer && currentlyPlaying && (
        <AudioPlayer
          surahNumber={currentlyPlaying.surah}
          ayahNumber={currentlyPlaying.ayah}
          totalAyahs={surahAyahCountBySurah.get(currentlyPlaying.surah) ?? 0}
          scopeType="juz"
          scopeStartAyah={juzBoundsBySurah.get(currentlyPlaying.surah)?.startAyah ?? 1}
          scopeEndAyah={juzBoundsBySurah.get(currentlyPlaying.surah)?.endAyah}
          juzNumber={juzNumber}
          isVisible={showAudioPlayer}
          isPlaying={isPlaying}
          readerTokens={readerTokens}
          onHeightChange={setPlayerHeight}
          onPlayContinuous={handlePlayContinuous}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onClose={handleAudioClose}
        />
      )}

      <QuranDownloadCard
        visible={showDownloadSheet}
        scope={juzDownloadScope}
        theme={theme}
        title={t('quran.downloadJuz', { number: n(juzNumber) })}
        primaryLabel={t('quran.download.action')}
        onClose={() => setShowDownloadSheet(false)}
        onCompleted={(nextReciter) => {
          setDownloadReciter(nextReciter);
          setJuzDownloaded(true);
        }}
      />

      <QuranReaderSettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fixedMushaf={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.subtitle,
  },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 80,
    // Always RTL for this chrome: exit on the right, then title, then actions.
    direction: 'rtl',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    gap: 8,
  },
  topBarIos: {
    elevation: 80,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: Spacing.md,
  },
  topBarAndroid: {
    elevation: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  topBarBackButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  topBarIconButtonAndroid: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  iconLtr: {
    direction: 'ltr',
  },
  topBarTitle: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 16,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  topBarSide: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
  },
  topBarSideAndroid: {
    gap: 4,
  },
  topBarDownloadButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  modeSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 2,
    gap: 2,
  },
  modeSwitchAndroid: {
    height: 40,
    borderRadius: 14,
    paddingHorizontal: 3,
    gap: 2,
  },
  modeSegment: {
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeSegmentAndroid: {
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 11,
  },
  modeSegmentActive: {
    borderWidth: 1.5,
  },
  modeSegmentText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 12,
  },
  modeSegmentTextAndroid: {
    fontSize: 12,
  },
  modeSegmentTextActive: {
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: Spacing.xxl,
  },
  sectionHeaderCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  bismillahContainer: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  bismillahTopLine: {
    position: 'absolute',
    top: 8,
    left: 36,
    right: 36,
    height: 1.5,
    borderRadius: 1,
  },
  bismillahBottomLine: {
    position: 'absolute',
    bottom: 6,
    left: 36,
    right: 36,
    height: 1.5,
    borderRadius: 1,
  },
  jumpFailureBanner: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 60,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  jumpFailureText: {
    flex: 1,
    fontFamily: 'Vazirmatn',
    fontSize: 13,
    writingDirection: 'rtl',
  },
  jumpRetryButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  jumpRetryButtonText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 12,
  },
});
