/**
 * Vertical in-hand tasbih with عدسک every 11, کرکوش at the cord end,
 * and jump-free one-bead pull (Daana / gettasbih style).
 */

import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Dimensions, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

import { TasbihBead } from '@/components/tasbih/TasbihBead';
import {
  buildPhysicalStrand,
  physicalIndexOfBead,
  type TasbihLength,
  type TasbihSet,
} from '@/data/tasbih';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const VISIBLE = 7;
const SPRING = { damping: 20, stiffness: 280, mass: 0.65 };

export interface TasbihStrandProps {
  set: TasbihSet;
  length: TasbihLength;
  count: number;
  width?: number;
  height?: number;
  onAdvance: () => void;
  onUndo: () => void;
}

function forwardPhysicalSteps(
  fromCount: number,
  toCount: number,
  strandLen: number,
): number {
  const from = physicalIndexOfBead(fromCount);
  const to = physicalIndexOfBead(toCount);
  return (to - from + strandLen) % strandLen || strandLen;
}

export const TasbihStrand = memo(function TasbihStrand({
  set,
  length,
  count,
  width = Math.min(SCREEN_WIDTH - 24, 380),
  height = 440,
  onAdvance,
  onUndo,
}: TasbihStrandProps) {
  const drag = useSharedValue(0);
  const sway = useSharedValue(0);
  const lockingRef = useRef(false);
  const pendingResetRef = useRef(false);
  /** Distance (px) of the in-flight spring; used to zero without jump. */
  const pendingStepRef = useRef(0);

  const beadSize = Math.min(56, width * 0.15);
  const gap = beadSize * 1.0;
  const threshold = gap * 0.45;
  const centerX = width / 2;
  // Leave clear space under the strand for کرکوش (sheikh + tassel).
  const focusY = height * 0.38;

  const strand = useMemo(() => buildPhysicalStrand(length), [length]);

  /** Next counting bead under the thumb. */
  const focusCountIndex = count % length;
  const focusPhysical = physicalIndexOfBead(focusCountIndex);

  const advanceSteps = forwardPhysicalSteps(
    focusCountIndex,
    (focusCountIndex + 1) % length,
    strand.length,
  );
  const undoSteps =
    count > 0
      ? forwardPhysicalSteps(
          (focusCountIndex - 1 + length) % length,
          focusCountIndex,
          strand.length,
        )
      : 1;

  const slots = useMemo(() => {
    const half = Math.floor(VISIBLE / 2);
    return Array.from({ length: VISIBLE }, (_, i) => {
      const offset = i - half;
      const physical = (focusPhysical + offset + strand.length * 8) % strand.length;
      const item = strand[physical];
      return { key: `${physical}-${offset}-${count}`, offset, physical, item };
    });
  }, [count, focusPhysical, strand]);

  useEffect(() => {
    if (pendingResetRef.current) {
      drag.value = 0;
      pendingResetRef.current = false;
      pendingStepRef.current = 0;
    } else {
      drag.value = 0;
    }
    lockingRef.current = false;
  }, [count, drag]);

  const fireAdvance = useCallback(() => {
    pendingResetRef.current = true;
    lockingRef.current = false;
    onAdvance();
  }, [onAdvance]);

  const fireUndo = useCallback(() => {
    pendingResetRef.current = true;
    lockingRef.current = false;
    onUndo();
  }, [onUndo]);

  const snapBack = useCallback(() => {
    drag.value = withSpring(0, SPRING);
    sway.value = withSpring(0, SPRING);
    lockingRef.current = false;
  }, [drag, sway]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > 4 && Math.abs(g.dy) >= Math.abs(g.dx) * 0.55,
        onPanResponderGrant: () => {
          lockingRef.current = false;
        },
        onPanResponderMove: (_, g) => {
          if (lockingRef.current) return;
          const max = gap * Math.max(advanceSteps, 1.15);
          drag.value = Math.max(-gap * Math.max(undoSteps, 1.15), Math.min(max, g.dy));
          sway.value = Math.max(-10, Math.min(10, g.dx * 0.15 + g.dy * 0.04));
        },
        onPanResponderRelease: (_, g) => {
          if (lockingRef.current) return;
          const dy = g.dy;
          const advanceDist = gap * advanceSteps;
          const undoDist = gap * undoSteps;
          if (dy >= threshold) {
            lockingRef.current = true;
            pendingStepRef.current = advanceDist;
            drag.value = withSpring(advanceDist, SPRING, (finished) => {
              if (finished) runOnJS(fireAdvance)();
            });
            sway.value = withSpring(0, SPRING);
            return;
          }
          if (dy <= -threshold && count > 0) {
            lockingRef.current = true;
            pendingStepRef.current = -undoDist;
            drag.value = withSpring(-undoDist, SPRING, (finished) => {
              if (finished) runOnJS(fireUndo)();
            });
            sway.value = withSpring(0, SPRING);
            return;
          }
          snapBack();
        },
        onPanResponderTerminate: () => {
          snapBack();
        },
      }),
    [
      advanceSteps,
      count,
      drag,
      fireAdvance,
      fireUndo,
      gap,
      snapBack,
      sway,
      threshold,
      undoSteps,
    ],
  );

  const beadsStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: drag.value }],
  }));

  const korkushStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: drag.value * 0.35 },
      { rotate: `${sway.value * 0.6}deg` },
    ],
  }));

  const cordTop = Math.max(4, focusY - (VISIBLE / 2) * gap - beadSize * 0.4);
  const korkushTop = focusY + (VISIBLE / 2) * gap - beadSize * 0.15;
  const cordBottom = Math.min(height - 4, korkushTop + beadSize * 2.4);

  return (
    <View style={[styles.wrap, { width, height }]} {...panResponder.panHandlers}>
      <Pressable
        testID="ios-counter-tap-area"
        onPress={() => {
          if (lockingRef.current) return;
          lockingRef.current = true;
          const advanceDist = gap * advanceSteps;
          pendingStepRef.current = advanceDist;
          drag.value = withSpring(advanceDist, SPRING, (finished) => {
            if (finished) runOnJS(fireAdvance)();
          });
        }}
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel="tasbih"
      >
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Line
            x1={centerX}
            y1={cordTop}
            x2={centerX}
            y2={cordBottom}
            stroke="#2c2c34"
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.4}
          />
        </Svg>

        <Animated.View style={[StyleSheet.absoluteFill, beadsStyle]} pointerEvents="none">
          {slots.map((slot) => {
            const y = focusY + slot.offset * gap;
            const isFocus = slot.offset === 0;
            const item = slot.item;

            if (item.kind === 'divider') {
              const size =
                item.dividerSize === 'large' ? beadSize * 1.05 : beadSize * 0.78;
              return (
                <View
                  key={slot.key}
                  style={[
                    styles.bead,
                    {
                      left: centerX - size / 2,
                      top: y - size / 2,
                      width: size,
                      height: size,
                      zIndex: isFocus ? 20 : 10 - Math.abs(slot.offset),
                      opacity: isFocus ? 1 : 0.9,
                    },
                  ]}
                >
                  <TasbihBead source={set.divider} size={size} />
                </View>
              );
            }

            const countIndex = item.countIndex ?? 0;
            const material = set.materialAt(countIndex);
            const size = isFocus ? beadSize * 1.06 : beadSize;
            return (
              <View
                key={slot.key}
                style={[
                  styles.bead,
                  {
                    left: centerX - size / 2,
                    top: y - size / 2,
                    width: size,
                    height: size,
                    zIndex: isFocus ? 20 : 10 - Math.abs(slot.offset),
                    opacity: isFocus ? 1 : 0.9,
                  },
                ]}
              >
                <TasbihBead source={material.image} size={size} />
              </View>
            );
          })}
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.korkush,
            {
              left: centerX - beadSize * 0.55,
              top: korkushTop,
              width: beadSize * 1.1,
            },
            korkushStyle,
          ]}
        >
          <TasbihBead source={set.sheikh} size={beadSize * 0.72} height={beadSize * 1.15} />
          <TasbihBead
            source={set.tassel}
            size={beadSize * 1.05}
            height={beadSize * 1.55}
            style={styles.tassel}
          />
        </Animated.View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
  },
  bead: {
    position: 'absolute',
  },
  korkush: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 5,
  },
  tassel: {
    marginTop: -6,
  },
});
