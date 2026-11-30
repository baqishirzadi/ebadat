/**
 * Maps the hifzFontSize preference to the native/RN body row-height fraction.
 * The 15-line reader uses a single size so ayahs stay inside the gold frame.
 */

export type HifzFontSize = 'small';

/** Fixed body scale — medium spilled past the frame on iPhone. */
export const HIFZ_BODY_SCALE: Record<HifzFontSize, number> = {
  small: 0.46,
};

/** RN fallback base pt before page-width fitting. */
export const HIFZ_BASE_FONT_PT: Record<HifzFontSize, number> = {
  small: 16,
};

export function hifzBodyScale(_size?: HifzFontSize | string | undefined): number {
  return HIFZ_BODY_SCALE.small;
}

export function hifzBaseFontPt(_size?: HifzFontSize | string | undefined): number {
  return HIFZ_BASE_FONT_PT.small;
}

/** Collapse any stored size (medium/large/xlarge) to the single small size. */
export function normalizeHifzFontSize(_size?: string | undefined): HifzFontSize {
  return 'small';
}
