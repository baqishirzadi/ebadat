/**
 * More Screen / Dashboard
 * Dashboard-first hub for secondary features and personal progress
 */

import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, InteractionManager, SectionList, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';

import CenteredText from '@/components/CenteredText';
import {
  CreatorCompanyCard,
  CreatorMessageCard,
  MoreHubRow,
  MoreHubTile,
  MoreSectionTitle,
} from '@/components/more';
import { NaatHeaderOrnament } from '@/components/naat/NaatHeaderOrnament';
import { BorderRadius, NAAT_GRADIENT, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useDiyanetHijriDate } from '@/hooks/useDiyanetHijri';
import { useDua } from '@/context/DuaContext';
import { usePrayer } from '@/context/PrayerContext';
import { useStats } from '@/context/StatsContext';
import { formatAfghanSolarHijriDateWithPersianNumerals } from '@/utils/afghanSolarHijri';
import { getKabulDateKey, getKabulWeekdayIndex } from '@/utils/afghanistanCalendar';
import { localizeCityName } from '@/utils/cities';
import { getIstanbulDateParts } from '@/utils/istanbulCalendar';
import { formatEnglishCivilDate, formatGregorianDateCompact, formatTurkishMiladiDate, getCivilDateParts, weekdayName } from '@/utils/calendarDisplay';
import { getCalendarTruth } from '@/utils/calendarTruth';
import {
  formatEventDateLabel,
  formatEventDateParts,
  getEventCategoryColor,
  getUpcomingEvents,
} from '@/utils/calendarEvents';
import { pickContent } from '@/utils/i18n/content';
import { rowStyle } from '@/utils/i18n/direction';
import { formatHijriDate } from '@/utils/islamicCalendar';
import { localizeDigits } from '@/utils/numbers';
import { useMadhhab } from '@/hooks/useMadhhab';
import { useI18n } from '@/utils/i18n/useI18n';
import { nonHanafiMuftiTitle } from '@/utils/madhhab';
import type { AppLanguage } from '@/types/quran';

type DeferredSectionKey = 'progress' | 'upcoming' | 'app' | 'creatorMessage' | 'creatorCompany';

interface UpcomingDayCard {
  key: string;
  nameDari: string;
  descriptionDari: string;
  isFasting?: boolean;
  isEid?: boolean;
  dateLabel: string;
  dateDay: string;
  dateMonth?: string;
  weekdayLabel: string;
  badgeColor: string;
}

function formatGregorianDate(
  date: Date,
  language: AppLanguage,
  digits: (value: string) => string,
  timeZone?: string,
): string {
  if (language === 'english') return formatEnglishCivilDate(date, timeZone);
  const monthLanguage = language === 'pashto' ? 'pashto' : language === 'turkish' ? 'turkish' : language === 'arabic' ? 'arabic' : 'dari';
  return digits(formatGregorianDateCompact(date, (value) => String(value), monthLanguage));
}

type HubAction = {
  icon: 'auto-awesome' | 'school' | 'explore' | 'favorite' | 'bookmark' | 'format-quote' | 'article' | 'calendar-today' | 'menu-book' | 'nights-stay' | 'settings' | 'access-alarm' | 'admin-panel-settings';
  label: string;
  subtitle: string;
  route: string;
};

function chunkPairs<T>(items: readonly T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }
  return rows;
}

export default function MoreScreen() {
  const { theme, themeMode, state } = useApp();
  const { t, n, digits, language } = useI18n();
  const madhhab = useMadhhab();
  const muftiTitle = nonHanafiMuftiTitle(madhhab, language) ?? t('home.mufti.title');
  const isTurkish = language === 'turkish';
  const diyanetHijri = useDiyanetHijriDate(isTurkish);
  const directionalRow = rowStyle(language);
  const { dashboardSnapshot } = useStats();
  const { state: prayer } = usePrayer();
  const { unreadCount } = useDua();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [showDeferredSections, setShowDeferredSections] = useState(false);
  const [upcomingCards, setUpcomingCards] = useState<UpcomingDayCard[]>([]);

  const kabulDayKey = getKabulDateKey(new Date());
  const truth = useMemo(
    () => getCalendarTruth(new Date(), prayer.settings.hijriOffsetDays),
    [kabulDayKey, prayer.settings.hijriOffsetDays],
  );
  const weekdayLabel = weekdayName(
    isTurkish
      ? getIstanbulDateParts().weekday
      : language === 'english'
        ? getCivilDateParts(new Date(), prayer.location?.timezone).weekday
        : truth.weekday,
    language,
  );
  const locationLabel = useMemo(
    () => localizeCityName(prayer.locationName?.trim() || (isTurkish ? 'İstanbul' : 'کابل'), language),
    [isTurkish, language, prayer.locationName],
  );
  const scheduleModeLabel = useMemo(() => {
    const mode = prayer.scheduleAudit?.scheduleMode;
    if (mode === 'exact') return t('more.adhan.exact');
    if (mode === 'fallback') return t('more.adhan.standard');
    return t('more.adhan.ready');
  }, [prayer.scheduleAudit?.scheduleMode, t]);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      setShowDeferredSections(true);
      return;
    }

    const task = InteractionManager.runAfterInteractions(() => {
      setShowDeferredSections(true);
    });

    return () => {
      task.cancel();
    };
  }, []);

  useEffect(() => {
    if (!showDeferredSections) {
      setUpcomingCards([]);
      return;
    }

    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      const cards = getUpcomingEvents(truth.gregorianDate, 5)
        .filter((event) => language !== 'turkish' || event.category !== 'afghan')
        .map((event) => {
        const dateParts = formatEventDateParts(event, language);
        return {
          key: event.id,
          nameDari: pickContent(event, 'title', language),
          descriptionDari: pickContent(event, 'description', language),
          isFasting: event.isFasting,
          isEid: event.isEid,
          dateLabel: formatEventDateLabel(event, language),
          dateDay: dateParts.day,
          dateMonth: dateParts.month,
          weekdayLabel: weekdayName(
            language === 'turkish'
              ? getIstanbulDateParts(event.gregorianDate).weekday
              : getKabulWeekdayIndex(event.gregorianDate),
            language,
          ),
          badgeColor: getEventCategoryColor(event.category, theme),
        };
      });

      if (!cancelled) {
        setUpcomingCards(cards);
      }
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [language, showDeferredSections, truth.gregorianDate, truth.hijri.year, truth.hijri.month, truth.hijri.day, theme.tint, theme.bookmark]);

  const worshipActions = useMemo(() => [
    { icon: 'auto-awesome' as const, label: t('adhkar.title'), subtitle: t('more.tile.adhkar.sub'), route: '/(tabs)/adhkar' },
    { icon: 'school' as const, label: t('prayerLearning.title'), subtitle: t('more.tile.prayer.sub'), route: '/(tabs)/prayer-learning' },
    { icon: 'explore' as const, label: t('qibla.title'), subtitle: t('more.tile.qibla.sub'), route: '/qibla' },
    { icon: 'favorite' as const, label: t('home.dua.title'), subtitle: t('more.tile.dua.sub'), route: '/dua-request' },
    { icon: 'bookmark' as const, label: t('more.tile.bookmarks'), subtitle: t('more.tile.bookmarks.sub'), route: '/(tabs)/bookmarks' },
  ], [t]);

  const studyActions = useMemo(() => [
    { icon: 'format-quote' as const, label: t('hadith.title'), subtitle: t('more.tile.hadith.sub'), route: '/ahadith' },
    { icon: 'article' as const, label: t('articles.title'), subtitle: t('more.tile.articles.sub'), route: '/(tabs)/articles' },
    { icon: 'calendar-today' as const, label: t('jantari.title'), subtitle: t('more.tile.calendar.sub'), route: '/(tabs)/jantari' },
  ], [t]);

  const questionActions = useMemo(() => [
    { icon: 'menu-book' as const, label: muftiTitle, subtitle: t('more.tile.mufti.sub'), route: '/mufti-chat' },
    { icon: 'nights-stay' as const, label: t('chat.dream.title'), subtitle: t('more.tile.dream.sub'), route: '/dream-chat' },
  ], [muftiTitle, t]);

  const appActions = useMemo(() => [
    { icon: 'settings' as const, label: t('settings.title'), subtitle: t('more.tile.settings.sub'), route: '/settings' },
    { icon: 'access-alarm' as const, label: t('calendar.prayerSettings'), subtitle: t('more.tile.adhan.sub'), route: '/adhan-settings' },
    { icon: 'admin-panel-settings' as const, label: t('more.tile.admin'), subtitle: t('more.tile.admin.sub'), route: '/admin/login' },
  ], [t]);

  const summaryCards = useMemo(() => [
    { icon: 'menu-book', label: t('more.stat.ayahsRead'), value: dashboardSnapshot.summary.totalAyahsRead },
    { icon: 'hearing', label: t('more.stat.ayahsHeard'), value: dashboardSnapshot.summary.totalAyahsListened },
    { icon: 'bolt', label: t('more.stat.streak'), value: dashboardSnapshot.summary.longestStreak },
    { icon: 'auto-stories', label: t('more.stat.khatm'), value: dashboardSnapshot.summary.khatmCount },
  ], [
    t,
    dashboardSnapshot.summary.khatmCount,
    dashboardSnapshot.summary.longestStreak,
    dashboardSnapshot.summary.totalAyahsListened,
    dashboardSnapshot.summary.totalAyahsRead,
  ]);

  const todayRows = useMemo(() => [
    { label: t('more.today.ayahsRead'), value: n(dashboardSnapshot.today.ayahsRead) },
    { label: t('more.today.ayahsHeard'), value: n(dashboardSnapshot.today.ayahsListened) },
    { label: t('more.today.pages'), value: n(dashboardSnapshot.today.pagesRead) },
    { label: t('more.today.adhkar'), value: n(dashboardSnapshot.today.dhikrCount) },
  ], [
    n,
    t,
    dashboardSnapshot.today.ayahsListened,
    dashboardSnapshot.today.ayahsRead,
    dashboardSnapshot.today.dhikrCount,
    dashboardSnapshot.today.pagesRead,
  ]);

  const heroMetrics = useMemo(() => ([
    { value: n(dashboardSnapshot.heroMetrics.currentStreak), label: t('more.metric.streak'), color: theme.surahHeader, icon: 'local-fire-department' as const },
    { value: n(dashboardSnapshot.heroMetrics.totalQuranMinutes), label: t('more.metric.minutes'), color: theme.bookmark, icon: 'schedule' as const },
    { value: n(dashboardSnapshot.heroMetrics.totalDhikrCount), label: t('more.metric.dhikr'), color: theme.tint, icon: 'auto-awesome' as const },
  ]), [
    n,
    t,
    dashboardSnapshot.heroMetrics.currentStreak,
    dashboardSnapshot.heroMetrics.totalDhikrCount,
    dashboardSnapshot.heroMetrics.totalQuranMinutes,
    theme.bookmark,
    theme.surahHeader,
    theme.tint,
  ]);

  const deferredSections = useMemo(() => {
    if (!showDeferredSections) {
      return [] as { key: string; data: DeferredSectionKey[] }[];
    }

    const items: DeferredSectionKey[] = ['progress'];
    if (upcomingCards.length > 0) {
      items.push('upcoming');
    }
    items.push('app', 'creatorMessage', 'creatorCompany');

    return [{ key: 'dashboard', data: items }];
  }, [showDeferredSections, upcomingCards.length]);

  const listHeader = useMemo(
    () => (
      <View pointerEvents="box-none">
        <LinearGradient
          colors={NAAT_GRADIENT[themeMode] || NAAT_GRADIENT.light}
          style={[styles.header, { paddingTop: insets.top + 12 }]}
          pointerEvents="none"
        >
          <NaatHeaderOrnament color={theme.bookmark} />
          <CenteredText style={styles.headerTitle}>{t('more.title')}</CenteredText>
          <CenteredText style={styles.headerSubtitle}>{t('more.subtitle')}</CenteredText>
          <View style={styles.headerMotif}>
            <View style={[styles.headerMotifDot, { backgroundColor: theme.bookmark }]} />
            <View style={[styles.headerMotifLine, { backgroundColor: theme.bookmark }]} />
            <MaterialIcons name="auto-awesome" size={16} color={theme.bookmark} />
            <View style={[styles.headerMotifLine, { backgroundColor: theme.bookmark }]} />
            <View style={[styles.headerMotifDot, { backgroundColor: theme.bookmark }]} />
          </View>
        </LinearGradient>

        <View style={[styles.heroCard, { backgroundColor: theme.card, borderColor: `${theme.bookmark}55`, shadowColor: theme.shadow }]}>
          <View style={[styles.heroTopAccent, { backgroundColor: theme.bookmark }]} />
          <View style={styles.heroChipRow}>
            <View style={[styles.heroChip, directionalRow, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
              <MaterialIcons name="today" size={16} color={theme.tint} />
              <CenteredText style={[styles.heroChipText, { color: theme.text }]}>{weekdayLabel}</CenteredText>
            </View>
            <View style={[styles.heroChip, directionalRow, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
              <MaterialIcons name="place" size={16} color={theme.tint} />
              <CenteredText style={[styles.heroChipText, { color: theme.text }]}>{locationLabel}</CenteredText>
            </View>
            <Pressable
              testID="ios-open-adhan-settings"
              accessibilityRole="button"
              onPress={() => router.push('/adhan-settings')}
              style={({ pressed }) => [
                styles.heroChip,
                directionalRow,
                { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder },
                pressed && styles.pressedChip,
              ]}
            >
              <MaterialIcons name="notifications-active" size={16} color={theme.bookmark} />
              <CenteredText style={[styles.heroChipText, { color: theme.text }]}>{scheduleModeLabel}</CenteredText>
            </Pressable>
          </View>

          <View style={[styles.heroDivider, { backgroundColor: `${theme.bookmark}40` }]} />
          <CenteredText style={[styles.heroLead, { color: theme.textSecondary }]}>{t('more.todayGlance')}</CenteredText>
          <CenteredText style={[styles.heroHijri, { color: theme.text }]}>
            {isTurkish
              ? formatTurkishMiladiDate(new Date(), String)
              : language === 'pashto'
                ? localizeDigits(formatHijriDate(truth.hijri, language), language)
                : formatHijriDate(truth.hijri, language)}
          </CenteredText>
          {isTurkish ? (
            <CenteredText style={[styles.heroDateLine, { color: theme.textSecondary }]}>
              {formatHijriDate(diyanetHijri, language)}
            </CenteredText>
          ) : (
            <CenteredText style={[styles.heroDateLine, { color: theme.textSecondary }]}>
              {formatAfghanSolarHijriDateWithPersianNumerals(truth.shamsi, language)}
            </CenteredText>
          )}
          {isTurkish ? null : (
            <CenteredText style={[styles.heroDateLine, { color: theme.textSecondary }]}>
              {formatGregorianDate(truth.gregorianDate, language, digits, prayer.location?.timezone)}
            </CenteredText>
          )}
        </View>

        {([
          { title: t('more.section.worship'), actions: worshipActions },
          { title: t('more.section.study'), actions: studyActions },
          { title: t('more.section.ask'), actions: questionActions },
        ]).map((group) => (
          <View key={group.title} style={styles.section}>
            <MoreSectionTitle title={group.title} />
            <View style={styles.quickGrid}>
              {chunkPairs(group.actions as HubAction[]).map((row) => (
                <View
                  key={row.map((item) => item.route).join('|')}
                  style={[styles.quickRow, row.length === 1 && styles.quickRowSingle]}
                >
                  {row.map((item) => (
                    <MoreHubTile
                      key={item.route}
                      icon={item.icon}
                      label={item.label}
                      subtitle={item.subtitle}
                      badgeCount={item.route === '/dua-request' ? unreadCount : 0}
                      testID={item.route === '/ahadith'
                        ? 'ios-open-ahadith'
                        : item.route === '/(tabs)/adhkar'
                          ? 'ios-open-adhkar'
                          : undefined}
                      onPress={() => router.push(item.route as any)}
                    />
                  ))}
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    ),
    [
      theme,
      themeMode,
      insets.top,
      weekdayLabel,
      locationLabel,
      scheduleModeLabel,
      truth.hijri,
      truth.shamsi,
      diyanetHijri,
      isTurkish,
      truth.gregorianDate,
      worshipActions,
      studyActions,
      questionActions,
      language,
      directionalRow,
      router,
      unreadCount,
      t,
      digits,
    ],
  );

  const renderDeferredSection = ({ item }: { item: DeferredSectionKey }) => {
    if (item === 'progress') {
      return (
        <View style={styles.section}>
          <MoreSectionTitle title={t('more.section.progress')} />
          <View style={styles.heroMetricsRow}>
            {heroMetrics.map((metric) => (
              <View
                key={metric.label}
                style={[styles.heroMetric, { backgroundColor: theme.card, borderColor: `${theme.bookmark}40`, shadowColor: theme.shadow }]}
              >
                <View style={[styles.heroMetricSeal, { backgroundColor: `${metric.color}16`, borderColor: `${metric.color}45` }]}>
                  <MaterialIcons name={metric.icon} size={19} color={metric.color} />
                </View>
                <CenteredText style={[styles.heroMetricValue, { color: metric.color }]}>
                  {metric.value}
                </CenteredText>
                <CenteredText style={[styles.heroMetricLabel, { color: theme.textSecondary }]}>{metric.label}</CenteredText>
              </View>
            ))}
          </View>
          <View style={styles.summaryGrid}>
            {summaryCards.map((card) => (
              <View
                key={card.label}
                style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: `${theme.bookmark}40`, shadowColor: theme.shadow }]}
              >
                <View style={[styles.summaryIconWrap, { backgroundColor: `${theme.tint}14`, borderColor: `${theme.bookmark}60` }]}>
                  <MaterialIcons name={card.icon as any} size={22} color={theme.tint} />
                </View>
                <CenteredText style={[styles.summaryValue, { color: theme.text }]}>{n(card.value)}</CenteredText>
                <CenteredText style={[styles.summaryLabel, { color: theme.textSecondary }]}>{card.label}</CenteredText>
              </View>
            ))}
          </View>
          <View style={[styles.todayCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            {todayRows.map((row, index) => (
              <View key={row.label}>
                {index > 0 && <View style={[styles.todayDivider, { backgroundColor: theme.divider }]} />}
                <View style={styles.todayRow}>
                  <View style={[styles.todayValuePill, { backgroundColor: `${theme.tint}14` }]}>
                    <CenteredText style={[styles.todayValue, { color: theme.tint }]}>{row.value}</CenteredText>
                  </View>
                  <CenteredText style={[styles.todayLabel, { color: theme.text }]}>{row.label}</CenteredText>
                </View>
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (item === 'upcoming') {
      return (
        <View style={styles.section}>
          <MoreSectionTitle title={t('more.section.upcoming')} />
          <View style={styles.upcomingList}>
            {upcomingCards.map((day) => {
              return (
                <View
                  key={day.key}
                  style={[styles.upcomingCard, { backgroundColor: theme.card, borderColor: `${day.badgeColor}59`, shadowColor: theme.shadow }]}
                >
                  <View style={styles.upcomingTextWrap}>
                    <CenteredText style={[styles.upcomingName, { color: theme.text }]}>{day.nameDari}</CenteredText>
                    <CenteredText style={[styles.upcomingDescription, { color: theme.textSecondary }]}>
                      {day.descriptionDari}
                    </CenteredText>
                    <CenteredText style={[styles.upcomingMeta, { color: theme.textSecondary }]}>
                      {day.dateLabel} • {day.weekdayLabel}
                    </CenteredText>
                  </View>
                  <View style={styles.upcomingBadgeWrap}>
                    {(day.isFasting || day.isEid) && (
                      <View style={[styles.upcomingIconSeal, { backgroundColor: `${theme.bookmark}16`, borderColor: `${theme.bookmark}50` }]}>
                        <MaterialIcons
                          name={day.isEid ? 'celebration' : 'restaurant'}
                          size={16}
                          color={day.isEid ? theme.bookmark : theme.tint}
                        />
                      </View>
                    )}
                    <View style={[styles.upcomingDateBadge, { backgroundColor: day.badgeColor }]}>
                      <CenteredText style={styles.upcomingDay} numberOfLines={1}>
                        {day.dateDay}
                      </CenteredText>
                      {day.dateMonth ? (
                        <CenteredText style={styles.upcomingMonth} numberOfLines={1}>
                          {day.dateMonth}
                        </CenteredText>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      );
    }

    if (item === 'app') {
      return (
        <View style={styles.section}>
          <MoreSectionTitle title={t('more.section.app')} />
          <View style={styles.secondaryList}>
            {appActions.map((action) => (
              <MoreHubRow
                key={action.route}
                icon={action.icon}
                label={action.label}
                subtitle={action.subtitle}
                testID={action.route === '/adhan-settings' ? 'ios-open-adhan-settings-secondary' : undefined}
                onPress={() => router.push(action.route as any)}
              />
            ))}
          </View>
        </View>
      );
    }

    if (item === 'creatorMessage') {
      return (
        <View style={styles.section}>
          <CreatorMessageCard />
        </View>
      );
    }

    return (
      <View style={styles.section}>
        <CreatorCompanyCard />
      </View>
    );
  };

  return (
    <SectionList
      testID="ios-more-ready"
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled={Platform.OS === 'android'}
      removeClippedSubviews={Platform.OS === 'android'}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={4}
      sections={deferredSections}
      keyExtractor={(item) => item}
      renderItem={renderDeferredSection}
      renderSectionHeader={() => null}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={listHeader}
      ListFooterComponent={<View style={styles.listFooterSpacing} />}
    >
    </SectionList>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 120,
  },
  listFooterSpacing: {
    height: 48,
  },
  header: {
    paddingBottom: 72,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: Typography.ui.body,
    color: 'rgba(255,255,255,0.88)',
    marginTop: Spacing.sm,
    lineHeight: 26,
  },
  headerMotif: {
    marginTop: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  headerMotifLine: {
    height: 1,
    width: 56,
    opacity: 0.85,
  },
  headerMotifDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  heroCard: {
    marginTop: -64,
    marginHorizontal: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    elevation: 5,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    overflow: 'hidden',
  },
  heroTopAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  heroDivider: {
    height: StyleSheet.hairlineWidth,
    marginTop: Spacing.lg,
    marginHorizontal: Spacing.md,
  },
  heroChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  heroChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  pressedChip: {
    opacity: 0.82,
  },
  heroChipText: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
  },
  heroLead: {
    marginTop: Spacing.lg,
    fontSize: Typography.ui.caption,
    fontWeight: '700',
  },
  heroHijri: {
    marginTop: Spacing.xs,
    fontSize: Typography.ui.title,
    fontWeight: '700',
  },
  heroDateLine: {
    marginTop: 4,
    fontSize: Typography.ui.body,
    lineHeight: 25,
  },
  heroMetricsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  heroMetric: {
    flex: 1,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  heroMetricSeal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  heroMetricValue: {
    fontSize: Typography.ui.heading,
    fontWeight: '700',
  },
  heroMetricLabel: {
    marginTop: 4,
    fontSize: Typography.ui.caption,
  },
  section: {
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.md,
  },
  quickGrid: {
    gap: Spacing.sm,
  },
  quickRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  quickRowSingle: {
    justifyContent: 'center',
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  summaryCard: {
    width: '48%',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  summaryIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  summaryValue: {
    fontSize: Typography.ui.heading,
    fontWeight: '700',
  },
  summaryLabel: {
    fontSize: Typography.ui.caption,
    marginTop: 4,
    lineHeight: 20,
  },
  todayCard: {
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  todayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  todayLabel: {
    flex: 1,
    fontSize: Typography.ui.body,
  },
  todayValuePill: {
    borderRadius: 999,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    minWidth: 52,
    alignItems: 'center',
  },
  todayValue: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
  todayDivider: {
    height: 1,
    marginHorizontal: Spacing.md,
  },
  upcomingList: {
    gap: Spacing.sm,
  },
  upcomingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  upcomingIconSeal: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingTextWrap: {
    flex: 1,
    alignItems: 'center',
  },
  upcomingName: {
    fontSize: Typography.ui.body,
    fontWeight: '700',
  },
  upcomingDescription: {
    fontSize: Typography.ui.caption,
    lineHeight: 22,
    marginTop: 4,
  },
  upcomingMeta: {
    fontSize: 11,
    marginTop: 6,
  },
  upcomingBadgeWrap: {
    alignItems: 'center',
    gap: 6,
  },
  upcomingDateBadge: {
    width: 48,
    minHeight: 52,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  upcomingDay: {
    fontSize: 17,
    fontWeight: '700',
    color: '#fff',
    lineHeight: 20,
  },
  upcomingMonth: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.95)',
    marginTop: 1,
    lineHeight: 12,
    textAlign: 'center',
  },
  secondaryList: {
    gap: Spacing.sm,
  },
});
