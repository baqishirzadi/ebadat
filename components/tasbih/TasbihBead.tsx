/**
 * Transparent PNG bead / divider / sheikh — no frame, no drop shadow.
 */

import React, { memo } from 'react';
import { Image, type ImageSourcePropType, type StyleProp, type ImageStyle } from 'react-native';

export interface TasbihBeadProps {
  source: ImageSourcePropType;
  size: number;
  /** Non-square parts (sheikh, tassel) can pass height separately. */
  height?: number;
  style?: StyleProp<ImageStyle>;
}

export const TasbihBead = memo(function TasbihBead({
  source,
  size,
  height,
  style,
}: TasbihBeadProps) {
  return (
    <Image
      source={source}
      style={[{ width: size, height: height ?? size }, style]}
      resizeMode="contain"
    />
  );
});
