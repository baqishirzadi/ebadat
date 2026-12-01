/**
 * TabHeaderDecor — the one shared decoration language for the green header
 * cards of the Quran, Jantari and Naat tabs.
 *
 * Two pieces only, identical on every card:
 * - TabHeaderOrnament: quiet Islamic geometry behind the card (two rings,
 *   one eight-point star, a crescent, two corner stars) in a single gold.
 * - TabHeaderMotif: dot — line — meaningful tab icon in a thin ring — line — dot.
 *
 * No text lives here, so the card always speaks the app's one language.
 * Purely decorative; never intercepts touches.
 */

import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Spacing } from '@/constants/theme';

function Star8({
  cx,
  cy,
  size,
  color,
  opacity,
}: {
  cx: number;
  cy: number;
  size: number;
  color: string;
  opacity: number;
}) {
  const half = size / 2;
  return (
    <G opacity={opacity}>
      <Rect
        x={cx - half}
        y={cy - half}
        width={size}
        height={size}
        rx={size * 0.18}
        fill="none"
        stroke={color}
        strokeWidth={1.1}
      />
      <Rect
        x={cx - half}
        y={cy - half}
        width={size}
        height={size}
        rx={size * 0.18}
        transform={`rotate(45 ${cx} ${cy})`}
        fill="none"
        stroke={color}
        strokeWidth={1.1}
      />
    </G>
  );
}

export function TabHeaderOrnament({ color }: { color: string }) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      viewBox="0 0 360 240"
      preserveAspectRatio="xMidYMid slice"
      pointerEvents="none"
    >
      <Circle cx={180} cy={86} r={118} fill="none" stroke={color} strokeWidth={1} opacity={0.15} />
      <Circle cx={180} cy={86} r={88} fill="none" stroke={color} strokeWidth={1} opacity={0.11} />
      <Star8 cx={180} cy={86} size={104} color={color} opacity={0.2} />
      <Star8 cx={34} cy={38} size={30} color={color} opacity={0.32} />
      <Star8 cx={326} cy={38} size={30} color={color} opacity={0.32} />
      <Path
        d="M186 52a13 13 0 1 0 5 24 16.5 16.5 0 1 1-5-24Z"
        fill={color}
        opacity={0.45}
      />
    </Svg>
  );
}

type MaterialIconName = React.ComponentProps<typeof MaterialIcons>['name'];

/**
 * The single motif row under every green-card title:
 * dot — line — tab icon in a thin gold ring — line — dot.
 * The icon is what gives the row meaning: book for Quran,
 * calendar for Jantari, music for Naat.
 */
export function TabHeaderMotif({ color, icon }: { color: string; icon: MaterialIconName }) {
  return (
    <View style={styles.motifRow} pointerEvents="none">
      <View style={[styles.motifDot, { backgroundColor: color }]} />
      <View style={[styles.motifLine, { backgroundColor: color }]} />
      <View style={[styles.motifSeal, { borderColor: `${color}80` }]}>
        <MaterialIcons name={icon} size={16} color={color} />
      </View>
      <View style={[styles.motifLine, { backgroundColor: color }]} />
      <View style={[styles.motifDot, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  motifRow: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  motifLine: {
    height: 1,
    width: 56,
    opacity: 0.8,
  },
  motifDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  motifSeal: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
