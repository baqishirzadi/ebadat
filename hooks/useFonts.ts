/**
 * Font resolvers: Indopak for Arabic/Quran reading, Vazirmatn for Dari/Pashto UI.
 */

import { QuranFonts, DariFonts, PashtoFonts, HifzFonts, QuranFontFamily, DariFontFamily, PashtoFontFamily, HifzFontFamily } from '@/constants/theme';
import { Platform } from 'react-native';

const INDOPAK_IOS = 'AlQuran IndoPak by QuranWBW';
const INDOPAK_ANDROID = 'IndopakNastaleeqQUL';

/** Nastaliq face with a drawn چ, used only where IndoPak leaves that letter empty. */
export function getNastaliqFontFamily(): string {
  return 'NotoNastaliqUrdu';
}

/** Family name for the fixed 15-line mushaf. */
export function getHifzFontFamily(_fontKey?: HifzFontFamily): string {
  const face = HifzFonts.indopak;
  return Platform.OS === 'ios' ? face.iosName : face.name;
}

/** Indopak for all Quran / Arabic reading surfaces. */
export function getQuranFontFamily(_fontKey?: QuranFontFamily): string {
  return getHifzFontFamily('indopak');
}

/** Surah/juz chrome — same Indopak face (formerly Scheherazade/Uthmani). */
export function getUthmaniFont(): string {
  return Platform.OS === 'ios' ? INDOPAK_IOS : INDOPAK_ANDROID;
}

export function getDariFontFamily(_fontKey?: DariFontFamily): string {
  return DariFonts.vazirmatn.name;
}

export function getDariBoldFontFamily(_fontKey?: DariFontFamily): string {
  return DariFonts.vazirmatn.boldName;
}

export function getPashtoFontFamily(_fontKey?: PashtoFontFamily): string {
  return PashtoFonts.vazirmatn.name;
}

export function getPashtoBoldFontFamily(_fontKey?: PashtoFontFamily): string {
  return PashtoFonts.vazirmatn.boldName;
}

/** Arabic-language UI chrome uses Vazirmatn (same as Dari/Pashto UI). */
export function getArabicFontFamily(): string {
  return DariFonts.vazirmatn.name;
}

/**
 * Presentation-form honorific ligatures (ﷺ ﷻ U+FD40–FD4F).
 * Scheherazade New covers the full set; Vazirmatn does not.
 * Loaded via expo-font under these aliases in TafsirView.
 */
export function getHonorificFontFamily(): string {
  return Platform.OS === 'ios' ? 'Scheherazade New' : 'ScheherazadeNew';
}

export function getArabicBoldFontFamily(): string {
  return DariFonts.vazirmatn.boldName;
}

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

export const RTL_TEXT_STYLE = {
  textAlign: 'right' as const,
  writingDirection: 'rtl' as const,
};
