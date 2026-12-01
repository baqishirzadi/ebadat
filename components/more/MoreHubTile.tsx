import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import CenteredText from '@/components/CenteredText';
import { UnreadCountBadge } from '@/components/dua/UnreadCountBadge';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { useI18n } from '@/utils/i18n/useI18n';

interface MoreHubTileProps {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  subtitle: string;
  testID?: string;
  badgeCount?: number;
  onPress: () => void;
}

export function MoreHubTile({
  icon,
  label,
  subtitle,
  testID,
  badgeCount = 0,
  onPress,
}: MoreHubTileProps) {
  const { theme } = useApp();
  const { isPashto } = useI18n();
  const subtitleLineHeight = isPashto ? 26 : 22;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: theme.card,
          borderColor: `${theme.bookmark}38`,
          shadowColor: theme.shadow,
        },
        pressed && styles.pressed,
      ]}
    >
      <CenteredText style={[styles.starWatermark, { color: theme.bookmark }]}>۞</CenteredText>
      <View style={[styles.sealOuter, { borderColor: `${theme.bookmark}70`, backgroundColor: `${theme.tint}0d` }]}>
        <View style={[styles.sealInner, { backgroundColor: `${theme.tint}18`, borderColor: `${theme.tint}30` }]}>
          <MaterialIcons name={icon} size={24} color={theme.tint} />
        </View>
        <UnreadCountBadge count={badgeCount} testID={testID ? `${testID}-badge` : undefined} />
      </View>
      <CenteredText style={[styles.label, { color: theme.text }]}>{label}</CenteredText>
      <CenteredText style={[styles.subtitle, { color: theme.textSecondary, lineHeight: subtitleLineHeight }]}>
        {subtitle}
      </CenteredText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: '48%',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 7,
    elevation: 3,
  },
  starWatermark: {
    position: 'absolute',
    top: -10,
    left: 4,
    fontSize: 42,
    fontFamily: 'Amiri',
    opacity: 0.12,
  },
  sealOuter: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  sealInner: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: Typography.ui.body,
    fontWeight: '700',
    fontFamily: 'Vazirmatn-Bold',
  },
  subtitle: {
    fontSize: Typography.ui.caption,
    marginTop: Spacing.xs,
    lineHeight: 22,
    fontFamily: 'Vazirmatn',
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
});
