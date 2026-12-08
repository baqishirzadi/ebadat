import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';

import { LocalizedText } from '@/components/ui/LocalizedText';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, NAAT_GRADIENT, Spacing, Typography } from '@/constants/theme';
import {
  persianCenterCaptionText,
  persianCenterSubtitleText,
  persianCenterText,
} from '@/constants/persianTextLayout';
import { useApp } from '@/context/AppContext';
import { usePrayer } from '@/context/PrayerContext';
import { formatPrayerTimeForLanguage } from '@/utils/formatPrayerTime';
import { getPrayerProgress } from '@/utils/prayerDisplay';
import { displayPrayerLabel } from '@/utils/prayerCalculationPolicy';
import { getNextPrayer, PrayerTimes } from '@/utils/prayerTimes';
import { toArabicNumeralsString } from '@/utils/numbers';
import { pickContent } from '@/utils/i18n/content';
import { isLatinLanguage } from '@/utils/i18n/languages';
import { useI18n } from '@/utils/i18n/useI18n';

const RING_SIZE = 128;
const STROKE = 5;
const NARROW_WIDTH = 360;

const pashtoCompactMetrics = {
  container: { gap: 6 },
  label: { fontSize: 12, lineHeight: 20, includeFontPadding: true, paddingTop: 2, paddingBottom: 2 },
  prayerName: { fontSize: 17, lineHeight: 26, includeFontPadding: true },
  time: { fontSize: 16, lineHeight: 24, includeFontPadding: true },
  countdown: { fontSize: 14, lineHeight: 20, includeFontPadding: true },
  hint: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.8)', includeFontPadding: true },
  embedded: { paddingTop: 8, paddingBottom: 2 },
} as const;

function formatCountdown(ms: number, useLatinDigits = false): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const raw = hours > 0
    ? `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
    : `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  return useLatinDigits ? raw : toArabicNumeralsString(raw);
}

/** Tick once per second while the screen is focused; avoids re-rendering the whole card. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      const timer = setInterval(() => setNow(new Date()), 1000);
      return () => clearInterval(timer);
    }, []),
  );

  return now;
}

function ProgressRingWithCountdown({
  progress,
  ringColor,
  countdown,
}: {
  progress: number;
  ringColor: string;
  countdown: string;
}) {
  const radius = (RING_SIZE - STROKE * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress);

  return (
    <View style={styles.ringContainer}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={radius}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={radius}
          stroke={ringColor}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
        />
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">
        <LocalizedText style={styles.countdownInside}>{countdown}</LocalizedText>
      </View>
    </View>
  );
}

const CompactCountdownText = memo(function CompactCountdownText({
  prayerTimes,
  style,
}: {
  prayerTimes: PrayerTimes;
  style?: object;
}) {
  const now = useNow();
  const { language } = useI18n();
  const next = getNextPrayer(prayerTimes, now);
  const remaining = next.time.getTime() - now.getTime();
  const countdown = formatCountdown(remaining, isLatinLanguage(language));

  return (
    <RtlText
      align="left"
      wrap={false}
      numberOfLines={1}
      style={[styles.compactCountdown, style]}
    >
      {countdown}
    </RtlText>
  );
});

const CompactProgressBar = memo(function CompactProgressBar({
  prayerTimes,
  ringColor,
}: {
  prayerTimes: PrayerTimes;
  ringColor: string;
}) {
  const now = useNow();
  const progress = getPrayerProgress(prayerTimes, now);

  return (
    <View style={styles.compactProgressTrack}>
      <View
        style={[
          styles.compactProgressFill,
          {
            width: `${Math.round(progress * 100)}%`,
            backgroundColor: ringColor,
          },
        ]}
      />
    </View>
  );
});

const CountdownBlock = memo(function CountdownBlock({
  prayerTimes,
  ringColor,
}: {
  prayerTimes: PrayerTimes;
  ringColor: string;
}) {
  const now = useNow();
  const { language } = useI18n();
  const next = getNextPrayer(prayerTimes, now);
  const remaining = next.time.getTime() - now.getTime();
  const progress = getPrayerProgress(prayerTimes, now);
  const countdown = formatCountdown(remaining, isLatinLanguage(language));

  return (
    <ProgressRingWithCountdown
      progress={progress}
      ringColor={ringColor}
      countdown={countdown}
    />
  );
});

interface NextPrayerCardProps {
  prayerTimes: PrayerTimes | null;
  variant?: 'full' | 'compact';
  embedded?: boolean;
}

function NextPrayerCardInner({ prayerTimes, variant = 'full', embedded = false }: NextPrayerCardProps) {
  const { theme, themeMode } = useApp();
  const { language, t, fontFamily } = useI18n();
  const { state } = usePrayer();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const gradient = NAAT_GRADIENT[themeMode] ?? NAAT_GRADIENT.light;
  const isCompact = variant === 'compact';
  const isNarrow = width < NARROW_WIDTH;
  const usePashtoMetrics = language !== 'english' && language !== 'turkish';
  const compactMetrics = usePashtoMetrics ? pashtoCompactMetrics : null;

  const openAdhan = useCallback(() => {
    router.push((Platform.OS === 'ios' ? '/adhan-settings' : '/adhan-health') as never);
  }, [router]);

  if (!prayerTimes) {
    const emptyContent = (
      <RtlText align="center" style={[styles.empty, { fontFamily }]}>{t('home.prayerUnavailable')}</RtlText>
    );

    if (embedded) {
      return <View style={[styles.embeddedCompact, compactMetrics?.embedded]}>{emptyContent}</View>;
    }

    return (
      <View style={[styles.cardShell, styles.shadow]}>
        <LinearGradient colors={gradient} style={isCompact ? styles.cardCompact : styles.card}>
          {emptyContent}
        </LinearGradient>
      </View>
    );
  }

  const next = getNextPrayer(prayerTimes);
  const adhanOn = state.adhanPreferences.masterEnabled;
  const timeZone = state.location?.timezone;
  const nextName = displayPrayerLabel(
    next.key === 'sunrise' ? 'fajr' : next.key,
    pickContent(next, 'name', language),
    state.settings.selectedCity,
    state.location,
  );

  const adhanLabel = t(adhanOn ? 'home.adhan.on' : 'home.adhan.off');
  const adhanFullLabel = t(adhanOn ? 'home.adhan.enabled' : 'home.adhan.disabled');

  const compactContent = (
    <RtlView style={[styles.compactContainer, compactMetrics?.container]}>
      <RtlView style={styles.compactTopRow}>
        <LocalizedText
          style={[
            styles.compactLabelInline,
            { fontFamily },
            compactMetrics?.label,
          ]}
          numberOfLines={1}
        >
          {t('home.nextPrayer')}
        </LocalizedText>
        <Pressable
          testID="home-next-prayer-adhan"
          accessibilityRole="button"
          accessibilityLabel={adhanFullLabel}
          onPress={openAdhan}
          hitSlop={8}
          style={({ pressed }) => [
            styles.adhanPill,
            {
              backgroundColor: adhanOn ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)',
              borderColor: 'rgba(255,255,255,0.28)',
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <MaterialIcons
            name={adhanOn ? 'notifications-active' : 'notifications-off'}
            size={14}
            color="#fff"
          />
          {!isNarrow ? (
            <LocalizedText style={[styles.adhanPillText, compactMetrics?.hint]} numberOfLines={1}>
              {adhanLabel}
            </LocalizedText>
          ) : null}
        </Pressable>
      </RtlView>

      <RtlView style={styles.compactMainRow}>
        <RtlView style={styles.compactNameBlock}>
          <RtlText
            testID="home-next-prayer-name"
            align="right"
            wrap={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[styles.compactPrayerName, compactMetrics?.prayerName]}
          >
            {nextName}
          </RtlText>
          <RtlText
            testID="home-next-prayer-time"
            align="right"
            wrap={false}
            numberOfLines={1}
            style={[styles.compactTime, compactMetrics?.time, { color: theme.bookmark }]}
          >
            {formatPrayerTimeForLanguage(next.time, timeZone, language)}
          </RtlText>
        </RtlView>
        <CompactCountdownText
          prayerTimes={prayerTimes}
          style={compactMetrics?.countdown}
        />
      </RtlView>

      <CompactProgressBar prayerTimes={prayerTimes} ringColor={theme.bookmark} />
    </RtlView>
  );

  const fullContent = (
    <>
      <RtlText align="center" style={[styles.label, { fontFamily }]}>{t('home.nextPrayer')}</RtlText>
      <RtlText align="center" style={styles.prayerName}>{nextName}</RtlText>
      <RtlText align="center" style={[styles.time, { color: theme.bookmark }]}>
        {formatPrayerTimeForLanguage(next.time, timeZone, language)}
      </RtlText>
      <CountdownBlock prayerTimes={prayerTimes} ringColor={theme.bookmark} />
      <RtlText align="center" style={styles.hint}>
        {adhanFullLabel}
      </RtlText>
    </>
  );

  if (embedded && isCompact) {
    return <RtlView style={[styles.embeddedCompact, compactMetrics?.embedded]}>{compactContent}</RtlView>;
  }

  return (
    <View style={[embedded ? null : styles.cardShell, embedded ? null : styles.shadow]}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={isCompact ? styles.cardCompact : styles.card}
      >
        {isCompact ? compactContent : fullContent}
      </LinearGradient>
    </View>
  );
}

export const NextPrayerCard = memo(NextPrayerCardInner);

const styles = StyleSheet.create({
  cardShell: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  card: {
    padding: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: 'rgba(212,175,55,0.35)',
  },
  cardCompact: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
  },
  embeddedCompact: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    alignItems: 'stretch',
    alignSelf: 'stretch',
    width: '100%',
  },
  label: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    color: 'rgba(255,255,255,0.75)',
  },
  prayerName: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.heading,
    color: '#fff',
  },
  time: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 32,
    marginBottom: Spacing.xs,
  },
  ringContainer: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownInside: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 20,
    color: '#fff',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  hint: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    color: 'rgba(255,255,255,0.65)',
    marginTop: Spacing.xs,
  },
  empty: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.body,
    color: 'rgba(255,255,255,0.7)',
    paddingVertical: Spacing.lg,
  },
  compactContainer: {
    gap: 6,
    alignItems: 'stretch',
    alignSelf: 'stretch',
    width: '100%',
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    alignSelf: 'stretch',
  },
  compactLabelInline: {
    ...persianCenterCaptionText,
    flexShrink: 1,
    textAlign: 'left',
    color: 'rgba(255,255,255,0.78)',
  },
  adhanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  adhanPillText: {
    fontFamily: 'Vazirmatn',
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  compactMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    alignSelf: 'stretch',
  },
  compactNameBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  compactPrayerName: {
    ...persianCenterSubtitleText,
    fontFamily: 'Vazirmatn-Bold',
    color: '#fff',
    flexShrink: 1,
    textAlign: 'left',
  },
  compactTime: {
    ...persianCenterText,
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
    flexShrink: 0,
    textAlign: 'left',
  },
  compactProgressTrack: {
    height: 4,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  compactProgressFill: {
    height: '100%',
    borderRadius: 2,
    alignSelf: 'flex-start',
  },
  compactCountdown: {
    ...persianCenterText,
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 15,
    color: 'rgba(255,255,255,0.92)',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
});
