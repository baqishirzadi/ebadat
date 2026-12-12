import React, { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useApp } from '@/context/AppContext';

const KAABA_SOURCE = require('@/assets/images/kaaba-marker.png');

interface QiblaDialProps {
  size: number;
  headingRotation: Animated.SharedValue<number>;
  qiblaBearing: number;
}

const CARDINALS_DARI = [
  { label: 'N', angle: 0, color: '#EF4444' },
  { label: 'E', angle: 90, color: undefined },
  { label: 'S', angle: 180, color: undefined },
  { label: 'W', angle: 270, color: undefined },
];
const CARDINALS_PASHTO = [
  { label: 'ش', angle: 0, color: '#EF4444' },
  { label: 'خ', angle: 90, color: undefined },
  { label: 'ج', angle: 180, color: undefined },
  { label: 'ل', angle: 270, color: undefined },
];

export const QiblaDial = memo(function QiblaDial({ size, headingRotation, qiblaBearing }: QiblaDialProps) {
  const { theme, state } = useApp();
  const cardinals = state.preferences.appLanguage === 'pashto' ? CARDINALS_PASHTO : CARDINALS_DARI;
  const radius = size / 2 - 10;
  const center = size / 2;
  const kaabaRadius = radius - 26;
  const kaabaBox = 30;
  const haloR = kaabaBox / 2 + 5;

  const dialStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${headingRotation.value}deg` }],
  }));

  // Kaaba stays upright on screen; only its position tracks the rose.
  // headingRotation is -heading, so angle = qiblaBearing - heading.
  const kaabaStyle = useAnimatedStyle(() => {
    const angleDeg = qiblaBearing + headingRotation.value;
    const rad = (angleDeg * Math.PI) / 180;
    const x = center + kaabaRadius * Math.sin(rad) - kaabaBox / 2;
    const y = center - kaabaRadius * Math.cos(rad) - kaabaBox / 2;
    return {
      transform: [{ translateX: x }, { translateY: y }],
    };
  });

  const ticks = Array.from({ length: 72 }).map((_, i) => {
    const angle = (i * 5 * Math.PI) / 180;
    const inner = i % 9 === 0 ? radius - 16 : radius - 9;
    const x1 = center + inner * Math.sin(angle);
    const y1 = center - inner * Math.cos(angle);
    const x2 = center + radius * Math.sin(angle);
    const y2 = center - radius * Math.cos(angle);
    return (
      <Line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={theme.accent}
        strokeWidth={i % 9 === 0 ? 2 : 1}
        opacity={i % 9 === 0 ? 1 : 0.45}
      />
    );
  });

  return (
    <View style={[styles.root, { width: size, height: size }]}>
      <View style={styles.topPointer} pointerEvents="none">
        <Svg width={24} height={20} viewBox="0 0 24 20">
          <Polygon points="12,0 24,20 0,20" fill={theme.tint} />
        </Svg>
      </View>

      {/* Rotating dial: circle, ticks, cardinals only */}
      <Animated.View style={[StyleSheet.absoluteFill, dialStyle]}>
        <Svg width={size} height={size}>
          <Circle cx={center} cy={center} r={radius} stroke={theme.cardBorder} strokeWidth={3} fill={theme.card} />
          {ticks}
          {cardinals.map((c) => {
            const a = (c.angle * Math.PI) / 180;
            return (
              <SvgText
                key={c.angle}
                x={center + (radius - 26) * Math.sin(a)}
                y={center - (radius - 26) * Math.cos(a) + 5}
                fill={c.color ?? theme.textSecondary}
                fontSize={c.angle === 0 ? 16 : 13}
                fontWeight="700"
                textAnchor="middle"
              >
                {c.label}
              </SvgText>
            );
          })}
        </Svg>
      </Animated.View>

      {/* Upright Kaaba marker — position synced to dial, image never tilts */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.kaabaWrap,
          {
            width: kaabaBox,
            height: kaabaBox,
          },
          kaabaStyle,
        ]}
      >
        <View
          style={[
            styles.kaabaHalo,
            {
              width: haloR * 2,
              height: haloR * 2,
              borderRadius: haloR,
              marginLeft: kaabaBox / 2 - haloR,
              marginTop: kaabaBox / 2 - haloR,
              backgroundColor: theme.background,
              borderColor: theme.tint,
            },
          ]}
        />
        <Image source={KAABA_SOURCE} style={styles.kaabaImage} resizeMode="contain" />
      </Animated.View>

      <View style={[styles.hub, { backgroundColor: theme.background, borderColor: theme.cardBorder }]}>
        <View style={[styles.hubDot, { backgroundColor: theme.tint }]} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    direction: 'ltr',
  },
  topPointer: {
    position: 'absolute',
    top: 0,
    left: '50%',
    marginLeft: -12,
    zIndex: 10,
  },
  kaabaWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 6,
  },
  kaabaHalo: {
    position: 'absolute',
    borderWidth: 2,
  },
  kaabaImage: {
    width: '100%',
    height: '100%',
  },
  hub: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 20,
    height: 20,
    marginLeft: -10,
    marginTop: -10,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  hubDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
