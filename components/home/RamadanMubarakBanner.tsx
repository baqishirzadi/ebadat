import { MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useTodayCalendar } from '@/hooks/useTodayCalendar';
import { forwardChevronName } from '@/utils/i18n/direction';
import { useI18n } from '@/utils/i18n/useI18n';

function RamadanMubarakBannerInner() {
  const { theme } = useApp();
  const { t, language, isRtl } = useI18n();
  const truth = useTodayCalendar();
  const shown = truth.hijri;

  if (shown.month !== 9 || shown.day !== 1) {
    return null;
  }

  return (
    <Pressable
      testID="home-ramadan-mubarak-banner"
      onPress={() => router.push('/ahadith' as never)}
      style={[
        styles.container,
        {
          backgroundColor: theme.card,
          borderColor: `${theme.bookmark}59`,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={t('home.ramadan.mubarak')}
    >
      <RtlView style={styles.row}>
        <RtlView style={[styles.iconSeal, { backgroundColor: `${theme.bookmark}16`, borderColor: `${theme.bookmark}50` }]}>
          <MaterialIcons name="nightlight-round" size={20} color={theme.bookmark} />
        </RtlView>
        <RtlView style={styles.copy}>
          <RtlText
            align={isRtl ? 'right' : 'left'}
            numberOfLines={1}
            style={[styles.title, { color: theme.text }]}
          >
            {t('home.ramadan.mubarak')}
          </RtlText>
          <RtlText
            align={isRtl ? 'right' : 'left'}
            numberOfLines={2}
            style={[styles.subtitle, { color: theme.textSecondary }]}
          >
            {t('home.ramadan.subtitle')}
          </RtlText>
        </RtlView>
        <MaterialIcons
          name={forwardChevronName(language)}
          size={22}
          color={theme.textSecondary}
        />
      </RtlView>
    </Pressable>
  );
}

export const RamadanMubarakBanner = memo(RamadanMubarakBannerInner);

const styles = StyleSheet.create({
  container: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconSeal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: Typography.ui.body,
    lineHeight: 20,
  },
});
