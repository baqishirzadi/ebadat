/**
 * Top stats card — progress ring, count/target, rounds, total, reset.
 */

import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';

import CenteredText from '@/components/CenteredText';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useI18n } from '@/utils/i18n/useI18n';

export interface TasbihStatsCardProps {
  position: number;
  length: number;
  rounds: number;
  total: number;
  accent: string;
  onReset: () => void;
}

export const TasbihStatsCard = memo(function TasbihStatsCard({
  position,
  length,
  rounds,
  total,
  accent,
  onReset,
}: TasbihStatsCardProps) {
  const { t, n } = useI18n();
  const size = 48;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = length > 0 ? Math.min(1, position / length) : 0;
  const offset = c * (1 - progress);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.ringWrap}>
          <Svg width={size} height={size}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke="#e8eef5"
              strokeWidth={stroke}
              fill="none"
            />
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={accent}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${c} ${c}`}
              strokeDashoffset={offset}
              strokeLinecap="round"
              rotation={-90}
              originX={size / 2}
              originY={size / 2}
            />
          </Svg>
        </View>

        <View style={styles.countBlock}>
          <View style={styles.countRow}>
            <CenteredText style={styles.countText}>{n(position)}</CenteredText>
            <CenteredText style={styles.ofText}>{` / ${n(length)}`}</CenteredText>
          </View>
          <View style={styles.metaRow}>
            <CenteredText style={styles.meta}>
              {t('tasbih.roundLabel')}: {n(rounds)}
            </CenteredText>
            <CenteredText style={styles.metaDot}>·</CenteredText>
            <CenteredText style={styles.meta}>
              {t('tasbih.totalLabel')}: {n(total)}
            </CenteredText>
          </View>
        </View>

        <Pressable
          onPress={onReset}
          style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('tasbih.reset')}
        >
          <MaterialIcons name="refresh" size={18} color="#64748b" />
          <CenteredText style={styles.resetLabel}>{t('tasbih.reset')}</CenteredText>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
    backgroundColor: '#ffffff',
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  ringWrap: {
    width: 48,
    height: 48,
  },
  countBlock: {
    flex: 1,
    alignItems: 'flex-start',
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  countText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'left',
  },
  ofText: {
    fontSize: 18,
    fontWeight: '500',
    color: '#94a3b8',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  meta: {
    fontSize: Typography.ui.caption,
    color: '#64748b',
    fontWeight: '500',
  },
  metaDot: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  resetBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: '#f1f5f9',
  },
  resetLabel: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.8,
  },
});
