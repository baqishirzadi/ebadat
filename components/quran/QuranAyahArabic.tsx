/**
 * Translation-mode Arabic. Pause signs sit above the words in a narrow slot.
 * On iOS the small-high codepoints draw as a blank gap, so the slot uses
 * plain letters. The ayah ornament stays a separate run (never Indopak digits).
 */

import React from 'react';
import { Platform, Text, View, type TextStyle } from 'react-native';
import type { QuranFontFamily } from '@/constants/theme';
import { splitPausePieces, type MushafPiece } from '@/utils/hifzKashida';
import { toArabicNumerals } from '@/utils/numbers';
import {
  AyahNumberOrnament,
  ayahNumberDigits,
  extractAyahDigitString,
} from './AyahNumberOrnament';
import { QuranText } from './QuranText';

/** Indopak draws pause signs high above the baseline. */
const PAUSE_LIFT: Record<QuranFontFamily, number> = {
  indopak: 0.75,
};

/**
 * iOS draws the small-high pause codepoints as a wide blank. Plain letters
 * in the same Quran face stay visible and have a normal advance.
 */
const IOS_PAUSE_LABEL: Record<number, string> = {
  0x06d6: 'صلى',
  0x06d7: 'قلى',
  0x06d8: 'م',
  0x06d9: 'لا',
  0x06da: 'ج',
  0x06db: '...',
  0x06dc: 'س',
  0x0615: 'ط',
};

function iosPauseLabel(marks: string): string {
  const labels: string[] = [];
  for (const glyph of marks) {
    const code = glyph.codePointAt(0);
    const label = code == null ? undefined : IOS_PAUSE_LABEL[code];
    if (label) labels.push(label);
  }
  return labels.join('\u2009');
}

/** A pause with letters on both sides, such as the small seen inside يبصط. */
function pauseInsideWord(pieces: MushafPiece[], index: number): boolean {
  const prev = pieces[index - 1];
  const next = pieces[index + 1];
  if (prev?.kind !== 'text' || next?.kind !== 'text') return false;
  if (!prev.text || !next.text) return false;
  return !/\s$/u.test(prev.text) && !/^\s/u.test(next.text);
}

/** Drop the spaces that only separated a pause mark, so the slot is the gap. */
function tightenPauseGaps(pieces: MushafPiece[]): MushafPiece[] {
  return pieces.map((piece, index) => {
    if (piece.kind !== 'text') return piece;
    let value = piece.text;
    if (pieces[index - 1]?.kind === 'pause') value = value.replace(/^\s+/, '');
    if (pieces[index + 1]?.kind === 'pause') value = value.replace(/\s+$/, '');
    return value === piece.text ? piece : { kind: 'text', text: value };
  });
}

/** Indopak paints ﴿n﴾ as empty ornate brackets — strip before body layout. */
const EMBEDDED_AYAH_MARKER_RE = /﴿[٠-٩۰-۹0-9]+﴾/gu;

function stripEmbeddedAyahMarkers(text: string): string {
  return text.replace(EMBEDDED_AYAH_MARKER_RE, '').replace(/[ \t\u00a0]+$/u, '');
}

/** Digits only — never `﴿n﴾` in Indopak (empty 1–9 glyphs). Prefer ayahNumber + ornament UI. */
export function ayahEndMarker(_font: QuranFontFamily, ayahNumber: number): string {
  return toArabicNumerals(ayahNumber);
}

function PauseMarks({
  marks,
  fontSize,
  lineHeight,
  color,
  fontFamily,
  lift,
}: {
  marks: string;
  fontSize: number;
  lineHeight: number;
  color: string;
  fontFamily: string;
  fontKey: QuranFontFamily;
  lift: number;
  inWord: boolean;
}) {
  const glyphs = Array.from(marks);
  const count = Math.max(1, glyphs.length);
  const gap = 1;
  const budget = fontSize * 0.9;
  const markSize = Math.max(8, Math.min(fontSize * 0.46, (budget - gap * (count - 1)) / count));
  if (Platform.OS === 'ios') {
    const label = iosPauseLabel(marks);
    if (!label) return null;
    const units = Math.max(1, Array.from(label).filter((ch) => ch !== '\u2009').length);
    // Wide signs (صلى، قلى) stay inside their own slot so they cannot cover the next letter.
    const wide = units >= 3;
    const signSize = Math.max(8, Math.round(fontSize * (wide ? 0.28 : units === 2 ? 0.3 : 0.34)));
    const labelWidth = Math.ceil(signSize * units * (wide ? 0.78 : 0.9));
    const pad = Math.max(1, Math.round(fontSize * 0.04));
    const slot = wide || units === 2
      ? labelWidth + pad * 2
      : Math.max(labelWidth + pad, Math.round(fontSize * 0.36));
    const left = Math.round((slot - labelWidth) / 2);
    // Indopak's lam stem in «صلى» needs ~2.05em; other pause labels keep 1.15.
    const isSalla = label === 'صلى';
    const signLine = Math.round(signSize * (isSalla ? 2.05 : 1.15));
    const boxHeight = Math.min(Math.round(fontSize * 1.55), Math.max(signLine + 2, Math.round(lineHeight * 0.9)));
    // Nudge «صلى» down a few px so the lam tip stays inside the parent headroom.
    const top = isSalla ? Math.max(0, Math.round((boxHeight - signLine) * 0.35)) : 0;
    return (
      <View
        style={{
          width: slot,
          height: boxHeight,
          overflow: 'visible',
          direction: 'ltr',
        }}
      >
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          ellipsizeMode="clip"
          style={{
            position: 'absolute',
            top,
            left,
            width: labelWidth,
            fontFamily,
            color,
            fontSize: signSize,
            lineHeight: signLine,
            textAlign: 'center',
            writingDirection: 'rtl',
          }}
        >
          {label}
        </Text>
      </View>
    );
  }
  return (
    <View
      style={{
        width: fontSize * 0.7,
        height: count * (markSize + gap),
        marginHorizontal: 2,
        flexDirection: 'column-reverse',
        alignItems: 'center',
        justifyContent: 'flex-start',
      }}
    >
      {glyphs.map((glyph, index) => (
        <Text
          key={`${index}-${glyph.codePointAt(0) ?? index}`}
          style={{
            fontFamily,
            color,
            fontSize: markSize,
            lineHeight: markSize,
            textAlign: 'center',
            transform: [{ translateY: markSize * lift }],
          }}
        >
          {glyph}
        </Text>
      ))}
    </View>
  );
}

export function QuranAyahArabic({
  text,
  marker,
  ayahNumber,
  fontFamily,
  fontKey,
  fontSize,
  lineHeight,
  color,
  numberColor,
  numberFillColor,
}: {
  text: string;
  /** @deprecated Prefer ayahNumber — kept for callers that still pass digit/bracket strings. */
  marker?: string;
  ayahNumber?: number;
  fontFamily: string;
  fontKey: QuranFontFamily;
  fontSize: number;
  lineHeight: number;
  color: string;
  /** End-ornament stroke/digit color; defaults to Arabic body color. */
  numberColor?: string;
  /** End-ornament fill; pass surface on dark pages. */
  numberFillColor?: string;
}) {
  const cleanedText = stripEmbeddedAyahMarkers(text);
  const rawPieces = splitPausePieces(cleanedText);
  const pieces = Platform.OS === 'ios' ? tightenPauseGaps(rawPieces) : rawPieces;
  const lift = PAUSE_LIFT[fontKey] ?? PAUSE_LIFT.indopak;
  const iosHeadroom = Platform.OS === 'ios' ? Math.round(fontSize * 0.18) : 0;

  const digitsFromText = (() => {
    EMBEDDED_AYAH_MARKER_RE.lastIndex = 0;
    const matches = [...text.matchAll(/﴿([٠-٩۰-۹0-9]+)﴾/gu)];
    if (matches.length === 0) return null;
    return matches[matches.length - 1][1];
  })();

  const digits =
    ayahNumber != null && ayahNumber > 0
      ? ayahNumberDigits(ayahNumber)
      : marker
        ? extractAyahDigitString(marker)
        : digitsFromText;

  const textStyle: TextStyle = {
    fontFamily,
    color,
    fontSize,
    lineHeight,
    paddingTop: iosHeadroom,
    paddingBottom: Math.round(fontSize * 0.15),
  };

  // Keep the circle outside <Text>: View-in-Text clips/misaligns on iOS.
  // Sit it under the ayah on the reading-end side (visual left).
  return (
    <View style={{ width: '100%', alignSelf: 'stretch' }}>
      <QuranText
        allowFontScaling={false}
        textBreakStrategy="simple"
        lineBreakStrategyIOS="none"
        style={textStyle}
      >
        {pieces.map((piece, index) =>
          piece.kind === 'text' ? (
            <Text key={`t-${index}`}>{piece.text}</Text>
          ) : (
            <PauseMarks
              key={`p-${index}`}
              marks={piece.marks}
              fontSize={fontSize}
              lineHeight={lineHeight}
              color={color}
              fontFamily={fontFamily}
              fontKey={fontKey}
              lift={lift}
              inWord={pauseInsideWord(rawPieces, index)}
            />
          ),
        )}
      </QuranText>
      {digits ? (
        <View
          style={{
            marginTop: Math.max(6, Math.round(fontSize * 0.14)),
            marginBottom: Math.max(4, Math.round(fontSize * 0.08)),
            width: '100%',
            direction: 'ltr',
            alignItems: 'flex-start',
            paddingLeft: 2,
          }}
        >
          <AyahNumberOrnament
            digits={digits}
            fontSize={fontSize}
            color={numberColor ?? color}
            fillColor={numberFillColor}
          />
        </View>
      ) : null}
    </View>
  );
}
