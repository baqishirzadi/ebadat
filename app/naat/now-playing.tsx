/**
 * Full-screen Naat now-playing player.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NaatArtwork } from '@/components/naat/NaatArtwork';
import { NaatProgressBar } from '@/components/naat/NaatProgressBar';
import { NaatQueueSheet } from '@/components/naat/NaatQueueSheet';
import { NaatSpeedButton } from '@/components/naat/NaatSpeedButton';
import { NaatTransportControls } from '@/components/naat/NaatTransportControls';
import { RtlText } from '@/components/ui/RtlText';
import { BorderRadius, NAAT_GRADIENT, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useNaatCatalog, useNaatPlayer } from '@/context/NaatContext';
import { Naat } from '@/types/naat';
import { tUi } from '@/utils/i18n/ui';

function filterQueueItems(ids: string[], naats: Naat[]) {
  const byId = new Map(naats.map((item) => [item.id, item]));
  return ids.map((id) => byId.get(id)).filter((item): item is Naat => Boolean(item));
}

export default function NaatNowPlayingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, state } = useApp();
  const themeMode = state.preferences.theme;
  const language = state.preferences.appLanguage;
  const isPashto = language === 'pashto';
  const gradient = NAAT_GRADIENT[themeMode] ?? NAAT_GRADIENT.light;
  const { naats, download, hydrateFromCache } = useNaatCatalog();
  const {
    player,
    session,
    playbackRate,
    setPlaybackRate,
    ensurePlayerReady,
    playFromQueue,
    togglePlayPause,
    skipNext,
    skipPrevious,
    seek,
  } = useNaatPlayer();
  const [queueVisible, setQueueVisible] = useState(false);
  const [sessionRestoreDone, setSessionRestoreDone] = useState(Boolean(player.current));
  const hadTrackRef = useRef(Boolean(player.current));

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await hydrateFromCache().catch(() => {});
      await ensurePlayerReady('now-playing-resume').catch(() => {});
      if (!cancelled) {
        setSessionRestoreDone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ensurePlayerReady, hydrateFromCache]);

  const close = useCallback(() => {
    if (router.canGoBack?.()) {
      router.back();
      return;
    }
    router.replace('/naat' as never);
  }, [router]);

  useEffect(() => {
    if (player.current) {
      hadTrackRef.current = true;
      return;
    }
    if (!sessionRestoreDone) return;
    // Keep the screen up until the native session has been restored.
    const timer = setTimeout(() => {
      if (!player.current) {
        close();
      }
    }, hadTrackRef.current ? 0 : 1800);
    return () => clearTimeout(timer);
  }, [player.current, close, sessionRestoreDone]);

  const queueItems = useMemo(
    () => filterQueueItems(session.queueIds, naats),
    [naats, session.queueIds],
  );

  const current = player.current;
  if (!current) {
    return (
      <View style={[styles.container, styles.loading, { backgroundColor: theme.background }]}>
        <LinearGradient
          colors={[...gradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <ActivityIndicator size="small" color={theme.bookmark} />
      </View>
    );
  }

  const title = isPashto ? current.title_ps : current.title_fa;
  const durationMillis = player.durationMillis || (current.duration_seconds ? current.duration_seconds * 1000 : 0);
  const isDownloading = current.downloadProgress !== undefined && !current.isDownloaded;
  const downloadLabel = current.isDownloaded
    ? tUi('آفلاین', language)
    : isDownloading
      ? `${tUi('در حال دانلود', language)} ${Math.round((current.downloadProgress ?? 0) * 100)}٪`
      : tUi('دانلود', language);

  return (
    <View testID="naat-now-playing" style={styles.container}>
      <LinearGradient
        colors={[...gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.sm,
            paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.md,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            testID="naat-now-playing-close"
            accessibilityLabel={tUi('بستن پلیر نعت', language)}
            onPress={close}
            style={[styles.topButton, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
          >
            <MaterialIcons
              name={Platform.OS === 'ios' ? 'keyboard-arrow-down' : 'keyboard-arrow-down'}
              size={28}
              color="#ffffff"
            />
          </Pressable>
          <RtlText align="center" style={styles.topTitle} numberOfLines={1}>
            {tUi('نعت', language)}
          </RtlText>
          <Pressable
            testID="naat-now-playing-queue"
            accessibilityLabel={tUi('صف پخش نعت', language)}
            onPress={() => setQueueVisible(true)}
            style={[styles.topButton, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
          >
            <MaterialIcons name="queue-music" size={22} color={theme.bookmark} />
          </Pressable>
        </View>

        <View style={styles.artworkWrap}>
          <NaatArtwork
            title={title}
            reciter={current.reciter_name}
            playing={player.isPlaying}
            accentColor={theme.bookmark}
            surfaceColor="rgba(255,255,255,0.08)"
            textColor="#ffffff"
          />
        </View>

        <View style={styles.meta}>
          <RtlText align="center" style={styles.title} numberOfLines={2}>
            {title}
          </RtlText>
          <RtlText align="center" style={styles.reciter} numberOfLines={1}>
            {current.reciter_name}
          </RtlText>
        </View>

        <View style={styles.progressWrap}>
          <NaatProgressBar
            positionMillis={player.positionMillis}
            durationMillis={durationMillis}
            onSeek={(millis) => seek(millis)}
            fillColor={theme.bookmark}
            trackColor="rgba(255,255,255,0.28)"
            textColor="rgba(255,255,255,0.8)"
            large
            showTimeLabels
          />
        </View>

        <NaatTransportControls
          isPlaying={player.isPlaying}
          canSkipPrevious={session.canSkipPrevious}
          canSkipNext={session.canSkipNext}
          onPrevious={() => {
            skipPrevious().catch(() => {});
          }}
          onToggle={() => {
            togglePlayPause().catch(() => {});
          }}
          onNext={() => {
            skipNext().catch(() => {});
          }}
          accentColor={theme.bookmark}
          primaryTextColor="#ffffff"
        />

        <View style={styles.bottomRow}>
          <NaatSpeedButton
            rate={playbackRate}
            onChange={(rate) => {
              void setPlaybackRate(rate);
            }}
            language={language}
            style={styles.bottomChip}
          />
          <Pressable
            testID="naat-now-playing-queue-chip"
            accessibilityLabel={tUi('صف پخش نعت', language)}
            onPress={() => setQueueVisible(true)}
            style={[styles.bottomChip, { backgroundColor: 'rgba(255,255,255,0.14)' }]}
          >
            <MaterialIcons name="queue-music" size={20} color={theme.bookmark} />
            <RtlText align="center" wrap={false} style={styles.bottomChipText}>
              {tUi('صف پخش', language)}
            </RtlText>
          </Pressable>
          <Pressable
            testID="naat-now-playing-download"
            accessibilityLabel={downloadLabel}
            disabled={current.isDownloaded || isDownloading}
            onPress={() => {
              download(current).catch(() => {});
            }}
            style={[
              styles.bottomChip,
              {
                backgroundColor: 'rgba(255,255,255,0.14)',
                opacity: current.isDownloaded || isDownloading ? 0.72 : 1,
              },
            ]}
          >
            <MaterialIcons
              name={current.isDownloaded ? 'offline-pin' : 'download'}
              size={20}
              color={theme.bookmark}
            />
            <RtlText align="center" wrap={false} numberOfLines={1} style={styles.bottomChipText}>
              {downloadLabel}
            </RtlText>
          </Pressable>
        </View>
      </View>

      <NaatQueueSheet
        visible={queueVisible}
        items={queueItems.length > 0 ? queueItems : [current]}
        currentId={current.id}
        onClose={() => setQueueVisible(false)}
        onSelect={(id) => {
          setQueueVisible(false);
          const items = queueItems.length > 0 ? queueItems : [current];
          playFromQueue(items, id, session.source).catch(() => {});
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loading: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  topButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    marginHorizontal: Spacing.sm,
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.4,
  },
  artworkWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  meta: {
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.md,
  },
  title: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.title,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 34,
  },
  reciter: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    color: 'rgba(255,255,255,0.78)',
  },
  progressWrap: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  bottomChip: {
    minHeight: 42,
    minWidth: 56,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bottomChipText: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    color: '#ffffff',
  },
});
