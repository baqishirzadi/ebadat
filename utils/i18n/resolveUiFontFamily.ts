import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import type { DariFontFamily, PashtoFontFamily } from '@/constants/theme';
import { getArabicBoldFontFamily, getArabicFontFamily, getDariFontFamily, getPashtoBoldFontFamily, getPashtoFontFamily } from '@/hooks/useFonts';
import type { AppLanguage } from '@/types/quran';
import { isLatinLanguage } from '@/utils/i18n/languages';

export type UiLanguage = AppLanguage;

export interface UiFontPreferences {
  dariFont?: DariFontFamily;
  pashtoFont?: PashtoFontFamily;
}

const APP_UI_FONTS = new Set([
  'Vazirmatn',
  'Vazirmatn-Bold',
]);

/**
 * True when a style belongs to the app's own UI typography rather than a
 * purpose-built face. Quran/Indopak text opts out of UI-level font swapping.
 */
export function isAppUiFontStyle(style: StyleProp<TextStyle>): boolean {
  const requested = StyleSheet.flatten(style)?.fontFamily;
  return !requested || APP_UI_FONTS.has(requested);
}

function isBoldRequest(flattened: TextStyle | undefined, requested: string | undefined): boolean {
  const requestedBold = requested?.endsWith('-Bold') ?? false;
  const weight = flattened?.fontWeight;
  const numericWeight = typeof weight === 'number' ? weight : Number.parseInt(weight ?? '400', 10);
  return requestedBold || weight === 'bold' || (Number.isFinite(numericWeight) && numericWeight >= 600);
}

/**
 * Resolve app-owned text to Vazirmatn for Dari/Pashto/Arabic UI.
 * Purpose-built families (Indopak Quran) are left untouched.
 * Latin languages return undefined (system face).
 */
export function resolveUiFontFamily(
  style: StyleProp<TextStyle>,
  language: UiLanguage,
  preferences?: UiFontPreferences | null,
): string | undefined {
  const flattened = StyleSheet.flatten(style);
  const requested = flattened?.fontFamily;

  if (requested && !APP_UI_FONTS.has(requested)) return requested;

  const isBold = isBoldRequest(flattened, requested);

  if (isLatinLanguage(language)) return undefined;

  if (language === 'pashto') {
    return isBold
      ? getPashtoBoldFontFamily(preferences?.pashtoFont)
      : getPashtoFontFamily(preferences?.pashtoFont);
  }

  if (language === 'arabic') {
    return isBold ? getArabicBoldFontFamily() : getArabicFontFamily();
  }

  const font = getDariFontFamily(preferences?.dariFont ?? 'vazirmatn');
  return isBold ? `${font}-Bold` : font;
}

export function resolveUiFontStyle(
  style: StyleProp<TextStyle>,
  language: UiLanguage,
  preferences?: UiFontPreferences | null,
): TextStyle {
  const fontFamily = resolveUiFontFamily(style, language, preferences);

  if (!isLatinLanguage(language)) return { fontFamily };

  const flattened = StyleSheet.flatten(style);
  const requested = flattened?.fontFamily;
  if (requested && !APP_UI_FONTS.has(requested)) return { fontFamily };

  return {
    fontFamily: undefined,
    fontWeight: isBoldRequest(flattened, requested) ? '700' : flattened?.fontWeight,
  };
}
