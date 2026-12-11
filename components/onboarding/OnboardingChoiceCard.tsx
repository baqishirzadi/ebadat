import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp, useAppLanguage } from '@/context/AppContext';
import { directionStyle } from '@/utils/i18n/direction';

interface OnboardingChoiceCardProps {
  selected: boolean;
  onPress: () => void;
  testID?: string;
  /** Primary label node (supports custom fonts for language rows). */
  label: React.ReactNode;
  /** Optional secondary line under the label (e.g. Asr note). */
  note?: string;
  /** Optional badge next to the label (e.g. recommended). */
  badge?: string;
  /** Compact rows for sheets / denser lists. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function OnboardingChoiceCard({
  selected,
  onPress,
  testID,
  label,
  note,
  badge,
  compact = false,
  style,
}: OnboardingChoiceCardProps) {
  const { theme } = useApp();
  const language = useAppLanguage();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      testID={testID}
      style={[
        styles.card,
        directionStyle(language),
        compact ? styles.cardCompact : styles.cardSetup,
        {
          backgroundColor: selected ? `${theme.tint}14` : theme.card,
          borderColor: selected ? theme.tint : theme.cardBorder,
        },
        style,
      ]}
    >
      <RtlView style={styles.body}>
        <RtlView style={styles.nameRow}>
          {typeof label === 'string' ? (
            <RtlText
              align="right"
              wrap={!compact}
              style={[styles.label, { color: selected ? theme.tint : theme.text }]}
            >
              {label}
            </RtlText>
          ) : (
            label
          )}
          {badge ? (
            compact ? (
              <RtlText align="right" wrap={false} style={[styles.badge, { color: theme.textSecondary }]}>
                {badge}
              </RtlText>
            ) : (
              <View style={[styles.recommendPill, { backgroundColor: `${theme.tint}18` }]}>
                <RtlText align="center" wrap={false} style={[styles.recommendPillText, { color: theme.tint }]}>
                  {badge}
                </RtlText>
              </View>
            )
          ) : null}
        </RtlView>
        {note ? (
          <RtlText align="right" style={[styles.note, { color: theme.textSecondary }]}>
            {note}
          </RtlText>
        ) : null}
      </RtlView>
      {selected ? (
        <View style={[styles.check, { backgroundColor: theme.tint }]}>
          <MaterialIcons name="check" size={16} color={theme.onTint} />
        </View>
      ) : (
        <View style={[styles.checkPlaceholder, { borderColor: theme.cardBorder }]} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 2,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  cardSetup: {
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.md,
    minHeight: 64,
  },
  cardCompact: {
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.sm,
    minHeight: 52,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 4,
    alignItems: 'stretch',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    alignSelf: 'stretch',
  },
  label: {
    flexGrow: 1,
    flexShrink: 1,
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  note: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    lineHeight: 20,
  },
  recommendPill: {
    borderRadius: BorderRadius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  recommendPillText: {
    fontFamily: 'Vazirmatn',
    fontSize: 11,
  },
  badge: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkPlaceholder: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
});
