/**
 * Pakistani-style ayah end: circle + Arabic-Indic digits.
 * Digits must never use Indopak — that face maps U+0661–9 to empty glyphs.
 *
 * Inline use (translation/tafsir) MUST be Text-in-Text, not View-in-Text —
 * nested Views inside <Text> clip/misalign on iOS and look “broken”.
 * Standalone AyahNumberOrnament (Hifz mid-line) stays a View for press targets.
 */

import React, { memo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { toArabicNumerals } from '@/utils/numbers';

const DIGIT_FONT = 'Vazirmatn-Bold';
const DEFAULT_FILL = 'rgba(255,255,255,0.96)';
const HIGHLIGHT_FILL = 'rgba(184,230,204,0.55)';
/** Widest Arabic-Indic Quran numerals in Vazirmatn-Bold: ٣ (0.679), ٣٣ (1.357), ٢٣٣ (1.901). */
const MAX_ADVANCE_EM = { 1: 0.68, 2: 1.36, 3: 1.91 } as const;
const GLYPH_HEIGHT_EM = 0.7;

export function ayahNumberDigits(ayahNumber: number): string {
  return toArabicNumerals(ayahNumber);
}

/** Extract digit run from `﴿١٢﴾`, plain Arabic-Indic, or Latin (display string). */
export function extractAyahDigitString(raw: string): string {
  const match = raw.match(/[٠-٩۰-۹0-9]+/u);
  return match?.[0] ?? raw;
}

/** Diameter of the circle for a given body font size and digit count. */
export function ayahOrnamentDiameter(
  fontSize: number,
  digitCount: number,
  standalone = false,
): number {
  const count = Math.max(1, digitCount);
  if (standalone) {
    if (count >= 3) return Math.max(30, Math.min(44, Math.round(fontSize * 1.14)));
    if (count === 2) return Math.max(24, Math.round(fontSize * 0.88));
    return Math.max(22, Math.round(fontSize * 0.80));
  }
  const target = fontSize * (count >= 3 ? 0.92 : count === 2 ? 0.86 : 0.80);
  // Compact inline (Hifz) stays close to body size to avoid widening lines.
  return Math.max(20, Math.min(Math.round(fontSize * 1.05), Math.round(target)));
}

function digitFontSize(innerDiameter: number, count: number, standalone: boolean): number {
  const bucket = (count >= 3 ? 3 : count === 2 ? 2 : 1) as 1 | 2 | 3;
  const ratio = bucket === 3 ? 0.38 : bucket === 2 ? 0.46 : 0.56;
  const minSize = standalone ? 9 : 7;
  const sidePad = standalone ? 3 : 1.5;
  const maxAdvanceEm = MAX_ADVANCE_EM[bucket];
  const radius = innerDiameter / 2;

  // Clamp against the circle chord at the glyph corners so wide numerals never clip or ellipsize.
  let size = Math.max(minSize, Math.round(innerDiameter * ratio));
  while (size > minSize) {
    const halfHeight = (GLYPH_HEIGHT_EM * size) / 2;
    if (halfHeight < radius) {
      const chord = 2 * Math.sqrt(radius * radius - halfHeight * halfHeight);
      if (maxAdvanceEm * size + sidePad * 2 <= chord) {
        break;
      }
    }
    size -= 0.5;
  }
  return size;
}

export const AyahNumberOrnament = memo(function AyahNumberOrnament({
  digits,
  fontSize,
  color,
  fillColor,
  highlight,
  standalone = false,
  onPress,
  style,
}: {
  digits: string;
  fontSize: number;
  color: string;
  /** Circle fill; defaults to near-white. Pass surface color on dark pages. */
  fillColor?: string;
  highlight?: boolean;
  /** Larger circle with extra breathing room for standalone rows (translation/tafsir). */
  standalone?: boolean;
  onPress?: () => void;
  style?: object;
}) {
  const count = Math.max(1, Array.from(digits).length);
  const diameter = ayahOrnamentDiameter(fontSize, count, standalone);
  const borderWidth = Math.max(1.25, StyleSheet.hairlineWidth * 2.5);
  const innerDiameter = diameter - borderWidth * 2;
  const digitSize = digitFontSize(innerDiameter, count, standalone);

  const circleStyle = [
    styles.ayahOrnament,
    {
      width: diameter,
      height: diameter,
      borderRadius: diameter / 2,
      borderColor: color,
      borderWidth,
      backgroundColor: highlight ? HIGHLIGHT_FILL : (fillColor ?? DEFAULT_FILL),
    },
    style,
  ];

  const digitNode = (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      ellipsizeMode="clip"
      style={{
        width: innerDiameter,
        height: innerDiameter,
        fontFamily: DIGIT_FONT,
        color,
        fontSize: digitSize,
        // Don't set fontWeight with *-Bold faces — iOS synthesizes a second
        // weight and throws the glyph metrics off-center.
        // Matching lineHeight to the inner disc height centers a single line on iOS.
        lineHeight: innerDiameter,
        textAlign: 'center',
        includeFontPadding: false,
        writingDirection: 'ltr',
        ...(Platform.OS === 'android' ? { textAlignVertical: 'center' as const } : null),
      }}
    >
      {digits}
    </Text>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={circleStyle}>
        {digitNode}
      </Pressable>
    );
  }

  return <View style={circleStyle}>{digitNode}</View>;
});

/**
 * Standalone slot wrapper (not for nesting inside <Text>).
 * Translation/tafsir place AyahNumberOrnament via onTextLayout instead.
 */
export function AyahNumberOrnamentSlot({
  digits,
  fontSize,
  color,
  fillColor,
  highlight,
  standalone,
  onPress,
}: {
  digits: string;
  fontSize: number;
  color: string;
  fillColor?: string;
  highlight?: boolean;
  standalone?: boolean;
  onPress?: () => void;
}) {
  return (
    <AyahNumberOrnament
      digits={digits}
      fontSize={fontSize}
      color={color}
      fillColor={fillColor}
      highlight={highlight}
      standalone={standalone}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  ayahOrnament: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
