import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabHeaderMotif, TabHeaderOrnament } from '@/components/ui/TabHeaderDecor';
import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, NAAT_GRADIENT, Spacing, Typography } from '@/constants/theme';
import { useAhadith } from '@/context/AhadithContext';
import { useApp } from '@/context/AppContext';
import { getHadithTranslation } from '@/utils/ahadith/translation';
import { useI18n } from '@/utils/i18n/useI18n';

/**
 * Slim calendar masthead: the title leads, and the daily hadith rides
 * underneath as a compact quote strip instead of owning the whole header.
 * The full date summary lives in the hero card below.
 */
export function JantariHeader() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { dailySelection } = useAhadith();
  const { theme, themeMode } = useApp();

  const { t, language, fontFamily } = useI18n();

  const hadithLabel = t('hadith.daily');

  const hadithText = useMemo(() => {
    const hadith = dailySelection?.hadith;
    if (!hadith) return '…';
    return getHadithTranslation(hadith, language) || t('ahadith.translation.unavailable');
  }, [dailySelection?.hadith, language, t]);

  return (
    <RtlView style={[styles.wrapper, { paddingTop: insets.top + Spacing.sm }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hadithLabel}
        onPress={() => router.push('/(tabs)/ahadith')}
      >
        <LinearGradient
          colors={NAAT_GRADIENT[themeMode] ?? NAAT_GRADIENT.light}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}
        >
          <TabHeaderOrnament color={theme.bookmark} />
          <RtlText align="center" style={styles.title}>
            {t('jantari.title')}
          </RtlText>
          <TabHeaderMotif color={theme.bookmark} icon="calendar-month" />
          <RtlView style={styles.hadithBlock}>
            <RtlText align="center" style={[styles.hadithLabel, { color: theme.bookmark }]}>
              {hadithLabel}
            </RtlText>
            <RtlText
              align="center"
              numberOfLines={2}
              ellipsizeMode="tail"
              style={[styles.hadithText, { fontFamily }]}
            >
              {hadithText}
            </RtlText>
          </RtlView>
        </LinearGradient>
      </Pressable>
    </RtlView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  gradient: {
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
    overflow: 'hidden',
  },
  title: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.heading,
    color: '#fff',
  },
  hadithBlock: {
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: Spacing.xs,
  },
  hadithLabel: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 12,
  },
  hadithText: {
    fontSize: 13,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.92)',
  },
});
