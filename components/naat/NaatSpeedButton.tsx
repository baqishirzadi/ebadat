import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import {
  formatNaatPlaybackRate,
  nextNaatPlaybackRate,
  type NaatPlaybackRate,
} from '@/context/NaatContext';
import { Typography } from '@/constants/theme';
import type { AppLanguage } from '@/types/quran';
import { tUi } from '@/utils/i18n/ui';

type Props = {
  rate: NaatPlaybackRate;
  onChange: (rate: NaatPlaybackRate) => void;
  language: AppLanguage;
  backgroundColor?: string;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function NaatSpeedButton({
  rate,
  onChange,
  language,
  backgroundColor = 'rgba(255,255,255,0.14)',
  textColor = '#ffffff',
  style,
  testID = 'naat-playback-speed',
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    scale.setValue(0.9);
    Animated.spring(scale, {
      toValue: 1,
      friction: 5,
      tension: 180,
      useNativeDriver: true,
    }).start();
  }, [rate, scale]);

  const handlePress = useCallback(() => {
    onChange(nextNaatPlaybackRate(rate));
  }, [onChange, rate]);

  const label = formatNaatPlaybackRate(rate);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={tUi('سرعت پخش نعت', language)}
      accessibilityValue={{ text: label }}
      onPress={handlePress}
      style={[styles.button, { backgroundColor }, style]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <RtlText
          align="center"
          wrap={false}
          numberOfLines={1}
          style={[styles.label, { color: textColor }]}
        >
          {label}
        </RtlText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 56,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: 'Vazirmatn',
    fontSize: Typography.ui.caption,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
