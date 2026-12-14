import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { RECITER_PORTRAITS } from '@/utils/quranReciterPortraits';
import type { ReciterKey } from '@/utils/quranAudio';

type ReciterPortraitProps = {
  reciter: ReciterKey;
  size: number;
  borderColor?: string;
};

export function ReciterPortrait({ reciter, size, borderColor }: ReciterPortraitProps) {
  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: borderColor ?? 'transparent',
        },
      ]}
    >
      <Image
        source={RECITER_PORTRAITS[reciter]}
        style={{ width: size, height: size }}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#ddd',
  },
});
