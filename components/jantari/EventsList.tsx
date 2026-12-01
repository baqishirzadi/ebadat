import React, { useEffect, useState } from 'react';
import { ActivityIndicator, InteractionManager, StyleSheet, View } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useTodayCalendar } from '@/hooks/useTodayCalendar';
import {
  formatEventDateLabel,
  getEventCategoryColor,
  getUpcomingEvents,
  type CalendarEvent,
} from '@/utils/calendarEvents';
import { debugLog } from '@/utils/debugLog';
import { pickContent } from '@/utils/i18n/content';
import { useI18n } from '@/utils/i18n/useI18n';
import { formatNumber } from '@/utils/numbers';

type EventRow = CalendarEvent & { color: string; dateLabel: string; daysLeft: number };

function daysUntil(target: Date): number {
  const now = new Date();
  return Math.max(0, Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
}

export function EventsList() {
  const { theme, state } = useApp();
  const language = state.preferences.appLanguage;
  const { t } = useI18n();
  const truth = useTodayCalendar();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const mountAt = Date.now();

    // #region agent log
    debugLog({
      location: 'EventsList.tsx:mount',
      message: 'EventsList mounted',
      data: { mountAt },
      hypothesisId: 'A',
    });
    // #endregion

    const task = InteractionManager.runAfterInteractions(() => {
      const start = Date.now();
      const rows = getUpcomingEvents(truth.gregorianDate, 5)
        .filter((event) => language !== 'turkish' || event.category !== 'afghan')
        .map((event) => ({
        ...event,
        color: getEventCategoryColor(event.category, theme),
        dateLabel: formatEventDateLabel(event, language),
        daysLeft: daysUntil(event.gregorianDate),
      }));

      // #region agent log
      debugLog({
        location: 'EventsList.tsx:computed',
        message: 'events computed',
        data: {
          count: rows.length,
          computeMs: Date.now() - start,
          sinceMountMs: Date.now() - mountAt,
        },
        hypothesisId: 'A',
        runId: 'post-fix',
      });
      // #endregion

      if (!cancelled) {
        setEvents(rows);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [language, theme, truth.gregorianDate, truth.hijri.year, truth.hijri.month, truth.hijri.day]);

  if (loading) {
    return (
      <RtlView style={[styles.wrapper, styles.loadingWrap, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <ActivityIndicator size="small" color={theme.tint} />
      </RtlView>
    );
  }

  if (events.length === 0) return null;

  return (
    <RtlView style={[styles.wrapper, { backgroundColor: theme.card, borderColor: `${theme.bookmark}40`, shadowColor: theme.shadow }]}>
      {events.map((event, index) => (
        <RtlView key={event.id} style={styles.timelineRow}>
          <View style={styles.rail}>
            <View style={[styles.seal, { borderColor: `${event.color}80`, backgroundColor: `${event.color}16` }]}>
              <View style={[styles.dot, { backgroundColor: event.color }]} />
            </View>
            {index < events.length - 1 ? (
              <View style={[styles.railLine, { backgroundColor: `${theme.bookmark}40` }]} />
            ) : null}
          </View>
          <RtlView
            style={[styles.card, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}
          >
            <RtlView style={styles.cardHead}>
              <RtlText align="right" style={[styles.eventTitle, { color: theme.text }]}>
                {pickContent(event, 'title', language)}
              </RtlText>
              <View style={[styles.daysPill, { backgroundColor: `${theme.tint}14` }]}>
                <RtlText align="center" wrap={false} style={[styles.daysPillText, { color: theme.tint }]}>
                  {formatNumber(event.daysLeft, language)} {t('calendar.countdown.days')}
                </RtlText>
              </View>
            </RtlView>
            <RtlText align="right" style={[styles.dateLabel, { color: theme.tint }]}>
              {event.dateLabel}
            </RtlText>
            <RtlText align="right" style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={2}>
              {pickContent(event, 'description', language)}
            </RtlText>
          </RtlView>
        </RtlView>
      ))}
    </RtlView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  loadingWrap: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rail: {
    alignItems: 'center',
    width: 38,
  },
  seal: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railLine: {
    flex: 1,
    width: 1.5,
    marginTop: 4,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  card: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: 3,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  daysPill: {
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    flexShrink: 0,
  },
  daysPillText: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: 11,
  },
  eventTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  dateLabel: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.caption,
  },
  subtitle: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 20,
  },
});
