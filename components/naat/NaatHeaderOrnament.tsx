/**
 * NaatHeaderOrnament — quiet mehfil geometry behind the Naat header.
 *
 * Concentric rings, eight-point stars and a crescent drawn in one gold at
 * low opacity, so the header feels like the wall of a gathering place
 * without ever competing with the title. Purely decorative.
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

export function NaatHeaderOrnament({ color }: { color: string }) {
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      viewBox="0 0 360 240"
      preserveAspectRatio="xMidYMid slice"
      pointerEvents="none"
    >
      <Circle cx={180} cy={86} r={118} fill="none" stroke={color} strokeWidth={1} opacity={0.16} />
      <Circle cx={180} cy={86} r={88} fill="none" stroke={color} strokeWidth={1} opacity={0.12} />
      <Star8 cx={180} cy={86} size={104} color={color} opacity={0.22} />
      <Star8 cx={34} cy={38} size={30} color={color} opacity={0.35} />
      <Star8 cx={326} cy={38} size={30} color={color} opacity={0.35} />
      <Star8 cx={52} cy={196} size={22} color={color} opacity={0.28} />
      <Star8 cx={308} cy={196} size={22} color={color} opacity={0.28} />
      <Path
        d="M186 52a13 13 0 1 0 5 24 16.5 16.5 0 1 1-5-24Z"
        fill={color}
        opacity={0.5}
      />
      <Circle cx={96} cy={120} r={1.8} fill={color} opacity={0.55} />
      <Circle cx={264} cy={120} r={1.8} fill={color} opacity={0.55} />
      <Circle cx={128} cy={196} r={1.5} fill={color} opacity={0.4} />
      <Circle cx={232} cy={196} r={1.5} fill={color} opacity={0.4} />
    </Svg>
  );
}
