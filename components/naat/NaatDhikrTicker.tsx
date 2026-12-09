import React, { useEffect, useState } from 'react';

import { AccessibilityInfo, StyleSheet } from 'react-native';
import { LocalizedText } from '@/components/ui/LocalizedText';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { getQuranFontFamily } from '@/hooks/useFonts';
import { Typography } from '@/constants/theme';

/**
 * Dhikrs heard in Afghan naat gatherings and Sunni mehfil dhikr: the kalima,
 * "Allah Hu", salawat, and the well-known tasbih phrases. They rotate only
 * while a naat is playing, so listening feels like sitting in the mehfil.
 */
const PHRASES = [
  'لا إله إلا الله',
  'الله هو الله هو',
  'يا نبي سلام عليك',
  'صلّى الله على محمد',
  'اللهم صلّ على سيدنا محمد',
  'سبحان الله وبحمده',
  'أستغفر الله العظيم',
  'لا حول ولا قوة إلا بالله',
  'حسبنا الله ونعم الوكيل',
  'يا حي يا قيوم',
  'الله الله الله الله',
  'هو هو هو هو',
];

type Props = {
  playing: boolean;
  color: string;
};

export function NaatDhikrTicker({ playing, color }: Props) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const opacity = useSharedValue(playing ? 1 : 0.55);
  const translateY = useSharedValue(0);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => setReduceMotion(false));
  }, []);

  useEffect(() => {
    if (!playing || reduceMotion) return;
    const timer = setInterval(() => {
      setPhraseIndex((current) => (current + 1) % PHRASES.length);
    }, 2200);
    return () => clearInterval(timer);
  }, [playing, reduceMotion]);

  useEffect(() => {
    if (!playing || reduceMotion) {
      opacity.value = withTiming(playing ? 0.8 : 0.45, { duration: 220 });
      translateY.value = withTiming(0, { duration: 220 });
      return;
    }

    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
        withTiming(0.64, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    translateY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        withTiming(4, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
  }, [opacity, playing, reduceMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.container, animatedStyle]}>
      <LocalizedText
        style={[styles.text, { color }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {PHRASES[phraseIndex]}
      </LocalizedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  text: {
    fontFamily: getQuranFontFamily('indopak'),
    fontSize: Typography.ui.body,
    lineHeight: 26,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
