import { router } from 'expo-router';
import React, { memo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { usePrayer } from '@/context/PrayerContext';
import { useDiyanetHijriDate } from '@/hooks/useDiyanetHijri';
import { useTodayCalendar } from '@/hooks/useTodayCalendar';
import {
  formatEnglishCivilDate,
  formatGregorianDateCompact,
  formatShamsiSlash,
  formatTurkishMiladiDate,
  getCivilDateParts,
  weekdayName,
} from '@/utils/calendarDisplay';
import { formatPrayerTimeForLanguage } from '@/utils/formatPrayerTime';
import { hijriMonthName } from '@/utils/islamicCalendar';
import { getIstanbulDateParts } from '@/utils/istanbulCalendar';
import { useI18n } from '@/utils/i18n/useI18n';

const pashtoDateMetrics = {
  amiri: {
    heading: { fontSize: 13, lineHeight: 20 },
    weekday: { fontSize: 17, lineHeight: 26, marginTop: 1 },
    shamsiDate: { fontSize: 25, lineHeight: 37, marginBottom: 3 },
    secondaryLabel: { fontSize: 12, lineHeight: 20 },
    secondaryValue: { fontSize: 13, lineHeight: 22 },
    sunriseValue: { fontSize: 12, lineHeight: 20 },
    gregorianValue: { fontSize: 13, lineHeight: 22 },
  },
  nastaliq: {
    heading: { fontSize: 12, lineHeight: 28, includeFontPadding: true },
    weekday: { fontSize: 15, lineHeight: 38, marginTop: 0, includeFontPadding: true },
    shamsiDate: { fontSize: 19, lineHeight: 43, marginBottom: 2, includeFontPadding: true },
    secondaryLabel: { fontSize: 12, lineHeight: 30, includeFontPadding: true },
    secondaryValue: { fontSize: 13, lineHeight: 32, includeFontPadding: true },
    sunriseValue: { fontSize: 12, lineHeight: 28, includeFontPadding: true },
    gregorianValue: { fontSize: 13, lineHeight: 32, includeFontPadding: true },
  },
} as const;

function TodayDateCardInner() {
  const { theme } = useApp();
  const { language, fontFamily, t, n, isLatin } = useI18n();
  const { state } = usePrayer();
  const truth = useTodayCalendar();
  const isTurkish = language === 'turkish';
  const diyanetHijri = useDiyanetHijriDate(isTurkish);
  const { width } = useWindowDimensions();
  const isEnglish = language === 'english';
  const isArabic = language === 'arabic';
  const isLatinLayout = isLatin;
  const isDari = language === 'dari' || isArabic;
  const hijriPrimary = isEnglish || isTurkish || isArabic;
  const isNastaliq = fontFamily === 'NotoNastaliqUrdu';
  const isRtlHome = !isLatinLayout;
  const narrowPashto = isRtlHome && width < 360;
  const pashtoFontMetrics = isRtlHome
    ? isNastaliq ? pashtoDateMetrics.nastaliq : pashtoDateMetrics.amiri
    : null;
  const sunrise = state.prayerTimes?.sunrise;
  const sunriseDisplay = sunrise
    ? formatPrayerTimeForLanguage(sunrise, state.location?.timezone, language)
    : '--:--';
  const shownHijri = isTurkish ? diyanetHijri : truth.hijri;
  const hijriDisplay = `${n(shownHijri.day)} ${hijriMonthName(shownHijri, language)} ${n(shownHijri.year)}`;
  const shamsiDisplay = formatShamsiSlash(truth.shamsi, language);
  const istanbulToday = isTurkish ? getIstanbulDateParts() : null;
  const englishToday = isEnglish ? getCivilDateParts(new Date(), state.location?.timezone) : null;
  const miladiDisplay = isTurkish
    ? formatTurkishMiladiDate(new Date(), String)
    : isEnglish
      ? formatEnglishCivilDate(new Date(), state.location?.timezone)
      : '';
  const civilDatePair = isTurkish || isEnglish;
  const primaryDate = hijriPrimary ? hijriDisplay : shamsiDisplay;
  const primaryTestId = hijriPrimary ? 'home-today-hijri-date' : 'home-today-shamsi-date';
  const secondaryLeftLabel = civilDatePair
    ? t('calendar.label.gregorian')
    : hijriPrimary
      ? t('calendar.label.shamsi')
      : t('calendar.label.hijri');
  const secondaryLeftValue = civilDatePair
    ? miladiDisplay
    : hijriPrimary
      ? shamsiDisplay
      : hijriDisplay;
  const weekday = weekdayName(istanbulToday?.weekday ?? englishToday?.weekday ?? truth.weekday, language);

  return (
    <Pressable
      testID="home-today-date-card"
      onPress={() => router.push('/(tabs)/jantari' as never)}
      style={[
        styles.container,
        isRtlHome && styles.containerPashto,
        narrowPashto && styles.containerPashtoNarrow,
        isRtlHome && isNastaliq && styles.containerPashtoNastaliq,
        { backgroundColor: theme.card, borderColor: theme.cardBorder },
      ]}
    >
      {isDari ? (
        <RtlView style={[styles.dariTitleRow, isNastaliq && styles.dariTitleRowNastaliq]}>
          <RtlText
            testID="home-today-date-heading"
            wrap={false}
            align="center"
            numberOfLines={1}
            style={[
              styles.heading,
              pashtoFontMetrics?.heading,
              isNastaliq && styles.dariInlineNastaliq,
              { color: theme.textSecondary },
            ]}
          >
            {t('home.date.today')}
          </RtlText>
          <RtlText
            wrap={false}
            align="center"
            style={[
              styles.dariTitleDot,
              isNastaliq && styles.dariInlineNastaliq,
              { color: theme.textSecondary },
            ]}
          >
            ·
          </RtlText>
          <RtlText
            wrap={false}
            align="center"
            numberOfLines={1}
            style={[
              styles.weekday,
              pashtoFontMetrics?.weekday,
              styles.dariWeekdayInline,
              isNastaliq && styles.dariInlineNastaliq,
              { color: theme.text },
            ]}
          >
            {weekday}
          </RtlText>
        </RtlView>
      ) : (
        <>
          <RtlText
            testID="home-today-date-heading"
            align="center"
            style={[styles.heading, pashtoFontMetrics?.heading, { color: theme.textSecondary }]}
          >
            {t('home.date.today')}
          </RtlText>
          <RtlText align="center" style={[styles.weekday, pashtoFontMetrics?.weekday, { color: theme.text }]}>
            {weekday}
          </RtlText>
        </>
      )}

      <RtlText testID={primaryTestId} align="center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.shamsiDate, pashtoFontMetrics?.shamsiDate, { color: theme.tint }]}>
        {primaryDate}
      </RtlText>

      <RtlView style={[styles.secondaryRow, isRtlHome && styles.secondaryRowPashto, { borderTopColor: theme.divider }]}>
        <View style={[styles.secondaryItem, isRtlHome && styles.hijriItemPashto]}>
          <RtlText align="center" style={[styles.secondaryLabel, pashtoFontMetrics?.secondaryLabel, { color: theme.textSecondary }]}>{secondaryLeftLabel}</RtlText>
          <RtlText testID={civilDatePair ? 'home-today-gregorian-date' : undefined} align="center" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.95} style={[styles.qamariValue, pashtoFontMetrics?.secondaryValue, { color: theme.text }]}>
            {secondaryLeftValue}
          </RtlText>
        </View>
        <View style={[styles.secondaryDivider, isRtlHome && styles.secondaryDividerPashto, { backgroundColor: theme.divider }]} />
        <View style={[styles.secondaryItem, isRtlHome && styles.sunriseItemPashto]}>
          <RtlText align="center" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.secondaryLabel, pashtoFontMetrics?.secondaryLabel, { color: theme.textSecondary }]}>{t('prayer.prayerName.sunrise')}</RtlText>
          <RtlText align="center" numberOfLines={1} style={[styles.sunriseValue, pashtoFontMetrics?.sunriseValue ?? pashtoFontMetrics?.secondaryValue, { color: theme.text }]}>
            {sunriseDisplay}
          </RtlText>
        </View>
        {civilDatePair ? null : (
          <>
            <View style={[styles.secondaryDivider, isRtlHome && styles.secondaryDividerPashto, { backgroundColor: theme.divider }]} />
            <View style={[styles.secondaryItem, isRtlHome && styles.gregItemPashto]}>
              <RtlText align="center" style={[styles.secondaryLabel, pashtoFontMetrics?.secondaryLabel, { color: theme.textSecondary }]}>{t('calendar.label.gregorian')}</RtlText>
              <RtlText testID="home-today-gregorian-date" align="center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.95} style={[styles.gregValue, pashtoFontMetrics?.gregorianValue, { color: theme.text }]}>
                {formatGregorianDateCompact(truth.gregorianDate, isLatinLayout ? String : n, language)}
              </RtlText>
            </View>
          </>
        )}
      </RtlView>
    </Pressable>
  );
}

export const TodayDateCard = memo(TodayDateCardInner);

const styles = StyleSheet.create({
  container: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    gap: 2,
  },
  containerPashto: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  containerPashtoNarrow: {
    paddingHorizontal: Spacing.sm + 2,
  },
  containerPashtoNastaliq: {
    paddingBottom: Spacing.md,
  },
  dariTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'nowrap',
    gap: 6,
    overflow: 'visible',
  },
  dariTitleRowNastaliq: {
    minHeight: 48,
    paddingTop: 6,
    paddingBottom: 2,
  },
  dariInlineNastaliq: {
    lineHeight: 42,
    includeFontPadding: true,
  },
  dariTitleDot: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  dariWeekdayInline: {
    marginTop: 0,
  },
  heading: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  weekday: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.subtitle,
    marginTop: 2,
  },
  shamsiDate: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.display,
    marginBottom: Spacing.sm,
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  secondaryItem: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  hijriItemPashto: {
    flex: 1.35,
  },
  sunriseItemPashto: {
    flex: 0.7,
  },
  gregItemPashto: {
    flex: 1.2,
  },
  secondaryDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginHorizontal: Spacing.sm,
  },
  secondaryLabel: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
  },
  qamariValue: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  sunriseValue: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  gregValue: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  secondaryRowPashto: {
    paddingTop: 6,
  },
  secondaryDividerPashto: {
    marginHorizontal: Spacing.xs,
  },
});
