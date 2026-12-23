/**
 * Quran Reader Screen
 * Displays individual surah with MushafView and AudioPlayer
 * No English - All Arabic/Dari
 */

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';

import { View, StyleSheet, Pressable, Alert, BackHandler, Platform } from 'react-native';
import { LocalizedText } from '@/components/ui/LocalizedText';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import { useQuranData } from '@/hooks/useQuranData';
import { pinSurahInCache } from '@/hooks/useSurahData';
import { getQuranFontFamily } from '@/hooks/useFonts';
import { MushafView, AudioPlayer, Hifz15View, QuranDownloadCard, TafsirView, QURAN_COMPACT_PLAYER_HEIGHT, QURAN_FULL_PLAYER_RESERVED_HEIGHT } from '@/components/quran';
import type { QuranReadingMode } from '@/types/quran';
import audioManager, { getQuranPlaybackErrorMessage } from '@/utils/quranAudio';
import {
  findHifzPageForAyah,
  getHifzPage,
  getHifzSurahStartPage,
  HIFZ16_PAGE_COUNT,
  pageHeaderSurah,
} from '@/utils/hifz16';
import {
  getDownloadManifest,
  getDownloadManifestKey,
  getJuzDownloadScope,
  getPreferredDownloadReciter,
  getSurahDownloadScope,
} from '@/utils/quranDownloadService';
import { Spacing } from '@/constants/theme';
import { getSurah as getSurahName, toArabicNumerals } from '@/data/surahNames';
import AppCenteredText from '@/components/CenteredText';
import { backIconName, directionStyle } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';
import { QuranReaderSettingsSheet } from '@/components/quran/QuranReaderSettingsSheet';
import { useQuranReaderSettings } from '@/hooks/useQuranReaderSettings';

const SURAH_TOP_BAR_HEIGHT = 56;
const QURAN_FONT_SIZES = ['small', 'medium', 'large', 'xlarge'] as const;

type ForcedHifzTarget = {
  page: number;
  surah: number;
  ayah: number;
};

/** Immediate scroll target while router.setParams is still settling after a mode chip switch. */
type ForcedScrollTarget = {
  surah: number;
  ayah: number;
};

export default function QuranReaderScreen() {
  const {
    surah: surahParam,
    ayah: ayahParam,
    hifzPage: hifzPageParam,
    jump: jumpParam,
    jumpToken: jumpTokenParam,
    resumeSource: resumeSourceParam,
    mode: modeParam,
  } = useLocalSearchParams<{
    surah: string | string[];
    ayah?: string | string[];
    hifzPage?: string | string[];
    jump?: string | string[];
    jumpToken?: string | string[];
    resumeSource?: string | string[];
    mode?: string | string[];
  }>();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { theme, state, setQuranReadingMode } = useApp();
  const { t, n, language } = useI18n();
  const { getSurah } = useQuranData();
  const quranFontFamily = getQuranFontFamily(state.preferences.quranFont);
  const readingMode: QuranReadingMode = state.preferences.quranReadingMode ?? (
    state.preferences.hifz16Line === false ? 'translation' : 'hifz15'
  );
  const hifz16Line = readingMode === 'hifz15';
  const isTafsirMode = readingMode === 'tafsir';
  const isTranslationMode = readingMode === 'translation';
  const backIcon = backIconName(language);
  const { tokens: readerTokens } = useQuranReaderSettings();
  const isAndroid = Platform.OS === 'android';

  const normalizedSurahParam = Array.isArray(surahParam) ? surahParam[0] : surahParam;
  const normalizedAyahParam = Array.isArray(ayahParam) ? ayahParam[0] : ayahParam;
  const normalizedHifzPageParam = Array.isArray(hifzPageParam) ? hifzPageParam[0] : hifzPageParam;
  const normalizedJumpParam = Array.isArray(jumpParam) ? jumpParam[0] : jumpParam;
  const normalizedJumpToken = Array.isArray(jumpTokenParam) ? jumpTokenParam[0] : jumpTokenParam;
  const normalizedResumeSource = Array.isArray(resumeSourceParam) ? resumeSourceParam[0] : resumeSourceParam;
  const normalizedModeParam = Array.isArray(modeParam) ? modeParam[0] : modeParam;
  const routeReadingMode: QuranReadingMode | null =
    normalizedModeParam === 'hifz15'
    || normalizedModeParam === 'translation'
    || normalizedModeParam === 'tafsir'
      ? normalizedModeParam
      : null;

  const parsedSurahNumber = Number.parseInt(normalizedSurahParam ?? '', 10);
  const surahNumber = Number.isFinite(parsedSurahNumber) && parsedSurahNumber > 0
    ? parsedSurahNumber
    : 1;

  const parsedAyahNumber = Number.parseInt(normalizedAyahParam ?? '', 10);
  const initialAyah = Number.isFinite(parsedAyahNumber) && parsedAyahNumber > 0
    ? parsedAyahNumber
    : 1;
  const parsedHifzPage = Number.parseInt(normalizedHifzPageParam ?? '', 10);
  const requestedHifzPage = Number.isFinite(parsedHifzPage) && getHifzPage(parsedHifzPage)
    ? parsedHifzPage
    : null;
  const jumpMode: 'default' | 'exact' | 'continue' | 'search_exact' =
    normalizedJumpParam === 'exact'
      ? 'exact'
      : normalizedJumpParam === 'continue'
        ? 'continue'
        : normalizedJumpParam === 'search_exact'
          ? 'search_exact'
          : 'default';
  // The fixed 15-line page does not use the translation file. Parsing it here, especially
  // Baqarah, blocked the first paint of the mushaf.
  const surah = useMemo(
    () => (hifz16Line ? undefined : getSurah(surahNumber)),
    [getSurah, hifz16Line, surahNumber],
  );
  const [hifzVisibleSurah, setHifzVisibleSurah] = useState(surahNumber);
  const [hifzVisibleAyah, setHifzVisibleAyah] = useState(initialAyah);
  const [translationVisibleAyah, setTranslationVisibleAyah] = useState(initialAyah);
  const [tafsirVisibleAyah, setTafsirVisibleAyah] = useState(initialAyah);
  const [hifzVisiblePage, setHifzVisiblePage] = useState<number | null>(() =>
    requestedHifzPage ?? findHifzPageForAyah(surahNumber, initialAyah),
  );
  const [hifzOnDedication, setHifzOnDedication] = useState(false);
  const [hifzOnKhatm, setHifzOnKhatm] = useState(false);
  const [hifzOnCredits, setHifzOnCredits] = useState(false);
  const [forcedHifz, setForcedHifz] = useState<ForcedHifzTarget | null>(null);
  // Frozen initial target for non-chip entry so route-param echoes from
  // onHifzVisiblePosition never change Hifz15View's mount key or initial props.
  const [hifzMount, setHifzMount] = useState<{
    surah: number;
    ayah: number;
    page: number | null;
    rev: number;
  }>(() => ({
    surah: surahNumber,
    ayah: initialAyah,
    page: requestedHifzPage,
    rev: 0,
  }));
  const [forcedScrollTarget, setForcedScrollTarget] = useState<ForcedScrollTarget | null>(null);
  // Surah whose recitation this screen started. Playback of that surah keeps
  // the highlight and the player even after a swipe leaves the route surah.
  const followedPlaybackSurahRef = useRef<number | null>(null);
  /** Route keys echoed by setParams for settled hifz pages — do not rewind or remount. */
  const hifzRouteEchoesRef = useRef<Set<string>>(new Set());
  const hifzRouteInitializedRef = useRef(false);
  const hifzPageNumber = hifzVisiblePage ?? findHifzPageForAyah(hifzVisibleSurah, hifzVisibleAyah);
  const headerSurahNumber = useMemo(() => {
    if (!hifz16Line || hifzOnDedication || hifzOnKhatm || hifzOnCredits) return surahNumber;
    if (hifzPageNumber == null) return hifzVisibleSurah;
    const page = getHifzPage(hifzPageNumber);
    return page ? pageHeaderSurah(page) ?? hifzVisibleSurah : hifzVisibleSurah;
  }, [
    hifz16Line,
    hifzOnCredits,
    hifzOnDedication,
    hifzOnKhatm,
    hifzPageNumber,
    hifzVisibleSurah,
    surahNumber,
  ]);
  const surahNameData = getSurahName(headerSurahNumber);

  const onHifzVisiblePosition = useCallback((nextSurah: number, ayah: number, page?: number) => {
    if (page === 0) {
      setHifzOnDedication(true);
      setHifzOnKhatm(false);
      setHifzOnCredits(false);
      return;
    }
    if (page === HIFZ16_PAGE_COUNT + 1) {
      setHifzOnKhatm(true);
      setHifzOnDedication(false);
      setHifzOnCredits(false);
      return;
    }
    if (page === HIFZ16_PAGE_COUNT + 2) {
      setHifzOnCredits(true);
      setHifzOnDedication(false);
      setHifzOnKhatm(false);
      return;
    }
    setHifzOnDedication(false);
    setHifzOnKhatm(false);
    setHifzOnCredits(false);
    setHifzVisibleSurah(nextSurah);
    setHifzVisibleAyah(ayah);
    if (typeof page === 'number' && page > 0) setHifzVisiblePage(page);

    // Keep the route aligned with the settled page. Never rewrite an exact /
    // search jump onto the page-header surah — that remounts the mushaf on the
    // wrong ayah when a mid-page verse sits under a previous surah heading.
    // Also ignore audio-follow while still pinned to the opened search ayah.
    if (typeof page === 'number' && page > 0) {
      const pinExactAyah = jumpMode === 'exact' || jumpMode === 'search_exact';
      const stillOnOpenedPage =
        pinExactAyah
        && nextSurah === surahNumber
        && ayah === initialAyah
        && (requestedHifzPage == null || page === requestedHifzPage);

      if (stillOnOpenedPage) {
        return;
      }

      const playing = audioManager.getPlaybackSnapshot();
      const audioFollows =
        !pinExactAyah
        && playing.isActive
        && playing.surah > 0
        && playing.ayah > 0
        && (playing.surah === nextSurah || playing.surah === followedPlaybackSurahRef.current);

      // After the user leaves the opened page, write surah+ayah of the same
      // settled page together — never header surah + previous ayah number.
      const routeSurah = audioFollows ? playing.surah : nextSurah;
      const routeAyah = audioFollows ? playing.ayah : ayah;
      if (
        routeSurah !== surahNumber ||
        String(routeAyah) !== String(initialAyah) ||
        String(page) !== String(requestedHifzPage ?? '')
      ) {
        const echoedPage = getHifzPage(page) ? page : null;
        const echoedSurah = routeSurah > 0 ? routeSurah : 1;
        const echoedAyah = routeAyah > 0 ? routeAyah : 1;
        if (
          echoedSurah !== surahNumber ||
          echoedAyah !== initialAyah ||
          echoedPage !== requestedHifzPage
        ) {
          hifzRouteEchoesRef.current.add(`${echoedSurah}:${echoedAyah}:${echoedPage ?? ''}`);
        }
        router.setParams({
          surah: String(routeSurah),
          ayah: String(routeAyah),
          hifzPage: String(page),
          ...(pinExactAyah ? { jump: undefined, jumpToken: undefined } : {}),
        });
      }
    }
  }, [initialAyah, jumpMode, requestedHifzPage, router, surahNumber]);

  useEffect(() => {
    if (!hifzRouteInitializedRef.current) {
      hifzRouteInitializedRef.current = true;
      return;
    }
    const routeKey = `${surahNumber}:${initialAyah}:${requestedHifzPage ?? ''}`;
    if (hifzRouteEchoesRef.current.delete(routeKey)) {
      return;
    }
    hifzRouteEchoesRef.current.clear();
    setHifzVisibleSurah(surahNumber);
    setHifzVisibleAyah(initialAyah);
    setTranslationVisibleAyah(initialAyah);
    setTafsirVisibleAyah(initialAyah);
    setHifzVisiblePage(requestedHifzPage ?? findHifzPageForAyah(surahNumber, initialAyah));
    setHifzMount((prev) => ({
      surah: surahNumber,
      ayah: initialAyah,
      page: requestedHifzPage,
      rev: prev.rev + 1,
    }));
    setHifzOnDedication(false);
    setHifzOnKhatm(false);
    setHifzOnCredits(false);
    setForcedHifz((current) => {
      if (!current) return null;
      const sameTarget = current.surah === surahNumber
        && current.ayah === initialAyah
        && (requestedHifzPage == null || current.page === requestedHifzPage);
      return sameTarget ? current : null;
    });
  }, [initialAyah, requestedHifzPage, surahNumber]);

  useEffect(() => {
    if (!hifz16Line) {
      setHifzOnDedication(false);
      setHifzOnKhatm(false);
      setHifzOnCredits(false);
    }
  }, [hifz16Line]);

  // Honor mode from SurahList / deep links so chip selection cannot race or get lost.
  // Wait until preference matches before clearing the param, so in-reader chip
  // switches are not overridden by a stale mode query.
  useEffect(() => {
    if (!state.isInitialized || !routeReadingMode) return;
    if (readingMode !== routeReadingMode) {
      setQuranReadingMode(routeReadingMode);
      return;
    }
    router.setParams({ mode: undefined });
  }, [state.isInitialized, routeReadingMode, readingMode, setQuranReadingMode, router]);

  useEffect(() => {
    pinSurahInCache(surahNumber);
    return () => {
      pinSurahInCache(null);
    };
  }, [surahNumber]);

  // Drop the override once the route catches up to the mode-switch target.
  useEffect(() => {
    if (!forcedScrollTarget) return;
    if (
      surahNumber === forcedScrollTarget.surah
      && initialAyah === forcedScrollTarget.ayah
    ) {
      setForcedScrollTarget(null);
    }
  }, [forcedScrollTarget, initialAyah, surahNumber]);

  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const [playerHeight, setPlayerHeight] = useState(QURAN_FULL_PLAYER_RESERVED_HEIGHT + insets.bottom);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentlyPlaying, setCurrentlyPlaying] = useState<{
    surah: number;
    ayah: number;
  } | null>(null);
  const [shouldGoBack, setShouldGoBack] = useState(false);
  const [showDownloadSheet, setShowDownloadSheet] = useState(false);
  const [surahDownloaded, setSurahDownloaded] = useState(false);
  const [downloadBadgeNonce, setDownloadBadgeNonce] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const downloadSurahNumber = (hifz16Line ? headerSurahNumber : surahNumber) || surahNumber;
  const downloadSurahMeta = getSurahName(downloadSurahNumber);
  const surahScope = useMemo(
    () => getSurahDownloadScope(downloadSurahNumber, downloadSurahMeta?.ayahCount),
    [downloadSurahMeta?.ayahCount, downloadSurahNumber],
  );
  const hifzJuz = hifz16Line && !hifzOnDedication && hifzPageNumber
    ? getHifzPage(hifzPageNumber)?.juz ?? null
    : null;
  const juzScope = useMemo(
    () => (hifzJuz ? getJuzDownloadScope(hifzJuz) : null),
    [hifzJuz],
  );
  const surahChoiceLabel = downloadSurahMeta
    ? `${t('quran.mode.surah')} ${
        language === 'english'
          ? downloadSurahMeta.english
          : language === 'turkish'
            ? downloadSurahMeta.turkish
            : language === 'arabic'
              ? downloadSurahMeta.arabic
              : language === 'pashto'
                ? downloadSurahMeta.pashto
                : downloadSurahMeta.dari
      }`
    : t('quran.mode.surah');
  const downloadScopeChoices = useMemo(() => {
    if (!hifz16Line || hifzOnDedication || !juzScope || hifzJuz == null) return undefined;
    return [
      { label: surahChoiceLabel, scope: surahScope },
      { label: `${t('quran.mode.juz')} ${n(hifzJuz)}`, scope: juzScope },
    ];
  }, [hifz16Line, hifzJuz, hifzOnDedication, juzScope, n, surahChoiceLabel, surahScope, t]);
  const downloadDisabled = hifz16Line && hifzOnDedication;

  useEffect(() => {
    let mounted = true;
    void Promise.all([getPreferredDownloadReciter(), getDownloadManifest()]).then(([preferred, entries]) => {
      if (!mounted) return;
      const entry = entries.find((item) => item.key === getDownloadManifestKey(preferred, surahScope));
      setSurahDownloaded(Boolean(entry && entry.completed === entry.total && entry.total > 0));
    });
    return () => {
      mounted = false;
    };
  }, [downloadBadgeNonce, surahScope]);

  const isFollowedSurah = useCallback((surah: number) => (
    surah === surahNumber || surah === followedPlaybackSurahRef.current
  ), [surahNumber]);

  const syncFromAudioSnapshot = useCallback(() => {
    const snapshot = audioManager.getPlaybackSnapshot();
    const hasAudioPosition =
      snapshot.isActive && snapshot.scopeType != null && snapshot.surah > 0 && snapshot.ayah > 0;

    // Any live TrackPlayer session keeps the dock — including translation→hifz
    // handoffs where the followed-surah ref / mode flags briefly disagree.
    if (hasAudioPosition) {
      if (hifz16Line || isFollowedSurah(snapshot.surah)) {
        followedPlaybackSurahRef.current = snapshot.surah;
      }
      setCurrentlyPlaying((previous) => (
        previous?.surah === snapshot.surah && previous.ayah === snapshot.ayah
          ? previous
          : { surah: snapshot.surah, ayah: snapshot.ayah }
      ));
      setShowAudioPlayer(true);
      setIsPlaying(snapshot.isPlaying);
      return;
    }

    // Mushaf: never auto-dismiss here. Mode switches attach the dock, and
    // onPlaybackEnd / the close button clear it. Snapshot clears were racing
    // the translation→hifz handoff and hiding the compact player.
    if (hifz16Line) {
      return;
    }
    setIsPlaying(false);
    setCurrentlyPlaying(null);
    setShowAudioPlayer(false);
  }, [hifz16Line, isFollowedSurah]);

  const handleTranslationPositionChange = useCallback((nextSurah: number, nextAyah: number) => {
    if (nextAyah <= 0) return;
    if (nextSurah === surahNumber || nextSurah === forcedScrollTarget?.surah) {
      setTranslationVisibleAyah(nextAyah);
    }
  }, [forcedScrollTarget?.surah, surahNumber]);

  const handleTafsirPositionChange = useCallback((nextSurah: number, nextAyah: number) => {
    if (nextAyah <= 0) return;
    if (nextSurah === surahNumber || nextSurah === forcedScrollTarget?.surah) {
      setTafsirVisibleAyah(nextAyah);
    }
  }, [forcedScrollTarget?.surah, surahNumber]);

  useEffect(() => {
    if (hifz16Line || surah || shouldGoBack) return;
    setShouldGoBack(true);
  }, [hifz16Line, surah, shouldGoBack]);

  const goBackToList = useCallback(() => {
    if (navigation.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(tabs)/quran-tab');
  }, [navigation, router]);

  useEffect(() => {
    if (!shouldGoBack) return;
    goBackToList();
  }, [goBackToList, shouldGoBack]);

  // Opened cold from a notification or link, the stack has nothing below this
  // screen and Android's back gesture would close the app instead of the reader.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (navigation.canGoBack()) return false;
        router.replace('/(tabs)/quran-tab');
        return true;
      });
      return () => subscription.remove();
    }, [navigation, router])
  );

  // Horizontal page turns own both screen edges in the fixed 15-line mushaf; an iOS
  // edge swipe must never also pop the reader or the stack beneath it.
  useEffect(() => {
    const parent = navigation.getParent();
    navigation.setOptions({ gestureEnabled: !hifz16Line });
    parent?.setOptions({ gestureEnabled: !hifz16Line });
  }, [hifz16Line, navigation]);

  useEffect(() => {
    void audioManager.initialize();
  }, []);

  // Notification resume can open hifz or tafsir before the shared player snapshot
  // is ready. Re-sync until the playing ayah and dock are attached.
  const notificationResumeLandedRef = useRef(false);
  useEffect(() => {
    if (normalizedResumeSource !== 'notification') return;
    if (notificationResumeLandedRef.current) return;
    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const landOnPlayingAyah = () => {
      if (cancelled) return;
      const snapshot = audioManager.getPlaybackSnapshot();
      if (snapshot.isActive && snapshot.surah > 0 && snapshot.ayah > 0) {
        notificationResumeLandedRef.current = true;
        syncFromAudioSnapshot();
        if (hifz16Line) {
          const page = findHifzPageForAyah(snapshot.surah, snapshot.ayah)
            ?? requestedHifzPage
            ?? findHifzPageForAyah(surahNumber, initialAyah);
          if (page) {
            setForcedHifz({ page, surah: snapshot.surah, ayah: snapshot.ayah });
            setHifzVisibleSurah(snapshot.surah);
            setHifzVisibleAyah(snapshot.ayah);
            setHifzVisiblePage(page);
          }
        } else if (isTafsirMode) {
          setTafsirVisibleAyah(snapshot.ayah);
        } else {
          setTranslationVisibleAyah(snapshot.ayah);
        }
        return;
      }
      tries += 1;
      if (tries < 16) {
        timer = setTimeout(landOnPlayingAyah, 150);
      }
    };

    void audioManager.initialize().then(landOnPlayingAyah);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [
    hifz16Line,
    initialAyah,
    isTafsirMode,
    normalizedResumeSource,
    requestedHifzPage,
    surahNumber,
    syncFromAudioSnapshot,
  ]);

  useFocusEffect(
    useCallback(() => {
      audioManager.setOnAyahChange((s, a) => {
        if (!isFollowedSurah(s)) return;
        setCurrentlyPlaying((previous) => (
          previous?.surah === s && previous.ayah === a
            ? previous
            : { surah: s, ayah: a }
        ));
        setShowAudioPlayer(true);
        setIsPlaying(true);
      });

      audioManager.setOnPlaybackEnd(() => {
        followedPlaybackSurahRef.current = null;
        setIsPlaying(false);
        setCurrentlyPlaying(null);
        setShowAudioPlayer(false);
      });

      const unsubscribe = audioManager.subscribe(() => {
        syncFromAudioSnapshot();
      });

      syncFromAudioSnapshot();

      return () => {
        unsubscribe();
        audioManager.setOnAyahChange(null);
        audioManager.setOnPlaybackEnd(null);
      };
    }, [isFollowedSurah, syncFromAudioSnapshot])
  );

  const handlePlayAyah = useCallback((surahNum: number, ayahNum: number) => {
    if (!surah) return;

    const isSameAyah =
      currentlyPlaying?.surah === surahNum && currentlyPlaying?.ayah === ayahNum;

    if (isSameAyah && audioManager.getIsPlaying()) {
      followedPlaybackSurahRef.current = null;
      setIsPlaying(false);
      setCurrentlyPlaying(null);
      setShowAudioPlayer(false);
      void audioManager.stop();
      return;
    }

    if (
      isSameAyah &&
      !audioManager.getIsPlaying() &&
      audioManager.getPlaybackSnapshot().isActive &&
      audioManager.getCurrentSurah() === surahNum &&
      audioManager.getCurrentAyah() === ayahNum
    ) {
      followedPlaybackSurahRef.current = surahNum;
      setIsPlaying(true);
      setShowAudioPlayer(true);
      void audioManager.resume();
      return;
    }

    followedPlaybackSurahRef.current = surahNum;
    setCurrentlyPlaying({ surah: surahNum, ayah: ayahNum });
    setShowAudioPlayer(true);
    setIsPlaying(true);
    void audioManager
      .playAyah(surahNum, ayahNum, surah.ayahs.length, true, true, {
        type: 'surah',
        startAyah: 1,
        endAyah: surah.ayahs.length,
      })
      .catch((error) => {
        Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
      });
  }, [surah, currentlyPlaying, t]);

  const handleHifzPlayAyah = useCallback((surahNum: number, ayahNum: number) => {
    const ayahCount = getSurahName(surahNum)?.ayahCount ?? getSurah(surahNum)?.ayahs.length;
    if (!ayahCount) return;

    const isSameAyah =
      currentlyPlaying?.surah === surahNum && currentlyPlaying?.ayah === ayahNum;

    if (isSameAyah && audioManager.getIsPlaying()) {
      followedPlaybackSurahRef.current = null;
      setIsPlaying(false);
      setCurrentlyPlaying(null);
      setShowAudioPlayer(false);
      void audioManager.stop();
      return;
    }

    if (
      isSameAyah &&
      audioManager.getPlaybackSnapshot().isActive &&
      audioManager.getCurrentSurah() === surahNum &&
      audioManager.getCurrentAyah() === ayahNum
    ) {
      followedPlaybackSurahRef.current = surahNum;
      setIsPlaying(true);
      setShowAudioPlayer(true);
      void audioManager.resume();
      return;
    }

    followedPlaybackSurahRef.current = surahNum;
    setCurrentlyPlaying({ surah: surahNum, ayah: ayahNum });
    setShowAudioPlayer(true);
    setIsPlaying(true);
    void audioManager
      .playAyah(surahNum, ayahNum, ayahCount, true, true, {
        type: 'surah',
        startAyah: 1,
        endAyah: ayahCount,
      })
      .catch((error) => {
        Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
      });
  }, [currentlyPlaying, getSurah, language, t]);

  const handlePlayContinuous = useCallback(() => {
    const playSurah = hifz16Line && currentlyPlaying ? currentlyPlaying.surah : surahNumber;
    const playAyah = currentlyPlaying?.surah === playSurah ? currentlyPlaying.ayah : initialAyah;
    const ayahCount = getSurahName(playSurah)?.ayahCount ?? getSurah(playSurah)?.ayahs.length;
    if (!ayahCount) return;

    followedPlaybackSurahRef.current = playSurah;
    setCurrentlyPlaying({ surah: playSurah, ayah: playAyah });
    setShowAudioPlayer(true);
    setIsPlaying(true);
    void audioManager
      .playAyah(playSurah, playAyah, ayahCount, true, true, {
        type: 'surah',
        startAyah: 1,
        endAyah: ayahCount,
      })
      .catch((error) => {
        Alert.alert(t('quran.audio.playAyah'), getQuranPlaybackErrorMessage(error, language));
      });
  }, [currentlyPlaying, getSurah, hifz16Line, initialAyah, language, surahNumber, t]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
    void audioManager.pause();
  }, []);

  const handleResume = useCallback(() => {
    setIsPlaying(true);
    void audioManager.resume();
  }, []);

  const handleStop = useCallback(() => {
    followedPlaybackSurahRef.current = null;
    setIsPlaying(false);
    setCurrentlyPlaying(null);
    setShowAudioPlayer(false);
    void audioManager.stop();
  }, []);

  const handleAudioClose = useCallback(() => {
    handleStop();
  }, [handleStop]);

  const scrollSurahNumber = forcedScrollTarget?.surah ?? surahNumber;
  const scrollInitialAyah = forcedScrollTarget?.ayah ?? initialAyah;
  const activeAyahNumber = currentlyPlaying?.surah === scrollSurahNumber
    ? currentlyPlaying.ayah
    : null;

  const resolveModeSwitchTarget = useCallback(() => {
    const snapshot = audioManager.getPlaybackSnapshot();
    const hasAudioPosition = snapshot.isActive
      && snapshot.scopeType != null
      && snapshot.surah > 0
      && snapshot.ayah > 0;
    // Prefer the live snapshot; if playAyah has not flipped isActive yet, keep the
    // on-screen player so switching translation → mushaf does not drop the dock.
    const snapshotFollowed = hasAudioPosition && isFollowedSurah(snapshot.surah);
    const uiFollowed = showAudioPlayer && currentlyPlaying != null;
    if (snapshotFollowed || uiFollowed) {
      if (uiFollowed && currentlyPlaying && !isFollowedSurah(currentlyPlaying.surah)) {
        followedPlaybackSurahRef.current = currentlyPlaying.surah;
      }
      const surah = snapshotFollowed ? snapshot.surah : currentlyPlaying!.surah;
      const ayah = snapshotFollowed ? snapshot.ayah : currentlyPlaying!.ayah;
      return {
        surah,
        ayah,
        audioFollowed: true,
        isPlaying: snapshotFollowed ? snapshot.isPlaying : isPlaying,
      };
    }
    if (hifz16Line) {
      return {
        surah: hifzVisibleSurah,
        ayah: Math.max(1, hifzVisibleAyah),
        audioFollowed: false,
        isPlaying: false,
      };
    }
    if (isTafsirMode) {
      return {
        surah: surahNumber,
        ayah: Math.max(1, tafsirVisibleAyah),
        audioFollowed: false,
        isPlaying: false,
      };
    }
    return {
      surah: surahNumber,
      ayah: Math.max(1, translationVisibleAyah),
      audioFollowed: false,
      isPlaying: false,
    };
  }, [
    currentlyPlaying,
    hifz16Line,
    hifzVisibleAyah,
    hifzVisibleSurah,
    isFollowedSurah,
    isPlaying,
    isTafsirMode,
    showAudioPlayer,
    surahNumber,
    tafsirVisibleAyah,
    translationVisibleAyah,
  ]);

  const applyScrollModeRoute = useCallback((target: { surah: number; ayah: number }) => {
    router.setParams({
      surah: String(target.surah),
      ayah: String(target.ayah),
      jump: 'exact',
      jumpToken: `mode-${target.surah}-${target.ayah}-${Date.now()}`,
      hifzPage: undefined,
    });
  }, [router]);

  const switchToTranslation = useCallback(() => {
    if (isTranslationMode) return;
    const target = resolveModeSwitchTarget();
    // Lock the tall dock height before the list mounts so the first frame does
    // not inherit the compact mushaf inset and then jump when AudioPlayer measures.
    if (target.audioFollowed) {
      setPlayerHeight(QURAN_FULL_PLAYER_RESERVED_HEIGHT + insets.bottom);
    }
    setCurrentlyPlaying(target.audioFollowed ? { surah: target.surah, ayah: target.ayah } : null);
    setIsPlaying(target.audioFollowed && target.isPlaying);
    setShowAudioPlayer(target.audioFollowed);
    setForcedHifz(null);
    setForcedScrollTarget({ surah: target.surah, ayah: target.ayah });
    setTranslationVisibleAyah(target.ayah);
    setQuranReadingMode('translation');
    applyScrollModeRoute(target);
  }, [applyScrollModeRoute, insets.bottom, isTranslationMode, resolveModeSwitchTarget, setQuranReadingMode]);

  const switchToTafsir = useCallback(() => {
    if (isTafsirMode) return;
    const target = resolveModeSwitchTarget();
    if (target.audioFollowed) {
      setPlayerHeight(QURAN_FULL_PLAYER_RESERVED_HEIGHT + insets.bottom);
    }
    setCurrentlyPlaying(target.audioFollowed ? { surah: target.surah, ayah: target.ayah } : null);
    setIsPlaying(target.audioFollowed && target.isPlaying);
    setShowAudioPlayer(target.audioFollowed);
    setForcedHifz(null);
    setForcedScrollTarget({ surah: target.surah, ayah: target.ayah });
    setTafsirVisibleAyah(target.ayah);
    setQuranReadingMode('tafsir');
    applyScrollModeRoute(target);
  }, [applyScrollModeRoute, insets.bottom, isTafsirMode, resolveModeSwitchTarget, setQuranReadingMode]);

  /** One-tap bridge from a translation row into tafsir for that exact ayah. */
  const openTafsirForAyah = useCallback((targetSurah: number, targetAyah: number) => {
    const ayah = Math.max(1, targetAyah);
    const snapshot = audioManager.getPlaybackSnapshot();
    // Keep the player/highlight alive for any active ayah in this surah so
    // playback follow continues after the bridge; initial scroll still lands
    // on the tapped ayah via forcedScrollTarget.
    const audioOnSurah = snapshot.isActive
      && snapshot.scopeType != null
      && snapshot.surah === targetSurah
      && snapshot.ayah > 0;
    setCurrentlyPlaying(
      audioOnSurah ? { surah: snapshot.surah, ayah: snapshot.ayah } : null,
    );
    setIsPlaying(audioOnSurah && snapshot.isPlaying);
    setShowAudioPlayer(audioOnSurah);
    setForcedHifz(null);
    setForcedScrollTarget({ surah: targetSurah, ayah });
    setTafsirVisibleAyah(ayah);
    setQuranReadingMode('tafsir');
    applyScrollModeRoute({ surah: targetSurah, ayah });
  }, [applyScrollModeRoute, setQuranReadingMode]);

  const switchToHifz16 = useCallback(() => {
    if (hifz16Line) return;
    const target = resolveModeSwitchTarget();
    const snapshot = audioManager.getPlaybackSnapshot();
    const snapshotPlaying = snapshot.isActive
      && snapshot.scopeType != null
      && snapshot.surah > 0
      && snapshot.ayah > 0;
    const keepPlayer = target.audioFollowed
      || (showAudioPlayer && currentlyPlaying != null)
      || snapshotPlaying;
    const playing = keepPlayer
      ? {
          surah: snapshotPlaying ? snapshot.surah : target.surah,
          ayah: snapshotPlaying ? snapshot.ayah : target.ayah,
        }
      : null;
    if (playing) {
      followedPlaybackSurahRef.current = playing.surah;
      // Compact dock height from the first hifz frame — do not keep the tall
      // translation player measure or the mushaf bottom inset will be wrong.
      setPlayerHeight(QURAN_COMPACT_PLAYER_HEIGHT + insets.bottom);
    }
    setCurrentlyPlaying(playing);
    setIsPlaying(Boolean(
      keepPlayer && (snapshotPlaying ? snapshot.isPlaying : (target.isPlaying || isPlaying)),
    ));
    setShowAudioPlayer(Boolean(keepPlayer));
    const targetPage = findHifzPageForAyah(
      playing?.surah ?? target.surah,
      playing?.ayah ?? target.ayah,
    ) ?? getHifzSurahStartPage(playing?.surah ?? target.surah);
    // Set the page before flipping the view so Hifz16 never mounts on a stale
    // URL hifzPage (index 0 used to be mushaf page 548).
    setForcedScrollTarget(null);
    setForcedHifz({
      page: targetPage,
      surah: playing?.surah ?? target.surah,
      ayah: playing?.ayah ?? target.ayah,
    });
    setQuranReadingMode('hifz15');
    router.setParams({
      surah: String(playing?.surah ?? target.surah),
      ayah: String(playing?.ayah ?? target.ayah),
      hifzPage: String(targetPage),
    });
  }, [
    currentlyPlaying,
    hifz16Line,
    insets.bottom,
    isPlaying,
    resolveModeSwitchTarget,
    router,
    setQuranReadingMode,
    showAudioPlayer,
  ]);

  // After landing on mushaf, re-attach the compact dock from TrackPlayer if
  // a translation→hifz switch dropped local UI state while audio kept going.
  useEffect(() => {
    if (!hifz16Line) return;
    const snapshot = audioManager.getPlaybackSnapshot();
    if (!snapshot.isActive || snapshot.scopeType == null || snapshot.surah <= 0 || snapshot.ayah <= 0) {
      return;
    }
    followedPlaybackSurahRef.current = snapshot.surah;
    setCurrentlyPlaying({ surah: snapshot.surah, ayah: snapshot.ayah });
    setShowAudioPlayer(true);
    setIsPlaying(snapshot.isPlaying);
  }, [hifz16Line]);

  const surahName = hifz16Line && hifzOnDedication
    ? t('quran.hifz.dedicationTitle')
    : hifz16Line && hifzOnKhatm
      ? t('quran.hifz.khatmTitle')
      : hifz16Line && hifzOnCredits
        ? t('quran.hifz.creditsTitle')
        : surahNameData
          ? `سورة ${surahNameData.arabic}`
          : `سوره ${toArabicNumerals(headerSurahNumber)}`;

  const contentPaddingTop = insets.top + SURAH_TOP_BAR_HEIGHT + Spacing.sm;
  // Mushaf keeps one fixed bottom band for page chrome or the compact player —
  // never both stacked — so the 15-line board does not shrink when audio starts.
  // Any active ayah keeps the dock visible; mode switches must not drop it just
  // because showAudioPlayer flickered false while currentlyPlaying stayed set.
  const audioDockVisible = currentlyPlaying != null;
  const contentPaddingBottom = hifz16Line
    ? insets.bottom + QURAN_COMPACT_PLAYER_HEIGHT
    : audioDockVisible
      ? playerHeight
      : Spacing.xxl + insets.bottom;

  // Reader mode is a persisted Quran preference. Keep the screen inert until
  // AsyncStorage has resolved it so a launch-time tap cannot be applied to
  // the temporary default and then overwritten by hydration.
  if (!state.isInitialized || shouldGoBack || (!hifz16Line && !surah)) {
    return (
      <View testID="quran-reader-loading" style={[styles.container, { backgroundColor: readerTokens.page }]}>
        <AppCenteredText style={[styles.loadingText, { color: theme.textSecondary }]}>
          در حال بارگذاری...
        </AppCenteredText>
      </View>
    );
  }

  return (
    <View
      testID="quran-reader-ready"
      style={[styles.container, { backgroundColor: readerTokens.page }]}
    >
      <StatusBar style={readerTokens.isDark ? 'light' : 'dark'} />

      <View
        style={[
          styles.topBar,
          isAndroid ? styles.topBarAndroid : styles.topBarIos,
          {
            paddingTop: insets.top,
            height: insets.top + SURAH_TOP_BAR_HEIGHT,
            backgroundColor: readerTokens.page,
            borderBottomColor: readerTokens.border,
          },
        ]}
      >
        {/* direction:rtl → right-to-left: exit, surah name, then the rest */}
        <Pressable
          testID="quran-reader-back-to-list"
          accessibilityRole="button"
          onPress={goBackToList}
          hitSlop={isAndroid ? 12 : 8}
          style={[styles.topBarIconButton, isAndroid && styles.topBarIconButtonAndroid, { backgroundColor: readerTokens.surface }]}
        >
          <View style={styles.iconLtr}>
            <MaterialIcons name={backIcon} size={22} color={readerTokens.text} />
          </View>
        </Pressable>

        <LocalizedText
          testID="quran-reader-surah-title"
          style={[styles.topBarTitle, { fontFamily: quranFontFamily, color: readerTokens.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
        >
          {surahName}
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
              { id: 'hifz15' as const, testID: 'quran-reader-hifz16', label: t('quran.reading.hifz16.chip'), selected: hifz16Line, onPress: switchToHifz16 },
              { id: 'translation' as const, testID: 'quran-reader-translation', label: t('quran.reading.translation'), selected: isTranslationMode, onPress: switchToTranslation },
              { id: 'tafsir' as const, testID: 'quran-reader-tafsir', label: t('quran.reading.tafsir.chip'), selected: isTafsirMode, onPress: switchToTafsir },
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
                  segment.selected && [styles.modeSegmentActive, { backgroundColor: readerTokens.page, borderColor: readerTokens.accent }],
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
            testID="quran-reader-download"
            accessibilityLabel={surahDownloaded ? t('quran.downloaded') : t('quran.download.action')}
            accessibilityState={{ disabled: downloadDisabled }}
            disabled={downloadDisabled}
            onPress={() => setShowDownloadSheet(true)}
            hitSlop={isAndroid ? 12 : 8}
            style={[
              styles.topBarIconButton,
              isAndroid && styles.topBarIconButtonAndroid,
              { backgroundColor: readerTokens.surface, opacity: downloadDisabled ? 0.4 : 1 },
            ]}
          >
            <MaterialIcons name={surahDownloaded ? 'check-circle' : 'download'} size={20} color={readerTokens.accent} />
          </Pressable>
          <Pressable
            testID="quran-reader-settings"
            onPress={() => setSettingsOpen(true)}
            hitSlop={isAndroid ? 12 : 8}
            style={[styles.topBarIconButton, isAndroid && styles.topBarIconButtonAndroid, { backgroundColor: readerTokens.surface }]}
          >
            <MaterialIcons name="tune" size={20} color={readerTokens.accent} />
          </Pressable>
        </View>
      </View>

      {hifz16Line ? (
        <View style={{ flex: 1 }}>
          <Hifz15View
            // Frozen mount key + initial props: route-param echoes from settled
            // page turns (or audio follow) must not remount Hifz15View or trigger
            // its internal reset effect; external jumps bump hifzMount.rev.
            key={forcedHifz
              ? `hifz16-page-${forcedHifz.page}`
              : `hifz16-mount-${hifzMount.rev}-${hifzMount.page ?? 'auto'}`}
            surahNumber={forcedHifz?.surah ?? hifzMount.surah}
            initialAyah={forcedHifz?.ayah ?? hifzMount.ayah}
            initialPage={forcedHifz?.page ?? hifzMount.page}
            contentPaddingTop={contentPaddingTop}
            contentPaddingBottom={contentPaddingBottom}
            chromeSuppressed={audioDockVisible}
            activePlayingSurah={isPlaying ? (currentlyPlaying?.surah ?? null) : null}
            activePlayingAyah={isPlaying ? (currentlyPlaying?.ayah ?? null) : null}
            onPlayAyah={handleHifzPlayAyah}
            onVisiblePositionChange={onHifzVisiblePosition}
            onSettingsPress={() => setSettingsOpen(true)}
          />
        </View>
      ) : isTafsirMode ? (
        <TafsirView
          key={`tafsir-${scrollSurahNumber}-${scrollInitialAyah}-${normalizedJumpToken ?? 'default'}`}
          surahNumber={scrollSurahNumber}
          initialAyah={scrollInitialAyah}
          jumpToken={normalizedJumpToken}
          onPlayAyah={handlePlayAyah}
          onAyahChange={handleTafsirPositionChange}
          onSwitchToTranslation={switchToTranslation}
          onSwitchToHifz15={switchToHifz16}
          activePlayingAyah={activeAyahNumber}
          isPlaying={isPlaying}
          contentPaddingTop={contentPaddingTop}
          contentPaddingBottom={contentPaddingBottom}
          readerTokens={readerTokens}
        />
      ) : (
        <MushafView
          key={`mushaf-${scrollSurahNumber}-${scrollInitialAyah}-${normalizedJumpToken ?? 'default'}`}
          surahNumber={scrollSurahNumber}
          initialAyah={scrollInitialAyah}
          jumpMode={jumpMode}
          jumpToken={normalizedJumpToken}
          resumeSource={normalizedResumeSource === 'notification' ? 'notification' : undefined}
          onPlayAyah={handlePlayAyah}
          onOpenTafsir={openTafsirForAyah}
          onAyahChange={handleTranslationPositionChange}
          onSettingsPress={() => setSettingsOpen(true)}
          activePlayingAyah={activeAyahNumber}
          contentPaddingTop={contentPaddingTop}
          contentPaddingBottom={contentPaddingBottom}
          readerTokens={readerTokens}
        />
      )}

      {currentlyPlaying ? (
        <AudioPlayer
          surahNumber={currentlyPlaying.surah}
          ayahNumber={currentlyPlaying.ayah}
          totalAyahs={getSurahName(currentlyPlaying.surah)?.ayahCount ?? surah?.ayahs.length ?? 1}
          scopeType="surah"
          scopeStartAyah={1}
          scopeEndAyah={getSurahName(currentlyPlaying.surah)?.ayahCount ?? surah?.ayahs.length ?? 1}
          isVisible
          compact={hifz16Line}
          readerTokens={readerTokens}
          isPlaying={isPlaying}
          onHeightChange={setPlayerHeight}
          onPlayContinuous={handlePlayContinuous}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onClose={handleAudioClose}
        />
      ) : null}

      <QuranDownloadCard
        visible={showDownloadSheet && !downloadDisabled}
        scope={surahScope}
        scopeChoices={downloadScopeChoices}
        theme={theme}
        title={hifz16Line ? t('quran.download.sheetTitle') : t('quran.downloadAll')}
        primaryLabel={t('quran.download.action')}
        onClose={() => {
          setShowDownloadSheet(false);
          setDownloadBadgeNonce((value) => value + 1);
        }}
        onCompleted={() => setDownloadBadgeNonce((value) => value + 1)}
      />
      <QuranReaderSettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fixedMushaf={hifz16Line}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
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
  topBarIconButton: {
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
  modeSwitch: {
    // Language direction (via directionStyle) matches home QuranGateway:
    // RTL reading-start = قرآنکریم | ترجمه | تفسیر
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
  loadingText: {
    fontSize: 16,
    textAlign: 'center',
    marginTop: 100,
    fontFamily: 'Vazirmatn',
  },
});
