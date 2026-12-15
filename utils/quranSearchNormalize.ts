/**
 * Language-aware Quran search normalization.
 * Shared by the runtime search engine and build/verify scripts.
 */

export type SearchLanguage = 'arabic' | 'dari' | 'pashto' | 'english' | 'turkish' | 'arabicMeaning';

const FORMAT_CONTROLS = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const ARABIC_DIACRITICS = /[\u064B-\u065F\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const PUNCTUATION =
  /[\u060C\u061B\u061F\u06D4!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~،؛؟«»ـ…]/g;
const WHITESPACE = /[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+/g;
const PASHTO_VERSE_PREFIX = /^\s*\d+\s*[-–—]\s*\d+\s*/;

/** Convert dagger alif to regular alif ( مالك ← مٰلك ). */
function foldDaggerAlif(text: string): string {
  return text.replace(/\u0670/g, 'ا');
}

/** Wasla / hamza variants → bare alif. */
function foldAlifVariants(text: string): string {
  return text
    .replace(/\u0671/g, 'ا') // ٱ wasla
    .replace(/[إأآٱ]/g, 'ا');
}

function foldYeKaf(text: string): string {
  return text
    .replace(/[يىېۍئ]/g, 'ی')
    .replace(/[كګ]/g, 'ک');
}

function foldTehMarbuta(text: string): string {
  return text.replace(/ة/g, 'ه').replace(/ؤ/g, 'و');
}

function stripPashtoPrefix(text: string): string {
  return text.replace(PASHTO_VERSE_PREFIX, '');
}

function commonNormalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(FORMAT_CONTROLS, '')
    .replace(TATWEEL, '')
    .replace(PUNCTUATION, ' ')
    .replace(WHITESPACE, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Normalize Arabic Quran text for search (Uthmani and plain imlaei alike).
 */
export function normalizeArabicForSearch(text: string): string {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, '');
  value = foldDaggerAlif(value);
  value = value.replace(ARABIC_DIACRITICS, '');
  value = foldAlifVariants(value);
  value = foldYeKaf(value);
  value = foldTehMarbuta(value);
  value = value.replace(TATWEEL, '');
  value = value.replace(PUNCTUATION, ' ');
  value = value.replace(WHITESPACE, ' ');
  return value.trim().toLowerCase();
}

/**
 * Alif-flexible Arabic form so typed الرحمن matches Uthmani الرحمان (dagger alif).
 * Also makes مالك / ملك interchangeable for search.
 */
export function compactArabicForSearch(text: string): string {
  const normalized = normalizeArabicForSearch(text);
  if (!normalized) return '';
  return normalized.replace(/ا/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Normalize Dari / Persian translation text.
 */
export function normalizeDariForSearch(text: string): string {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, ' ');
  value = value.replace(ARABIC_DIACRITICS, '');
  value = foldAlifVariants(value);
  value = foldYeKaf(value);
  value = foldTehMarbuta(value);
  value = value.replace(TATWEEL, '');
  value = value.replace(PUNCTUATION, ' ');
  return commonNormalize(value);
}

/**
 * Normalize Pashto translation text (strips leading surah-ayah prefixes).
 */
export function normalizePashtoForSearch(text: string): string {
  if (!text) return '';
  let value = stripPashtoPrefix(text);
  value = value.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, ' ');
  value = value.replace(ARABIC_DIACRITICS, '');
  value = foldAlifVariants(value);
  value = foldYeKaf(value);
  value = foldTehMarbuta(value);
  value = value.replace(TATWEEL, '');
  value = value.replace(PUNCTUATION, ' ');
  return commonNormalize(value);
}

/** Clean Pashto for display (prefix removed, whitespace collapsed). */
export function cleanPashtoDisplay(text: string): string {
  if (!text) return '';
  return stripPashtoPrefix(text).replace(WHITESPACE, ' ').trim();
}

/**
 * Normalize English translation text (lowercase, strip punctuation, collapse spaces).
 * Does not alter Arabic/Dari/Pashto folding rules.
 */
export function normalizeEnglishForSearch(text: string): string {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, ' ');
  value = value.replace(PUNCTUATION, ' ');
  value = value.replace(WHITESPACE, ' ');
  return value.trim().toLowerCase();
}

export function normalizeForLanguage(text: string, language: SearchLanguage): string {
  switch (language) {
    case 'arabic':
      return normalizeArabicForSearch(text);
    case 'dari':
    case 'arabicMeaning':
      return normalizeDariForSearch(text);
    case 'pashto':
      return normalizePashtoForSearch(text);
    case 'english':
    case 'turkish':
      return normalizeEnglishForSearch(text);
    default:
      return normalizeArabicForSearch(text);
  }
}

export function tokenizeNormalized(text: string): string[] {
  if (!text) return [];
  return text.split(' ').filter((token) => token.length > 0);
}

/**
 * Find highlight ranges of query tokens within original display text.
 * Returns character ranges in the original string (best-effort).
 */
export function findHighlightRanges(
  original: string,
  normalizedQuery: string,
  language: SearchLanguage,
): Array<{ start: number; end: number }> {
  if (!original || !normalizedQuery) return [];

  const queryTokens = tokenizeNormalized(normalizedQuery);
  if (queryTokens.length === 0) return [];

  // Map each normalized character back to its source index so diacritic-stripped
  // queries can highlight the real Uthmani / translation span.
  const normChars: string[] = [];
  const origIndexForNorm: number[] = [];

  for (let i = 0; i < original.length; i += 1) {
    const nextNorm = normalizeForLanguage(original.slice(i, i + 1), language);
    if (!nextNorm) continue;
    for (const ch of nextNorm) {
      if (ch === ' ' && normChars[normChars.length - 1] === ' ') continue;
      normChars.push(ch);
      origIndexForNorm.push(i);
    }
  }

  const haystack = normChars.join('');
  if (!haystack) return [];

  const needles = normalizedQuery.length >= 2
    ? [normalizedQuery, ...queryTokens.filter((token) => token.length >= 2)]
    : queryTokens.filter((token) => token.length >= 2);

  const ranges: Array<{ start: number; end: number }> = [];
  const seen = new Set<string>();

  for (const needle of needles) {
    let from = 0;
    let foundForNeedle = false;
    while (from < haystack.length) {
      const idx = haystack.indexOf(needle, from);
      if (idx < 0) break;
      const startOrig = origIndexForNorm[idx];
      const endOrig = origIndexForNorm[idx + needle.length - 1];
      if (startOrig != null && endOrig != null) {
        const start = startOrig;
        const end = endOrig + 1;
        const key = `${start}:${end}`;
        if (!seen.has(key)) {
          seen.add(key);
          ranges.push({ start, end });
        }
        foundForNeedle = true;
      }
      from = idx + Math.max(1, needle.length);
    }
    // Full-phrase hits are enough; skip per-token ranges that would overlap them.
    if (foundForNeedle && needle === normalizedQuery) break;
  }

  return ranges.sort((a, b) => a.start - b.start);
}

/** True when `needle` appears as a whole token (space-bounded) inside `haystack`. */
export function hasWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  if (haystack.startsWith(`${needle} `) || haystack.endsWith(` ${needle}`)) return true;
  return haystack.includes(` ${needle} `);
}

export function scoreMatch(
  normalizedField: string,
  normalizedQuery: string,
  options?: { compactFallback?: boolean },
): number {
  if (!normalizedField || !normalizedQuery) return 0;

  const compactFallback = options?.compactFallback === true;
  // Compact / alif-stripped fallbacks must never outrank a real phrase hit.
  const softCap = compactFallback ? 350 : 1000;

  if (normalizedField === normalizedQuery) return Math.min(1000, softCap);

  const queryTokens = tokenizeNormalized(normalizedQuery);
  if (queryTokens.length === 0) return 0;

  const fieldTokens = tokenizeNormalized(normalizedField);
  if (fieldTokens.length === 0) return 0;

  // Whole-phrase (space-bounded) beats mid-word substring matches like نور inside انوار.
  if (hasWholePhrase(normalizedField, normalizedQuery)) {
    const pos = normalizedField.indexOf(normalizedQuery);
    return Math.min(950 - Math.min(pos, 150), softCap);
  }

  // Every query token as an exact whole word.
  let matchedWhole = 0;
  let lastWholeIndex = -1;
  let orderedWhole = true;
  let adjacentWhole = true;
  for (const token of queryTokens) {
    const idx = fieldTokens.indexOf(token, lastWholeIndex + 1);
    if (idx === -1) {
      orderedWhole = false;
      adjacentWhole = false;
      continue;
    }
    if (lastWholeIndex !== -1 && idx !== lastWholeIndex + 1) {
      adjacentWhole = false;
      if (idx < lastWholeIndex) orderedWhole = false;
    }
    lastWholeIndex = idx;
    matchedWhole += 1;
  }

  if (matchedWhole === queryTokens.length) {
    if (adjacentWhole) return Math.min(900, softCap);
    if (orderedWhole) return Math.min(850, softCap);
    return Math.min(800, softCap);
  }

  // Multi-word queries require every token somehow; partial bags are noise.
  if (queryTokens.length > 1) {
    const allPresentAsSubstring = queryTokens.every((token) => normalizedField.includes(token));
    if (!allPresentAsSubstring) return 0;
    const joinedQuery = queryTokens.join(' ');
    if (normalizedField.includes(joinedQuery)) {
      const pos = normalizedField.indexOf(joinedQuery);
      return Math.min(500 - Math.min(pos, 100), softCap);
    }
    return Math.min(420, softCap);
  }

  // Single-token mid-word substring — useful fallback, but ranked far below whole words.
  if (normalizedField.includes(normalizedQuery)) {
    const pos = normalizedField.indexOf(normalizedQuery);
    return Math.min(400 - Math.min(pos, 200), softCap);
  }

  return 0;
}
