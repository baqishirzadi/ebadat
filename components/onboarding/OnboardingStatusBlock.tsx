import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

type StatusTone = 'tint' | 'warning' | 'muted';

interface OnboardingStatusBlockProps {
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  tone?: Exclude<StatusTone, 'muted'>;
  status?: string;
  statusTone?: StatusTone;
  hint?: string;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function OnboardingStatusBlock({
  icon,
  tone = 'tint',
  status,
  statusTone,
  hint,
  children,
  style,
}: OnboardingStatusBlockProps) {
  const { theme } = useApp();
  const accent = tone === 'warning' ? theme.warning : theme.tint;
  const resolvedStatusTone = statusTone ?? tone;
  const statusColor =
    resolvedStatusTone === 'warning'
      ? theme.warning
      : resolvedStatusTone === 'tint'
        ? theme.tint
        : theme.textSecondary;

  return (
    <RtlView style={[styles.content, style]}>
      <View style={[styles.iconCircle, { backgroundColor: `${accent}18` }]}>
        <MaterialIcons name={icon} size={36} color={accent} />
      </View>
      {status ? (
        <RtlText align="center" style={[styles.status, { color: statusColor }]}>
          {status}
        </RtlText>
      ) : null}
      {hint ? (
        <RtlText align="center" style={[styles.hint, { color: theme.textSecondary }]}>
          {hint}
        </RtlText>
      ) : null}
      {children}
    </RtlView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    width: '100%',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
    lineHeight: 26,
  },
  hint: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 22,
  },
});
