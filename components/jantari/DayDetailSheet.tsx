import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { getKabulDateParts } from '@/utils/afghanistanCalendar';
import { formatEnglishKabulDate, formatGregorianDateCompact, formatShamsiSlash, formatTurkishMiladiDate, weekdayName } from '@/utils/calendarDisplay';
import { getAllCalendarEvents, getKabulDateKey } from '@/utils/calendarEvents';
import { gregorianToAfghanSolarHijri } from '@/utils/afghanSolarHijri';
import { gregorianToDisplayDiyanetHijri } from '@/utils/diyanetHijri';
import { getIstanbulDateParts } from '@/utils/istanbulCalendar';
import { gregorianToDisplayHijri } from '@/utils/hijriOffset';
import { hijriMonthName, isFastingDay } from '@/utils/islamicCalendar';
import { pickContent } from '@/utils/i18n/content';
import { useI18n } from '@/utils/i18n/useI18n';

interface DayDetailSheetProps {
  visible: boolean;
  date: Date | null;
  onClose: () => void;
}

function startOfLocalDay(value: Date): number {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
}

export function DayDetailSheet({ visible, date, onClose }: DayDetailSheetProps) {
  const { theme } = useApp();
  const { t, language, n } = useI18n();

  if (!date) return null;

  const isTurkish = language === 'turkish';
  const isEnglish = language === 'english';
  const hideShamsi = isTurkish || isEnglish;
  const hijriPrimary = isEnglish || isTurkish || language === 'arabic';
  const shamsi = gregorianToAfghanSolarHijri(date);
  const hijri = isTurkish ? gregorianToDisplayDiyanetHijri(date) : gregorianToDisplayHijri(date);
  const hijriText = `${n(hijri.day)} ${hijriMonthName(hijri, language)} ${n(hijri.year)}`;
  const shamsiText = formatShamsiSlash(shamsi, language);
  const gregorianText = isTurkish
    ? formatTurkishMiladiDate(date, String)
    : isEnglish
      ? formatEnglishKabulDate(date)
      : formatGregorianDateCompact(date);

  const weekday = weekdayName(
    isTurkish ? getIstanbulDateParts(date).weekday : getKabulDateParts(date).weekday,
    language,
  );
  const dayDiff = Math.round((startOfLocalDay(date) - startOfLocalDay(new Date())) / 86_400_000);
  const relativeLabel = dayDiff === 0
    ? t('calendar.today')
    : dayDiff === 1
      ? t('calendar.detail.tomorrow')
      : dayDiff === -1
        ? t('calendar.detail.yesterday')
        : dayDiff > 1
          ? t('calendar.detail.inDays', { count: n(dayDiff) })
          : t('calendar.detail.agoDays', { count: n(-dayDiff) });

  const dayKey = getKabulDateKey(date);
  const dayEvents = getAllCalendarEvents(date).filter(
    (event) => getKabulDateKey(event.gregorianDate) === dayKey,
  );
  const fasting = isFastingDay(date);
  const fastingReason = language === 'english'
    ? fasting.reasonEnglish
    : language === 'arabic'
      ? fasting.reasonArabic
      : language === 'pashto'
        ? fasting.reasonPashto
        : language === 'turkish'
          ? fasting.reasonTurkish
          : fasting.reasonDari;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: theme.divider }]} />
          <RtlText align="center" style={[styles.title, { color: theme.text }]}>{t('calendar.detail.title')}</RtlText>

          <RtlView style={styles.summaryRow}>
            <View style={[styles.summaryPill, { backgroundColor: `${theme.tint}14` }]}>
              <MaterialIcons name="event" size={15} color={theme.tint} />
              <RtlText align="center" wrap={false} style={[styles.summaryText, { color: theme.tint }]}>{weekday}</RtlText>
            </View>
            <View style={[styles.summaryPill, { backgroundColor: `${theme.bookmark}1a` }]}>
              <MaterialIcons name="schedule" size={15} color={theme.bookmark} />
              <RtlText align="center" wrap={false} style={[styles.summaryText, { color: theme.bookmark }]}>{relativeLabel}</RtlText>
            </View>
            {fasting.isFasting ? (
              <View style={[styles.summaryPill, { backgroundColor: `${theme.bookmark}1a` }]}>
                <MaterialIcons name="nightlight-round" size={15} color={theme.bookmark} />
                <RtlText align="center" wrap={false} style={[styles.summaryText, { color: theme.bookmark }]}>
                  {t('calendar.fasting.today')}
                </RtlText>
              </View>
            ) : null}
          </RtlView>
          {fasting.isFasting && fastingReason ? (
            <RtlText align="center" style={[styles.fastingReason, { color: theme.textSecondary }]}>{fastingReason}</RtlText>
          ) : null}

          <RtlView style={styles.dates}>
            {hijriPrimary ? (
              <RtlView style={[styles.dateRow, { backgroundColor: theme.backgroundSecondary }]}>
                <RtlText align="center" style={[styles.dateLabel, { color: theme.textSecondary }]}>{t('calendar.label.hijri')}</RtlText>
                <RtlText align="center" style={[styles.dateValue, { color: theme.tint }]}>
                  {hijriText}
                </RtlText>
              </RtlView>
            ) : null}
            {hideShamsi ? null : (
              <RtlView style={[styles.dateRow, { backgroundColor: theme.backgroundSecondary }]}>
                <RtlText align="center" style={[styles.dateLabel, { color: theme.textSecondary }]}>{t('calendar.label.shamsi')}</RtlText>
                <RtlText align="center" style={[styles.dateValue, { color: hijriPrimary ? theme.text : theme.tint }]}>
                  {shamsiText}
                </RtlText>
              </RtlView>
            )}
            {hijriPrimary ? null : (
              <RtlView style={[styles.dateRow, { backgroundColor: theme.backgroundSecondary }]}>
                <RtlText align="center" style={[styles.dateLabel, { color: theme.textSecondary }]}>{t('calendar.label.hijri')}</RtlText>
                <RtlText align="center" style={[styles.dateValue, { color: theme.text }]}>
                  {hijriText}
                </RtlText>
              </RtlView>
            )}
            <RtlView style={[styles.dateRow, { backgroundColor: theme.backgroundSecondary }]}>
              <RtlText align="center" style={[styles.dateLabel, { color: theme.textSecondary }]}>{t('calendar.label.gregorian')}</RtlText>
              <RtlText align="center" style={[styles.dateValue, { color: theme.text }]}>
                {gregorianText}
              </RtlText>
            </RtlView>
          </RtlView>

          {dayEvents.length > 0 ? (
            <RtlView style={styles.events}>
              {dayEvents.map((event) => (
                <RtlView
                  key={event.id}
                  style={[styles.eventCard, { backgroundColor: `${theme.bookmark}12`, borderColor: `${theme.bookmark}55` }]}
                >
                  <MaterialIcons name={event.isEid ? 'star' : event.isFasting ? 'nightlight-round' : 'event'} size={18} color={theme.bookmark} />
                  <RtlView style={styles.eventTexts}>
                    <RtlText align="right" style={[styles.eventTitle, { color: theme.text }]}>
                      {pickContent(event, 'title', language)}
                    </RtlText>
                    <RtlText align="right" style={[styles.eventDescription, { color: theme.textSecondary }]} numberOfLines={2}>
                      {pickContent(event, 'description', language)}
                    </RtlText>
                  </RtlView>
                </RtlView>
              ))}
            </RtlView>
          ) : null}

          <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: theme.tint }]}>
            <RtlText align="center" style={[styles.closeText, { color: theme.onTint }]}>{t('common.close')}</RtlText>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
  },
  title: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
  },
  summaryText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
  },
  fastingReason: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 20,
    marginTop: -Spacing.xs,
  },
  dates: {
    gap: Spacing.sm,
  },
  dateRow: {
    gap: 2,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  dateLabel: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  dateValue: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
  },
  events: {
    gap: Spacing.sm,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  eventTexts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eventTitle: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  eventDescription: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 19,
  },
  closeBtn: {
    borderRadius: BorderRadius.full,
    paddingVertical: Spacing.md,
    marginTop: Spacing.sm,
  },
  closeText: {
    color: '#fff',
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
});
