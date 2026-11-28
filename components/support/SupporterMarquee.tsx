import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { RtlText } from '@/components/ui/RtlText';
import { RtlView } from '@/components/ui/RtlView';
import { BorderRadius, Spacing, Typography, type ThemeColors } from '@/constants/theme';
import type { AppSupporter } from '@/utils/appSupporters';

interface SupporterMarqueeProps {
  supporters: AppSupporter[];
  title: string;
  theme: ThemeColors;
  testID?: string;
}

export function SupporterMarquee({ supporters, title, theme, testID }: SupporterMarqueeProps) {
  const reduceMotion = useReducedMotion();
  const [viewportWidth, setViewportWidth] = useState(0);
  const [runWidth, setRunWidth] = useState(0);
  const translateX = useSharedValue(0);
  const shouldAnimate = !reduceMotion && viewportWidth > 0 && runWidth > 0;
  const repeatCount = shouldAnimate ? Math.ceil(viewportWidth / runWidth) + 2 : 1;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  useEffect(() => {
    cancelAnimation(translateX);
    translateX.value = 0;
    if (!shouldAnimate) return;

    translateX.value = withRepeat(
      withTiming(-runWidth, {
        duration: Math.max(10000, runWidth * 28),
        easing: Easing.linear,
      }),
      -1,
      false,
    );

    return () => cancelAnimation(translateX);
  }, [runWidth, shouldAnimate, translateX]);

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    setViewportWidth(Math.round(event.nativeEvent.layout.width));
  };

  const handleRunLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    setRunWidth((current) => (current === nextWidth ? current : nextWidth));
  };

  const renderNameRun = (onLayout?: (event: LayoutChangeEvent) => void) => (
    <RtlView
      onLayout={onLayout}
      style={styles.nameRun}
      accessible={false}
    >
      {supporters.map((supporter, index) => (
        <React.Fragment key={supporter.id}>
          {index > 0 ? (
            <RtlText
              wrap={false}
              accessible={false}
              style={[styles.separator, { color: theme.bookmark }]}
            >
              ✦
            </RtlText>
          ) : null}
          <RtlText
            wrap={false}
            accessible={false}
            numberOfLines={1}
            style={[styles.name, { color: theme.text }]}
          >
            {supporter.displayName}
          </RtlText>
        </React.Fragment>
      ))}
    </RtlView>
  );

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${title}: ${supporters.map((supporter) => supporter.displayName).join(', ')}`}
      onLayout={handleViewportLayout}
      style={[styles.viewport, { backgroundColor: `${theme.tint}10`, borderColor: theme.cardBorder }]}
    >
      <Animated.View
        style={[
          styles.track,
          !shouldAnimate && styles.staticTrack,
          animatedStyle,
        ]}
      >
        {Array.from({ length: repeatCount }, (_, index) =>
          renderNameRun(index === 0 ? handleRunLayout : undefined),
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    width: '100%',
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    paddingVertical: Spacing.md,
  },
  track: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
  },
  staticTrack: {
    width: '100%',
    justifyContent: 'center',
  },
  nameRun: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 0,
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  name: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
  },
  separator: {
    fontSize: Typography.ui.caption,
  },
});
