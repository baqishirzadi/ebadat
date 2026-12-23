import { useNaatCatalog, useNaatPlayer } from '@/context/NaatContext';
import { useApp } from '@/context/AppContext';
import { getJuzNumberForAyah } from '@/data/juzRanges';
import { findHifzPageForAyah } from '@/utils/hifz16';
import audioManager, {
  getPersistedQuranResumeContext,
  type PersistedQuranResumeContext,
} from '@/utils/quranAudio';
import { ensureSharedTrackPlayerReady } from '@/utils/sharedTrackPlayer';
import { useRootNavigationState, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import TrackPlayer, { State } from 'react-native-track-player';

type ActiveMediaTrack = {
  id?: string | number;
  mediaType?: string;
  surah?: unknown;
  ayah?: unknown;
  scopeType?: unknown;
  juzNumber?: unknown;
  title?: unknown;
};

function toPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

function isQuranTrack(track: ActiveMediaTrack | null): boolean {
  if (!track || track.mediaType === 'naat') return false;
  return Boolean(toPositiveNumber(track.surah) && toPositiveNumber(track.ayah))
    && (track.mediaType === 'quran' || track.mediaType == null || track.mediaType === '');
}

function isNaatTrack(track: ActiveMediaTrack | null): boolean {
  if (!track || isQuranTrack(track)) return false;
  if (track.mediaType === 'naat') return true;
  if (track.mediaType === 'quran') return false;
  return Boolean(track.id);
}

async function getActiveTrack(): Promise<ActiveMediaTrack | null> {
  try {
    const activeTrack = await TrackPlayer.getActiveTrack();
    if (typeof activeTrack === 'number') {
      const queue = await TrackPlayer.getQueue();
      return (queue[activeTrack] as ActiveMediaTrack | undefined) ?? null;
    }
    if (activeTrack) {
      return activeTrack as ActiveMediaTrack;
    }
    const activeIndex = await TrackPlayer.getActiveTrackIndex();
    if (typeof activeIndex === 'number' && activeIndex >= 0) {
      const queue = await TrackPlayer.getQueue();
      return (queue[activeIndex] as ActiveMediaTrack | undefined) ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

function getQuranReaderSingularId(
  _name: string,
  params: Record<string, undefined | string | number | (string | number)[]>,
): string | undefined {
  if (params.juz !== undefined) {
    return 'quran-juz-reader';
  }
  if (params.surah !== undefined) {
    return 'quran-surah-reader';
  }
  return undefined;
}

function navigateSafely(action: () => void): boolean {
  try {
    action();
    return true;
  } catch {
    return false;
  }
}

function routeToQuranReadingContext(
  router: ReturnType<typeof useRouter>,
  context: {
    surah: number;
    ayah: number;
    scopeType: 'surah' | 'juz';
    juzNumber?: number | null;
  },
): boolean {
  const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const hifzPage = findHifzPageForAyah(context.surah, context.ayah);

  if (context.scopeType === 'juz' && context.juzNumber) {
    const href = {
      pathname: '/quran/juz/[juz]',
      params: {
        juz: String(context.juzNumber),
        surah: String(context.surah),
        ayah: String(context.ayah),
        jump: 'continue',
        jumpToken,
        resumeSource: 'notification',
      },
    } as const;
    return navigateSafely(() => {
      router.dismissTo(href as never, {
        dangerouslySingular: getQuranReaderSingularId,
      });
    }) || navigateSafely(() => {
      router.replace(href as never);
    });
  }

  const href = {
    pathname: '/quran/[surah]',
    params: {
      surah: String(context.surah),
      ayah: String(context.ayah),
      jump: 'continue',
      jumpToken,
      resumeSource: 'notification',
      ...(hifzPage ? { hifzPage: String(hifzPage) } : {}),
    },
  } as const;

  return navigateSafely(() => {
    router.dismissTo(href as never, {
      dangerouslySingular: getQuranReaderSingularId,
    });
  }) || navigateSafely(() => {
    router.replace(href as never);
  });
}

function openNaatNowPlaying(router: ReturnType<typeof useRouter>): boolean {
  const landedOnNaat = navigateSafely(() => {
    router.dismissTo('/naat');
  }) || navigateSafely(() => {
    router.replace('/naat' as never);
  });

  if (!landedOnNaat) return false;

  return navigateSafely(() => {
    router.push('/naat/now-playing' as never);
  }) || navigateSafely(() => {
    router.replace('/naat/now-playing' as never);
  });
}

async function waitForActiveTrack(): Promise<ActiveMediaTrack | null> {
  let activeTrack = await getActiveTrack();
  if (activeTrack) return activeTrack;

  await ensureSharedTrackPlayerReady('notification-click').catch(() => {});
  for (let attempt = 0; attempt < 10; attempt += 1) {
    activeTrack = await getActiveTrack();
    if (activeTrack) return activeTrack;
    if (attempt < 9) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  return null;
}

export default function NotificationClickRoute() {
  const router = useRouter();
  const navigationState = useRootNavigationState();
  const navigationReady = Boolean(navigationState?.key);
  const { theme } = useApp();
  const { hydrateFromCache } = useNaatCatalog();
  const { ensurePlayerReady } = useNaatPlayer();
  const redirectedRef = useRef(false);
  const [showSpinner, setShowSpinner] = useState(false);

  useEffect(() => {
    if (!navigationReady || redirectedRef.current) return;

    let isMounted = true;
    const spinnerTimer = setTimeout(() => {
      if (isMounted && !redirectedRef.current) {
        setShowSpinner(true);
      }
    }, 250);

    const markNavigated = () => {
      redirectedRef.current = true;
    };

    const redirectFromActiveMedia = async (): Promise<boolean> => {
      const activeTrack = await waitForActiveTrack();
      if (!isMounted || redirectedRef.current) return redirectedRef.current;

      if (isNaatTrack(activeTrack)) {
        await hydrateFromCache().catch(() => {});
        await ensurePlayerReady('notification-click').catch(() => {});
        if (!isMounted || redirectedRef.current) return redirectedRef.current;
        if (openNaatNowPlaying(router)) {
          markNavigated();
          return true;
        }
        return false;
      }

      const playbackState = await TrackPlayer.getPlaybackState().catch(() => null);
      const playbackBusy = Boolean(
        playbackState
          && (
            playbackState.state === State.Playing
            || playbackState.state === State.Paused
            || playbackState.state === State.Buffering
            || playbackState.state === State.Loading
            || playbackState.state === State.Ready
          ),
      );

      // A live Naat session must never fall through to a stale Quran resume hint.
      if (!activeTrack && playbackBusy) {
        return false;
      }

      const persistedQuranContext: PersistedQuranResumeContext | null =
        !activeTrack || isQuranTrack(activeTrack)
          ? await getPersistedQuranResumeContext()
          : null;

      if (!isMounted || redirectedRef.current) return redirectedRef.current;

      if (activeTrack && isQuranTrack(activeTrack)) {
        const surah = toPositiveNumber(activeTrack.surah);
        const ayah = toPositiveNumber(activeTrack.ayah);
        const juzNumber =
          toPositiveNumber(activeTrack.juzNumber)
          ?? (surah && ayah ? getJuzNumberForAyah(surah, ayah) : null);
        if (surah && ayah) {
          await audioManager.initialize().catch(() => {});
          if (!isMounted || redirectedRef.current) return redirectedRef.current;
          if (routeToQuranReadingContext(router, {
            surah,
            ayah,
            scopeType: activeTrack.scopeType === 'juz' && juzNumber ? 'juz' : 'surah',
            juzNumber,
          })) {
            markNavigated();
            return true;
          }
          return false;
        }
      }

      if (persistedQuranContext) {
        await audioManager.initialize().catch(() => {});
        if (!isMounted || redirectedRef.current) return redirectedRef.current;
        if (routeToQuranReadingContext(router, persistedQuranContext)) {
          markNavigated();
          return true;
        }
        return false;
      }

      return false;
    };

    const run = async () => {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (!isMounted || redirectedRef.current) return;
        try {
          const navigated = await redirectFromActiveMedia();
          if (navigated || redirectedRef.current) return;
        } catch {
          // Navigation can still race the root container on Android resume.
        }
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
      if (!isMounted || redirectedRef.current) return;
      redirectedRef.current = true;
      navigateSafely(() => {
        router.replace('/(tabs)');
      });
    };

    void run();

    return () => {
      isMounted = false;
      clearTimeout(spinnerTimer);
    };
  }, [ensurePlayerReady, hydrateFromCache, navigationReady, router]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {showSpinner ? <ActivityIndicator size="small" color={theme.tint} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
