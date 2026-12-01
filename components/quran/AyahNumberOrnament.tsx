/**
 * Pakistani-style ayah end: circle + Arabic-Indic digits.
 * Digits must never use Indopak — that face maps U+0661–9 to empty glyphs.
 */

import React, { memo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { toArabicNumerals } from '@/utils/numbers';

const DIGIT_FONT = 'Vazirmatn-Bold';

export function ayahNumberDigits(ayahNumber: number): string {
  return toArabicNumerals(ayahNumber);
}

/** Extract digit run from `﴿١٢﴾`, plain Arabic-Indic, or Latin (display string). */
export function extractAyahDigitString(raw: string): string {
  const match = raw.match(/[٠-٩۰-۹0-9]+/u);
  return match?.[0] ?? raw;
}

/** Diameter of the circle for a given body font size and digit count. */
export function ayahOrnamentDiameter(fontSize: number, digitCount: number): number {
  const count = Math.max(1, digitCount);
  return Math.max(
    18,
    Math.min(30, fontSize * (count >= 3 ? 0.98 : count === 2 ? 0.90 : 0.82)),
  );
}

export const AyahNumberOrnament = memo(function AyahNumberOrnament({
  digits,
  fontSize,
  color,
  highlight,
  onPress,
  style,
}: {
  digits: string;
  fontSize: number;
  color: string;
  highlight?: boolean;
  onPress?: () => void;
  style?: object;
}) {
  const count = Math.max(1, Array.from(digits).length);
  const diameter = ayahOrnamentDiameter(fontSize, count);
  const digitSize = Math.max(
    10,
    Math.round(diameter * (count >= 3 ? 0.42 : count === 2 ? 0.50 : 0.56)),
  );
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[
        styles.ayahOrnament,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          borderColor: color,
          borderWidth: StyleSheet.hairlineWidth * 2,
          backgroundColor: highlight ? 'rgba(184,230,204,0.55)' : 'rgba(255,255,255,0.96)',
        },
        style,
      ]}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          fontFamily: DIGIT_FONT,
          color,
          fontSize: digitSize,
          fontWeight: '700',
          lineHeight: digitSize + (Platform.OS === 'android' ? 1 : 0),
          textAlign: 'center',
          includeFontPadding: false,
          // Optical center inside the circle (Vazirmatn sits slightly high).
          ...(Platform.OS === 'ios' ? { marginTop: 0.5 } : null),
        }}
      >
        {digits}
      </Text>
    </Pressable>
  );
});

/**
 * Inline slot so the circle sits on the letter band of Indopak text
 * (not the tall pause line-box). Nest this inside Quran Text.
 */
export function AyahNumberOrnamentSlot({
  digits,
  fontSize,
  color,
  highlight,
  onPress,
}: {
  digits: string;
  fontSize: number;
  color: string;
  highlight?: boolean;
  onPress?: () => void;
}) {
  const count = Math.max(1, Array.from(digits).length);
  const diameter = ayahOrnamentDiameter(fontSize, count);
  return (
    <View
      style={{
        height: fontSize,
        width: diameter + 4,
        marginLeft: Math.round(fontSize * 0.1),
        justifyContent: 'center',
        alignItems: 'center',
        // Lift into letter bodies; Indopak line box is taller for pause marks.
        transform: [{ translateY: Platform.OS === 'ios' ? -1 : 0 }],
      }}
    >
      <AyahNumberOrnament
        digits={digits}
        fontSize={fontSize}
        color={color}
        highlight={highlight}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ayahOrnament: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
