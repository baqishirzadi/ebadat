/**
 * Quran text utilities.
 * Annotation marks live in U+06D6–U+06ED. Pause signs and the sajdah mark stay
 * in the reader. Ayah-end ornaments, hizb markers, and filled circles do not.
 * Core letters and standard harakat are never touched.
 */
const QURANIC_MARKS_REGEX = /[\u06D6-\u06ED]/g;
/** Ayah-end, rub el hizb, and decorative dots. Pause signs U+06D6–U+06DC and sajdah U+06E9 stay. */
const DECORATIVE_QURANIC_MARKS_REGEX = /[\u06DD\u06DE\u06DF-\u06E8\u06EA-\u06ED]/g;

/** Remove every annotation mark, including waqf signs. Used by search and bookmarks. */
export function stripQuranicMarks(text: string, _quranFont?: string): string {
  return text.replace(QURANIC_MARKS_REGEX, '');
}

/** Reader text: keep ج، م، لا، قلی، صلی، س and the sajdah sign. */
export function keepWaqfMarks(text: string): string {
  return text.replace(DECORATIVE_QURANIC_MARKS_REGEX, '');
}

// Some source entries join the coordinate directly to the first Pashto word
// (for example, `2-2دا`). Stop before another digit or hyphen so a prefix
// such as `2-20` or a malformed chained coordinate cannot match `2-2`.
const PASHTO_AYAH_REFERENCE_REGEX = /^[\s\u200e\u200f\u202a-\u202e]*(\d{1,3})\s*-\s*(\d{1,4})(?=[^\d-]|$)\s*/;

/**
 * Hide the source's leading surah-ayah coordinate only when it points to this
 * exact verse. Some imported Pashto lines contain stale coordinates, so those
 * remain visible for review instead of silently deleting translation text.
 */
export function stripPashtoAyahReference(
  text: string,
  surahNumber: number,
  ayahNumber: number,
): string {
  const match = text.match(PASHTO_AYAH_REFERENCE_REGEX);
  if (!match || Number(match[1]) !== surahNumber || Number(match[2]) !== ayahNumber) {
    return text;
  }
  return text.slice(match[0].length);
}

/**
 * Many surah JSON ayah-1 strings prepend بسم الله to the real ayah body.
 * Fatiha (1) is only basmala; Tawbah (9) has none.
 * Pattern: بِسْمِ + three word tokens + space, then the ayah body.
 */
const LEADING_BISMILLAH_REGEX = /^(بِسْمِ(?:\s+[^\s]+){3})\s+(.+)/s;

export type SplitBismillahResult = {
  bismillah: string | null;
  body: string;
};

/**
 * Split a leading basmala prefix from ayah text when present.
 * Returns the original text as `body` (no split) for Fatiha, Tawbah, or non-ayah-1.
 */
export function splitLeadingBismillah(
  text: string,
  surahNumber: number,
  ayahNumber: number,
): SplitBismillahResult {
  const normalized = String(text || '').replace(/^\uFEFF/, '');
  if (ayahNumber !== 1 || surahNumber === 1 || surahNumber === 9) {
    return { bismillah: null, body: normalized };
  }
  const match = normalized.match(LEADING_BISMILLAH_REGEX);
  if (!match?.[1] || !match[2]) {
    return { bismillah: null, body: normalized };
  }
  const bismillah = match[1].trim();
  const body = match[2].trim();
  if (!bismillah || !body) {
    return { bismillah: null, body: normalized };
  }
  return { bismillah, body };
}

/** Translation/mushaf display: hide the leading basmala, keep only the ayah body. */
export function stripBismillah(
  text: string,
  surahNumber: number,
  ayahNumber: number,
): string {
  return splitLeadingBismillah(text, surahNumber, ayahNumber).body;
}
