import { useApp } from '@/context/AppContext';
import { useNaatPlayer } from '@/context/NaatContext';
import { getPersistedQuranResumeContext, type PersistedQuranResumeContext } from '@/utils/quranAudio';
import { ensureSharedTrackPlayerReady } from '@/utils/sharedTrackPlayer';
import { useRouter } from 'expo-router';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import TrackPlayer from 'react-native-track-player';

type ActiveMediaTrack = {
  id?: string | number;
  mediaType?: string;
  surah?: unknown;
  ayah?: unknown;
  scopeType?: unknown;
  juzNumber?: unknown;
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

function isQuranTrack(track: ActiveMediaTrack | null): track is ActiveMediaTrack & {
  mediaType: 'quran';
  surah: number;
  ayah: number;
} {
  return Boolean(
    track &&
      track.mediaType === 'quran' &&
      toPositiveNumber(track.surah) &&
      toPositiveNumber(track.ayah)
  );
}

function isNaatTrack(track: ActiveMediaTrack | null): track is ActiveMediaTrack & {
  mediaType: 'naat';
} {
  return Boolean(track && track.mediaType === 'naat');
}

async function getActiveTrack(): Promise<ActiveMediaTrack | null> {
  try {
    const activeTrack = await TrackPlayer.getActiveTrack();
    if (typeof activeTrack === 'number') {
      const queue = await TrackPlayer.getQueue();
      return (queue[activeTrack] as ActiveMediaTrack | undefined) ?? null;
    }
    return (activeTrack as ActiveMediaTrack | null) ?? null;
  } catch {
    return null;
  }
}

function getQuranReaderSingularId(
  _name: string,
  params: Record<string, undefined | string | number | (string | number)[]>
): string | undefined {
  if (params.juz !== undefined) {
    return 'quran-juz-reader';
  }
  if (params.surah !== undefined) {
    return 'quran-surah-reader';
  }
  return undefined;
}

function routeToQuranReadingContext(
  router: ReturnType<typeof useRouter>,
  context: {
    surah: number;
    ayah: number;
    scopeType: 'surah' | 'juz';
    juzNumber?: number | null;
  }
): boolean {
  const jumpToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  if (context.scopeType === 'juz' && context.juzNumber) {
    router.dismissTo({
      pathname: '/quran/juz/[juz]',
      params: {
        juz: String(context.juzNumber),
        surah: String(context.surah),
        ayah: String(context.ayah),
        jump: 'continue',
        jumpToken,
        resumeSource: 'notification',
      },
    } as any, {
      dangerouslySingular: getQuranReaderSingularId,
    });
    return true;
  }

  router.dismissTo({
    pathname: '/quran/[surah]',
    params: {
      surah: String(context.surah),
      ayah: String(context.ayah),
      jump: 'continue',
      jumpToken,
      resumeSource: 'notification',
    },
  } as any, {
    dangerouslySingular: getQuranReaderSingularId,
  });
  return true;
}

function openNaatNowPlaying(router: ReturnType<typeof useRouter>) {
  router.dismissTo('/naat');
  router.push('/naat/now-playing' as never);
}

export default function NotificationClickRoute() {
  const router = useRouter();
  const { theme } = useApp();
  const { player } = useNaatPlayer();
  const redirectedRef = useRef(false);
  const [showSpinner, setShowSpinner] = useState(false);

  useLayoutEffect(() => {
    if (redirectedRef.current) return;
    if (player.current) {
      redirectedRef.current = true;
      openNaatNowPlaying(router);
    }
  }, [player.current, router]);

  useEffect(() => {
    if (redirectedRef.current) return;

    let isMounted = true;
    const spinnerTimer = setTimeout(() => {
      if (isMounted && !redirectedRef.current) {
        setShowSpinner(true);
      }
    }, 300);

    const redirectFromActiveMedia = async () => {
      // Prefer an immediate track read before waiting on player setup.
      let activeTrack = await getActiveTrack();
      if (!activeTrack) {
        await ensureSharedTrackPlayerReady('notification-click').catch(() => {});
        for (let attempt = 0; attempt < 8; attempt += 1) {
          activeTrack = await getActiveTrack();
          if (activeTrack) {
            break;
          }
          if (attempt < 7) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
        }
      }

      const persistedQuranContext: PersistedQuranResumeContext | null =
        !activeTrack || activeTrack.mediaType === 'quran'
          ? await getPersistedQuranResumeContext()
          : null;

      if (!isMounted || redirectedRef.current) return;

      if (isQuranTrack(activeTrack)) {
        const surah = toPositiveNumber(activeTrack.surah);
        const ayah = toPositiveNumber(activeTrack.ayah);
        const juzNumber = toPositiveNumber(activeTrack.juzNumber);
        if (surah && ayah) {
          redirectedRef.current = true;
          routeToQuranReadingContext(router, {
            surah,
            ayah,
            scopeType: activeTrack.scopeType === 'juz' && juzNumber ? 'juz' : 'surah',
            juzNumber,
          });
          return;
        }
      }

      if (persistedQuranContext) {
        redirectedRef.current = true;
        routeToQuranReadingContext(router, persistedQuranContext);
        return;
      }

      if (isNaatTrack(activeTrack)) {
        redirectedRef.current = true;
        openNaatNowPlaying(router);
        return;
      }

      redirectedRef.current = true;
      router.replace('/(tabs)');
    };

    redirectFromActiveMedia().catch(() => {
      if (!isMounted || redirectedRef.current) return;
      redirectedRef.current = true;
      router.replace('/(tabs)');
    });

    return () => {
      isMounted = false;
      clearTimeout(spinnerTimer);
    };
  }, [router]);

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
