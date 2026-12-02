/**
 * TabHeaderDecor — one quiet decoration language for the green header cards
 * of Quran, Jantari and Naat.
 *
 * No free-floating rings or clipped stars behind the title (those always
 * read as unfinished). The only ornament is a deliberate motif under the
 * title: line — tab icon — line. Same size and spacing on every card.
 */

import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';

/** Kept as a no-op so call sites stay stable; background clutter was removed. */
export function TabHeaderOrnament(_props: { color: string }) {
  return null;
}

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

/**
 * Quiet divider under every green-card title.
 * Icon is the only meaning: book / calendar / music.
 */
export function TabHeaderMotif({ color, icon }: { color: string; icon: MaterialIconName }) {
  return (
    <View style={styles.motifRow} pointerEvents="none">
      <View style={[styles.motifLine, { backgroundColor: color }]} />
      <MaterialIcons name={icon} size={18} color={color} />
      <View style={[styles.motifLine, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  motifRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  motifLine: {
    height: StyleSheet.hairlineWidth,
    width: 72,
    opacity: 0.7,
  },
});
