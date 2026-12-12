/**
 * Circular set swatches + 33 / 99 / 1000 chips.
 */

import React, { memo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import CenteredText from '@/components/CenteredText';
import {
  TASBIH_LENGTHS,
  TASBIH_SETS,
  type TasbihLength,
  type TasbihSetId,
} from '@/data/tasbih';
import { BorderRadius, Spacing, Typography } from '@/constants/theme';
import { useI18n } from '@/utils/i18n/useI18n';

export interface TasbihShelfProps {
  setId: TasbihSetId;
  length: TasbihLength;
  accent: string;
  onSelectSet: (id: TasbihSetId) => void;
  onSelectLength: (length: TasbihLength) => void;
}

const SWATCH = 48;

export const TasbihShelf = memo(function TasbihShelf({
  setId,
  length,
  accent,
  onSelectSet,
  onSelectLength,
}: TasbihShelfProps) {
  const { t, n } = useI18n();

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.swatchRow}
      >
        {TASBIH_SETS.map((set) => {
          const active = set.id === setId;
          return (
            <Pressable
              key={set.id}
              onPress={() => onSelectSet(set.id)}
              style={({ pressed }) => [
                styles.swatchHit,
                active && { borderColor: accent, borderWidth: 2 },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(set.nameKey)}
            >
              <Image source={set.preview} style={styles.swatchImage} resizeMode="contain" />
              {set.metal === 'gold' ? <View style={styles.goldDot} /> : null}
              {set.id.startsWith('mix_') ? <View style={[styles.mixDot, { backgroundColor: set.accent }]} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.lengthRow}>
        {TASBIH_LENGTHS.map((value) => {
          const active = value === length;
          return (
            <Pressable
              key={value}
              onPress={() => onSelectLength(value)}
              style={({ pressed }) => [
                styles.lengthChip,
                {
                  backgroundColor: active ? accent : '#ffffff',
                  borderColor: active ? accent : 'rgba(0,0,0,0.08)',
                },
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <CenteredText style={[styles.lengthText, { color: active ? '#fff' : '#334155' }]}>
                {n(value)}
              </CenteredText>
              <CenteredText
                style={[
                  styles.lengthHint,
                  { color: active ? 'rgba(255,255,255,0.85)' : '#94a3b8' },
                ]}
              >
                {t('tasbih.beads')}
              </CenteredText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  swatchRow: {
    gap: 14,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
  },
  swatchHit: {
    width: SWATCH + 8,
    height: SWATCH + 8,
    borderRadius: (SWATCH + 8) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchImage: {
    width: SWATCH,
    height: SWATCH,
  },
  goldDot: {
    position: 'absolute',
    right: 2,
    top: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#d4a84b',
    borderWidth: 1,
    borderColor: '#fff',
  },
  mixDot: {
    position: 'absolute',
    left: 2,
    bottom: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#fff',
  },
  lengthRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  lengthChip: {
    flex: 1,
    maxWidth: 110,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  lengthText: {
    fontSize: Typography.ui.subtitle,
    fontWeight: '700',
  },
  lengthHint: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 1,
  },
  pressed: {
    opacity: 0.85,
  },
});
