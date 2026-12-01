import { MaterialIcons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useDiyanetHijriDate } from '@/hooks/useDiyanetHijri';
import { usePrayer } from '@/context/PrayerContext';
import { turkishFastingLabel } from '@/utils/diyanetHijri';
import { isFastingDay } from '@/utils/islamicCalendar';
import { useI18n } from '@/utils/i18n/useI18n';

export function FastingCard() {
  const { theme } = useApp();
  const hijriOffsetDays = usePrayer().state.settings.hijriOffsetDays;
  const { language, t } = useI18n();
  useDiyanetHijriDate(language === 'turkish');
  const fasting = useMemo(() => isFastingDay(new Date()), [hijriOffsetDays]);
  const turkishReason = language === 'turkish' ? turkishFastingLabel(new Date()) : null;
  const localizedReason = language === 'english'
    ? fasting.reasonEnglish
    : language === 'arabic'
      ? fasting.reasonArabic
      : language === 'pashto'
        ? fasting.reasonPashto
        : fasting.reasonDari;
  const reason = language === 'turkish'
    ? turkishReason || (fasting.isFasting ? fasting.reasonTurkish : null)
    : fasting.isFasting
      ? localizedReason
      : null;

  if (!reason) return null;

  return (
    <RtlView style={[styles.card, { backgroundColor: `${theme.tint}0d`, borderColor: `${theme.bookmark}70` }]}>
      <RtlView style={[styles.seal, { borderColor: `${theme.bookmark}70`, backgroundColor: `${theme.bookmark}16` }]}>
        <MaterialIcons name="nightlight-round" size={20} color={theme.bookmark} />
      </RtlView>
      <RtlView style={styles.texts}>
        <RtlText align="center" style={[styles.title, language === 'turkish' && styles.titleTurkish, { color: theme.tint }]}>{t('calendar.fasting.today')}</RtlText>
        <RtlText align="center" style={[styles.reason, language === 'turkish' && styles.reasonTurkish, { color: theme.text }]}>{reason}</RtlText>
      </RtlView>
    </RtlView>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  seal: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  texts: {
    flexShrink: 1,
    alignItems: 'center',
    gap: 2,
  },
  title: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  titleTurkish: {
    fontFamily: undefined,
  },
  reason: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  reasonTurkish: {
    fontFamily: undefined,
  },
});
