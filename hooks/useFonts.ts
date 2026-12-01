/**
 * Custom font hook for Quran, Dari, and Pashto fonts
 * Returns the correct font family based on user preferences
 */

import { QuranFonts, DariFonts, PashtoFonts, HifzFonts, QuranFontFamily, DariFontFamily, PashtoFontFamily, HifzFontFamily } from '@/constants/theme';
import { Platform } from 'react-native';

const IOS_QURAN_FONT_FAMILIES: Record<QuranFontFamily, string> = {
  indopak: 'AlQuran IndoPak by QuranWBW',
  scheherazade: 'Scheherazade New',
  qpcHafs: 'KFGQPC HAFS Uthmanic Script',
};

/**
 * Get the actual font family name for Quran text
 */
/** Family name for the fixed 15-line mushaf. */
export function getHifzFontFamily(fontKey: HifzFontFamily | undefined): string {
  const face = fontKey && HifzFonts[fontKey] ? HifzFonts[fontKey] : HifzFonts.indopak;
  return Platform.OS === 'ios' ? face.iosName : face.name;
}

export function getQuranFontFamily(fontKey: QuranFontFamily): string {
  if (fontKey === 'indopak') {
    return getHifzFontFamily('indopak');
  }
  if (Platform.OS === 'ios') {
    return IOS_QURAN_FONT_FAMILIES[fontKey] || IOS_QURAN_FONT_FAMILIES.indopak;
  }
  return QuranFonts[fontKey]?.name || QuranFonts.indopak.name;
}

/**
 * Get Scheherazade (Uthmani Taha) font for Quran
 */
export function getUthmaniFont(): string {
  return Platform.OS === 'ios' ? IOS_QURAN_FONT_FAMILIES.scheherazade : 'ScheherazadeNew';
}

/**
 * Get the actual font family name for Dari text
 */
export function getDariFontFamily(fontKey: DariFontFamily): string {
  return DariFonts[fontKey]?.name || 'Vazirmatn';
}

export function getDariBoldFontFamily(fontKey: DariFontFamily | undefined): string {
  return (fontKey && DariFonts[fontKey]?.boldName) || DariFonts.vazirmatn.boldName;
}

/**
 * Get the actual font family name for Pashto text
 */
export function getPashtoFontFamily(fontKey: PashtoFontFamily | undefined): string {
  return (fontKey && PashtoFonts[fontKey]?.name) || PashtoFonts.naskh.name;
}

export function getPashtoBoldFontFamily(fontKey: PashtoFontFamily | undefined): string {
  return (fontKey && PashtoFonts[fontKey]?.boldName) || PashtoFonts.naskh.boldName;
}

/** Standard Arabic naskh. Independent of the Dari and Pashto font choices. */
export function getArabicFontFamily(): string {
  return PashtoFonts.naskh.name;
}

export function getArabicBoldFontFamily(): string {
  return PashtoFonts.naskh.boldName;
}

/**
 * Get font display names for UI
 */
export function getFontDisplayNames() {
  return {
    quran: Object.entries(QuranFonts).map(([key, value]) => ({
      id: key as QuranFontFamily,
      name: value.displayName,
      nameDari: value.displayNameDari,
    })),
    dari: Object.entries(DariFonts).map(([key, value]) => ({
      id: key as DariFontFamily,
      name: value.displayName,
      nameDari: value.displayNameDari,
    })),
    pashto: Object.entries(PashtoFonts).map(([key, value]) => ({
      id: key as PashtoFontFamily,
      name: value.displayName,
      namePashto: value.displayNamePashto,
    })),
  };
}

/**
 * RTL text styles for Arabic, Dari, and Pashto
 */
export const RTL_TEXT_STYLE = {
  textAlign: 'right' as const,
  writingDirection: 'rtl' as const,
};
