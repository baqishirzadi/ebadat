/**
 * Status Badge Component
 * Shows request status (Pending, Queued, Answered, Closed)
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import { RequestStatus, STATUS_INFO, isQueuedDuaRequest } from '@/types/dua';
import { Typography, Spacing, BorderRadius } from '@/constants/theme';
import CenteredText from '@/components/CenteredText';
import { useI18n } from '@/utils/i18n/useI18n';

interface StatusBadgeProps {
  status: RequestStatus;
  /** Local offline id — show queued instead of pending. */
  requestId?: string;
  queued?: boolean;
}

const QUEUED_COLOR = '#3B82F6';

export function StatusBadge({ status, requestId, queued }: StatusBadgeProps) {
  const { t } = useI18n();
  const showQueued =
    queued === true ||
    (status === 'pending' && !!requestId && isQueuedDuaRequest(requestId));

  if (showQueued) {
    return (
      <View
        style={[
          styles.badge,
          { backgroundColor: `${QUEUED_COLOR}20`, borderColor: QUEUED_COLOR },
        ]}
        accessibilityRole="text"
        accessibilityLabel={t('dua.status.queued')}
      >
        <CenteredText style={[styles.text, { color: QUEUED_COLOR }]}>
          {t('dua.status.queued')}
        </CenteredText>
      </View>
    );
  }

  const info = STATUS_INFO[status];
  const label =
    status === 'pending'
      ? t('dua.status.pending')
      : status === 'answered'
        ? t('dua.status.answered')
        : t('dua.status.closed');

  return (
    <View
      style={[styles.badge, { backgroundColor: `${info.color}20`, borderColor: info.color }]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <CenteredText style={[styles.text, { color: info.color }]}>
        {label}
      </CenteredText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  text: {
    fontSize: Typography.ui.caption,
    fontWeight: '600',
    fontFamily: 'Vazirmatn',
  },
});
