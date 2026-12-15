/**
 * Request Card Component
 * Displays a request in the list
 */

import React, { useState } from 'react';
import { View, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { DuaRequest, DUA_CATEGORIES, isQueuedDuaRequest } from '@/types/dua';
import { useApp } from '@/context/AppContext';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import { StatusBadge } from './StatusBadge';
import { UnreadCountBadge, UNREAD_BADGE_COLOR } from './UnreadCountBadge';
import CenteredText from '@/components/CenteredText';
import { formatGregorianDateCompact } from '@/utils/calendarDisplay';
import { toArabicNumerals } from '@/utils/numbers';
import { useI18n } from '@/utils/i18n/useI18n';
import { pickContent } from '@/utils/i18n/content';
import { forwardChevronName } from '@/utils/i18n/direction';

interface RequestCardProps {
  request: DuaRequest;
  onPress?: () => void;
  disableNavigation?: boolean;
  showArrow?: boolean;
  unread?: boolean;
  onRetry?: (request: DuaRequest) => Promise<void> | void;
}

export function RequestCard({
  request,
  onPress,
  disableNavigation,
  showArrow = true,
  unread = false,
  onRetry,
}: RequestCardProps) {
  const { theme } = useApp();
  const { t, language } = useI18n();
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);

  const category = DUA_CATEGORIES.find((c) => c.id === request.category);
  const categoryName = category
    ? pickContent(category, 'name', language)
    : t('dua.gender.unknown');
  const queued = isQueuedDuaRequest(request);

  const formatDate = (date: Date): string => {
    return formatGregorianDateCompact(
      date,
      language === 'english' || language === 'turkish' ? String : toArabicNumerals,
      language,
    );
  };

  const handlePress =
    onPress ??
    (disableNavigation
      ? undefined
      : () => router.push(`/dua-request/${request.id}`));

  const handleRetry = async () => {
    if (!onRetry || retrying) return;
    setRetrying(true);
    try {
      await onRetry(request);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={!handlePress}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: theme.card,
          borderColor: unread ? theme.tint : theme.cardBorder,
          borderWidth: unread ? 2 : 1,
        },
        pressed && handlePress && styles.pressed,
      ]}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <MaterialIcons
            name={category?.icon as any || 'help'}
            size={20}
            color={theme.tint}
          />
          <CenteredText style={[styles.category, { color: theme.textSecondary }]}>
            {categoryName}
          </CenteredText>
          <UnreadCountBadge
            count={unread ? 1 : 0}
            variant="inline"
            testID={`dua-request-${request.id}-unread`}
          />
        </View>
        <StatusBadge status={request.status} requestId={request.id} />
      </View>

      <CenteredText style={[styles.message, { color: theme.text }]} numberOfLines={2}>
        {request.message}
      </CenteredText>

      <View style={styles.footer}>
        <CenteredText style={[styles.date, { color: theme.textSecondary }]}>
          {formatDate(request.createdAt)}
        </CenteredText>
        {request.status === 'answered' && (
          <View style={styles.answeredIndicator}>
            <MaterialIcons
              name={unread ? 'mark-chat-unread' : 'check-circle'}
              size={16}
              color={unread ? UNREAD_BADGE_COLOR : '#10B981'}
            />
            <CenteredText style={[styles.answeredText, unread && styles.answeredTextUnread]}>
              {unread ? t('dua.reply.new') : t('dua.status.answered')}
            </CenteredText>
          </View>
        )}
        {queued && onRetry ? (
          <Pressable
            testID={`dua-retry-${request.id}`}
            accessibilityRole="button"
            accessibilityLabel={t('dua.list.retry')}
            onPress={(event) => {
              event.stopPropagation?.();
              void handleRetry();
            }}
            disabled={retrying}
            style={({ pressed }) => [
              styles.retryButton,
              {
                backgroundColor: `${theme.tint}15`,
                borderColor: theme.tint,
              },
              pressed && styles.pressed,
            ]}
          >
            {retrying ? (
              <ActivityIndicator size="small" color={theme.tint} />
            ) : (
              <>
                <MaterialIcons name="cloud-upload" size={16} color={theme.tint} />
                <CenteredText style={[styles.retryText, { color: theme.tint }]}>
                  {t('dua.list.retry')}
                </CenteredText>
              </>
            )}
          </Pressable>
        ) : null}
      </View>

      {showArrow && (
        <MaterialIcons
          name={forwardChevronName(language)}
          size={20}
          color={theme.icon}
          style={[styles.arrow, (language === 'english' || language === 'turkish') && styles.arrowEnglish]}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  pressed: {
    opacity: 0.8,
  },
  header: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    gap: Spacing.xs,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  category: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  message: {
    fontSize: Typography.ui.body,
    marginBottom: Spacing.sm,
    fontFamily: 'Vazirmatn',
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  date: {
    fontSize: Typography.ui.caption,
    fontFamily: 'Vazirmatn',
  },
  answeredIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  answeredText: {
    fontSize: Typography.ui.caption,
    color: '#10B981',
    fontFamily: 'Vazirmatn',
  },
  answeredTextUnread: {
    color: UNREAD_BADGE_COLOR,
    fontFamily: 'Vazirmatn-Bold',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  retryText: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
  arrow: {
    position: 'absolute',
    left: Spacing.md,
    top: '50%',
    marginTop: -10,
  },
  arrowEnglish: {
    left: undefined,
    right: Spacing.md,
  },
});
