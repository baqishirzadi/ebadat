/**
 * Soft Islamic geometric wash behind the bead strand (Muslim & Quran style).
 */

import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

export const TasbihPattern = memo(function TasbihPattern() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
        <G opacity={0.07} stroke="#5a6a7a" strokeWidth={1.2} fill="none">
          <Circle cx={200} cy={300} r={120} />
          <Circle cx={200} cy={300} r={90} />
          <Circle cx={200} cy={300} r={60} />
          <Path d="M200 180 L260 240 L200 300 L140 240 Z" />
          <Path d="M200 300 L260 360 L200 420 L140 360 Z" />
          <Path d="M140 240 L200 300 L140 360 L80 300 Z" />
          <Path d="M260 240 L320 300 L260 360 L200 300 Z" />
          <Circle cx={80} cy={120} r={40} />
          <Circle cx={320} cy={120} r={40} />
          <Circle cx={80} cy={480} r={40} />
          <Circle cx={320} cy={480} r={40} />
          <Path d="M200 80 L230 110 L200 140 L170 110 Z" />
          <Path d="M200 460 L230 490 L200 520 L170 490 Z" />
        </G>
      </Svg>
    </View>
  );
});
