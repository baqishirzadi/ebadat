import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '@/context/AppContext';
import { Naat } from '@/types/naat';
import type { AppLanguage } from '@/types/quran';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { NaatProgressBar } from '@/components/naat/NaatProgressBar';
import { RtlText } from '@/components/ui/RtlText';
import { shareDownloadedNaat } from '@/utils/naatShare';
import { tUi } from '@/utils/i18n/ui';

type Props = {
  naat: Naat;
  onPlay: () => void;
  onDownload: () => void;
  isActive?: boolean;
  isPlaying?: boolean;
  progress?: number;
  positionMillis?: number;
  durationMillis?: number;
  onSeek?: (millis: number) => void;
};

function formatDuration(seconds?: number | string | null) {
  const value = typeof seconds === 'string' ? Number(seconds) : seconds;
  if (!value || value <= 0) return '—';
  const m = Math.floor(value / 60);
  const s = value % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(size?: number | string | null, language: AppLanguage = 'dari') {
  const value = typeof size === 'string' ? Number(size) : size;
  if (!value || value <= 0) return '—';
  return `${value.toFixed(1)} ${tUi('مگابایت', language)}`;
}

export function NaatCard({
  naat,
  onPlay,
  onDownload,
  isActive = false,
  isPlaying = false,
  progress = 0,
  positionMillis = 0,
  durationMillis = 0,
  onSeek,
}: Props) {
  const { theme, state } = useApp();
  const language = state.preferences.appLanguage;
  const isDownloading = naat.downloadProgress !== undefined && !naat.isDownloaded;
  const downloadStatus = naat.isDownloaded
    ? tUi('آفلاین', language)
    : isDownloading
      ? `${tUi('در حال دانلود', language)} ${Math.round((naat.downloadProgress ?? 0) * 100)}٪`
      : tUi('دانلود نشده', language);
  const playLabel = isActive && isPlaying ? tUi('توقف', language) : tUi('پخش', language);
  const downloadLabel = naat.isDownloaded ? tUi('آفلاین', language) : tUi('دانلود', language);

  return (
    <View
      testID="naat-card"
      style={[
        styles.card,
        {
          backgroundColor: isActive ? `${theme.tint}0d` : theme.card,
          borderColor: isActive ? `${theme.bookmark}90` : theme.cardBorder,
          shadowColor: theme.shadow,
        },
        isActive && styles.cardActive,
      ]}
    >
      <View style={styles.sealWrap}>
        <View
          style={[
            styles.sealOuter,
            { borderColor: `${theme.bookmark}70`, backgroundColor: `${theme.tint}10` },
          ]}
        >
          <View
            style={[
              styles.sealInner,
              { borderColor: `${theme.bookmark}45`, backgroundColor: `${theme.bookmark}14` },
            ]}
          >
            <MaterialIcons
              name={isActive ? 'graphic-eq' : 'auto-awesome'}
              size={26}
              color={theme.bookmark}
            />
          </View>
        </View>
        {isActive && isPlaying ? (
          <View style={[styles.nowPlayingPill, { backgroundColor: theme.tint }]}>
            <MaterialIcons name="graphic-eq" size={13} color={theme.onTint} />
            <RtlText align="center" wrap={false} style={[styles.nowPlayingText, { color: theme.onTint }]}>
              {tUi('در حال پخش', language)}
            </RtlText>
          </View>
        ) : null}
      </View>

      <View style={styles.headerRow}>
        <RtlText align="center" style={[styles.title, { color: theme.text }]}>
          {language === 'pashto' ? naat.title_ps : naat.title_fa}
        </RtlText>
      </View>
      <RtlText align="center" style={[styles.reciter, { color: theme.textSecondary }]}>{naat.reciter_name}</RtlText>

      {isActive && durationMillis > 0 && (
        <View style={styles.seekSection}>
          <NaatProgressBar
            positionMillis={positionMillis}
            durationMillis={durationMillis}
            onSeek={onSeek}
            fillColor={theme.bookmark}
            trackColor={theme.backgroundSecondary}
            textColor={theme.textSecondary}
          />
        </View>
      )}

      <View style={[styles.metaPill, { backgroundColor: theme.backgroundSecondary }]}>
        <View style={styles.metaItem}>
          <MaterialIcons name="schedule" size={14} color={theme.textSecondary} />
          <RtlText align="center" wrap={false} style={[styles.metaText, { color: theme.textSecondary }]}>
            {formatDuration(naat.duration_seconds)}
          </RtlText>
        </View>
        <View style={[styles.metaDot, { backgroundColor: theme.bookmark }]} />
        <RtlText align="center" wrap={false} style={[styles.metaText, { color: theme.textSecondary }]}>
          {formatSize(naat.file_size_mb, language)}
        </RtlText>
        <View style={[styles.metaDot, { backgroundColor: theme.bookmark }]} />
        <RtlText
          testID="naat-card-download-status"
          align="center"
          wrap={false}
          style={[styles.metaText, { color: naat.isDownloaded ? theme.tint : theme.textSecondary }]}
        >
          {downloadStatus}
        </RtlText>
      </View>

      <View style={styles.actions}>
        <Pressable
          testID="naat-card-play-button"
          accessibilityLabel={isActive && isPlaying ? tUi('توقف نعت', language) : tUi('پخش نعت', language)}
          accessibilityHint={isActive && isPlaying ? tUi('توقف', language) : tUi('پخش', language)}
          hitSlop={8}
          onPress={onPlay}
          style={({ pressed }) => [
            styles.actionButton,
            styles.playActionButton,
            !naat.isDownloaded && styles.actionButtonPair,
            { backgroundColor: theme.tint, shadowColor: theme.tint },
            pressed && styles.iconPressed,
          ]}
        >
          <View style={styles.actionButtonContent}>
            <MaterialIcons name={isActive && isPlaying ? 'pause' : 'play-arrow'} size={26} color={theme.onTint} />
            <RtlText align="center" wrap={false} style={[styles.primaryActionText, { color: theme.onTint }]}>{playLabel}</RtlText>
          </View>
        </Pressable>
        <Pressable
          testID="naat-card-download-button"
          accessibilityLabel={tUi('دانلود نعت', language)}
          accessibilityHint={downloadStatus}
          accessibilityState={{ disabled: isDownloading }}
          disabled={isDownloading}
          hitSlop={8}
          onPress={onDownload}
          style={({ pressed }) => [
            styles.actionButton,
            styles.downloadActionButton,
            !naat.isDownloaded && styles.actionButtonPair,
            {
              backgroundColor: naat.isDownloaded ? `${theme.tint}18` : theme.backgroundSecondary,
              borderColor: naat.isDownloaded ? `${theme.tint}55` : theme.cardBorder,
              opacity: isDownloading ? 0.72 : 1,
            },
            pressed && styles.iconPressed,
          ]}
        >
          <View style={styles.actionButtonContent}>
            {isDownloading ? (
              <ActivityIndicator size="small" color={theme.tint} />
            ) : (
              <MaterialIcons
                name={naat.isDownloaded ? 'offline-pin' : 'download'}
                size={22}
                color={naat.isDownloaded ? theme.tint : theme.text}
              />
            )}
            <RtlText align="center" wrap={false} style={[styles.secondaryActionText, { color: naat.isDownloaded ? theme.tint : theme.text }]}>
              {isDownloading ? `${Math.round((naat.downloadProgress ?? 0) * 100)}٪` : downloadLabel}
            </RtlText>
          </View>
        </Pressable>
        {naat.isDownloaded ? (
          <Pressable
            testID="naat-card-share-button"
            accessibilityLabel={tUi('اشتراک نعت', language)}
            accessibilityHint={tUi('اشتراک‌گذاری', language)}
            hitSlop={8}
            onPress={() => {
              shareDownloadedNaat(naat, language).catch(() => {});
            }}
            style={({ pressed }) => [
              styles.actionButton,
              styles.downloadActionButton,
              {
                backgroundColor: theme.backgroundSecondary,
                borderColor: theme.cardBorder,
              },
              pressed && styles.iconPressed,
            ]}
          >
            <View style={styles.actionButtonContent}>
              <MaterialIcons name="share" size={22} color={theme.text} />
              <RtlText align="center" wrap={false} style={[styles.secondaryActionText, { color: theme.text }]}>
                {tUi('اشتراک', language)}
              </RtlText>
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  cardActive: {
    borderWidth: 1.5,
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  sealWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  sealOuter: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowPlayingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  nowPlayingText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
    fontWeight: '700',
  },
  headerRow: {
    alignItems: 'center',
  },
  title: {
    fontSize: Typography.ui.subtitle,
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
    textAlign: 'center',
    flex: 1,
  },
  reciter: {
    marginTop: Spacing.xs,
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  seekSection: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  metaPill: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    alignSelf: 'center',
    maxWidth: '100%',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    opacity: 0.7,
  },
  metaText: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  actions: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  playActionButton: {
    minHeight: 56,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 5,
  },
  actionButtonPair: {
    maxWidth: 180,
    paddingHorizontal: Spacing.md,
  },
  actionButtonContent: {
    direction: 'ltr',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  downloadActionButton: {
    borderWidth: 1,
  },
  primaryActionText: {
    color: '#fff',
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
  },
  secondaryActionText: {
    fontSize: Typography.ui.body,
    fontFamily: 'Vazirmatn',
    fontWeight: '700',
  },
  iconPressed: {
    opacity: 0.85,
  },
});
