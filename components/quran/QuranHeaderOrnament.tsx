/**
 * QuranHeaderOrnament — manuscript geometry behind the Quran tab header.
 *
 * Eight-point stars, concentric rings and a crescent in the theme's gold,
 * kept faint so every theme gradient (green, night, sapphire, burgundy)
 * carries the same sacred weight. Purely decorative.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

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

export function QuranHeaderOrnament({ color }: { color: string }) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      viewBox="0 0 360 320"
      preserveAspectRatio="xMidYMid slice"
      pointerEvents="none"
    >
      <Circle cx={180} cy={92} r={126} fill="none" stroke={color} strokeWidth={1} opacity={0.15} />
      <Circle cx={180} cy={92} r={94} fill="none" stroke={color} strokeWidth={1} opacity={0.11} />
      <Star8 cx={180} cy={92} size={112} color={color} opacity={0.2} />
      <Star8 cx={36} cy={44} size={30} color={color} opacity={0.32} />
      <Star8 cx={324} cy={44} size={30} color={color} opacity={0.32} />
      <Star8 cx={50} cy={268} size={22} color={color} opacity={0.24} />
      <Star8 cx={310} cy={268} size={22} color={color} opacity={0.24} />
      <Path d="M186 56a13 13 0 1 0 5 24 16.5 16.5 0 1 1-5-24Z" fill={color} opacity={0.45} />
      <Circle cx={92} cy={150} r={1.8} fill={color} opacity={0.5} />
      <Circle cx={268} cy={150} r={1.8} fill={color} opacity={0.5} />
      <Circle cx={120} cy={252} r={1.5} fill={color} opacity={0.38} />
      <Circle cx={240} cy={252} r={1.5} fill={color} opacity={0.38} />
    </Svg>
  );
}
