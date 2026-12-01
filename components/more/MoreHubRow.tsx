import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import CenteredText from '@/components/CenteredText';
import { UnreadCountBadge } from '@/components/dua/UnreadCountBadge';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useI18n } from '@/utils/i18n/useI18n';
import { forwardChevronName, rowStyle } from '@/utils/i18n/direction';

interface MoreHubRowProps {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  subtitle: string;
  testID?: string;
  badgeCount?: number;
  onPress: () => void;
}

export function MoreHubRow({ icon, label, subtitle, testID, badgeCount = 0, onPress }: MoreHubRowProps) {
  const { theme } = useApp();
  const { language } = useI18n();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        rowStyle(language),
        {
          backgroundColor: theme.card,
          borderColor: `${theme.bookmark}38`,
          shadowColor: theme.shadow,
        },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.sealOuter, { borderColor: `${theme.bookmark}70`, backgroundColor: `${theme.tint}0d` }]}>
        <View style={[styles.sealInner, { backgroundColor: `${theme.tint}18`, borderColor: `${theme.tint}30` }]}>
          <MaterialIcons name={icon} size={21} color={theme.tint} />
        </View>
        <UnreadCountBadge count={badgeCount} testID={testID ? `${testID}-badge` : undefined} />
      </View>
      <View style={styles.textWrap}>
        <CenteredText style={[styles.label, { color: theme.text }]}>{label}</CenteredText>
        <CenteredText style={[styles.subtitle, { color: theme.textSecondary }]}>{subtitle}</CenteredText>
      </View>
      <View style={[styles.chevronSeal, { backgroundColor: `${theme.bookmark}16`, borderColor: `${theme.bookmark}45` }]}>
        <MaterialIcons name={forwardChevronName(language)} size={18} color={theme.bookmark} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  textWrap: {
    flex: 1,
    alignItems: 'center',
  },
  label: {
    fontSize: Typography.ui.body,
    fontWeight: '700',
    fontFamily: 'Vazirmatn-Bold',
  },
  subtitle: {
    fontSize: Typography.ui.caption,
    marginTop: 4,
    lineHeight: 20,
    fontFamily: 'Vazirmatn',
  },
  sealOuter: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealInner: {
    width: 41,
    height: 41,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronSeal: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
});
