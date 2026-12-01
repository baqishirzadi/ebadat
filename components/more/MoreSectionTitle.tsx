import React from 'react';
import { StyleSheet, View } from 'react-native';

import CenteredText from '@/components/CenteredText';
import { Spacing, Typography } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

interface MoreSectionTitleProps {
  title: string;
}

/** Section title as a small gold motif: line, dot, label, dot, line. */
export function MoreSectionTitle({ title }: MoreSectionTitleProps) {
  const { theme } = useApp();

  return (
    <View style={styles.row}>
      <View style={[styles.line, { backgroundColor: `${theme.bookmark}55` }]} />
      <View style={[styles.dot, { backgroundColor: theme.bookmark }]} />
      <CenteredText style={[styles.title, { color: theme.textSecondary }]}>
        {title}
      </CenteredText>
      <View style={[styles.dot, { backgroundColor: theme.bookmark }]} />
      <View style={[styles.line, { backgroundColor: `${theme.bookmark}55` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  line: {
    height: 1,
    width: 44,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  title: {
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
});
