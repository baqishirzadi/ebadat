import { LinearGradient } from 'expo-linear-gradient';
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
  const viewportFill = theme.backgroundSecondary;
  const edgeClear = viewportFill.length === 7 ? `${viewportFill}00` : 'transparent';
  const edgeSolid = viewportFill;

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

  const renderNameRun = (runIndex: number, onLayout?: (event: LayoutChangeEvent) => void) => (
    <RtlView
      key={`run-${runIndex}`}
      onLayout={onLayout}
      style={styles.nameRun}
      accessible={false}
    >
      {supporters.map((supporter, index) => (
        <React.Fragment key={`${runIndex}-${supporter.id}`}>
          {index > 0 ? (
            <RtlText
              wrap={false}
              accessible={false}
              style={[styles.separator, { color: theme.tint }]}
            >
              ✦
            </RtlText>
          ) : null}
          <View
            style={[
              styles.chip,
              {
                backgroundColor: `${theme.tint}14`,
                borderColor: `${theme.tint}28`,
              },
            ]}
          >
            <RtlText
              wrap={false}
              accessible={false}
              numberOfLines={1}
              style={[styles.name, { color: theme.text }]}
            >
              {supporter.displayName}
            </RtlText>
          </View>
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
      style={[styles.viewport, { backgroundColor: viewportFill, borderColor: theme.cardBorder }]}
    >
      <Animated.View
        style={[
          styles.track,
          !shouldAnimate && styles.staticTrack,
          animatedStyle,
        ]}
      >
        {Array.from({ length: repeatCount }, (_, index) =>
          renderNameRun(index, index === 0 ? handleRunLayout : undefined),
        )}
      </Animated.View>

      {shouldAnimate ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={[edgeSolid, edgeClear]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.edgeFade, styles.edgeFadeStart]}
          />
          <LinearGradient
            pointerEvents="none"
            colors={[edgeClear, edgeSolid]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.edgeFade, styles.edgeFadeEnd]}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    width: '100%',
    borderWidth: 1,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    paddingVertical: Spacing.md,
    position: 'relative',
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
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  name: {
    fontFamily: 'Vazirmatn-Bold',
    fontSize: Typography.ui.body,
    lineHeight: 22,
  },
  separator: {
    fontSize: Typography.ui.caption,
    opacity: 0.7,
  },
  edgeFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 28,
  },
  edgeFadeStart: {
    left: 0,
  },
  edgeFadeEnd: {
    right: 0,
  },
});
