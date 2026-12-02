/**
 * Prepare Qudratullah 15-line ayah markers for drawing.
 *
 * Source lines inject ﴿n﴾ after every chunk of an ayah. The printed mushaf
 * shows the number once, at the real end. Earlier copies are wrap artifacts
 * and must be stripped before kashida / native paint.
 *
 * Pause marks (ج / لا / …) glued to a stripped wrap marker belong on the
 * terminal ﴿n﴾ circle — same band as ruku ع — not mid-ayah at the wrap.
 */

import type { HifzLine, HifzPage } from '@/utils/hifz16';
import { parseAyahMarkerDigits } from '@/utils/hifzKashida';

const AYAH_MARKER_RE = /﴿([٠-٩۰-۹0-9]+)﴾/gu;

const PAUSE_CODEPOINTS = new Set<number>([
  0x0614, 0x0615,
  0x06d6, 0x06d7, 0x06d8, 0x06d9, 0x06da, 0x06db, 0x06dc,
  0x06e9,
]);

export function pauseLabelForCodePoint(cp: number): string {
  switch (cp) {
    case 0x06d6: return 'صلى';
    case 0x06d7: return 'قلى';
    case 0x06d8: return 'م';
    case 0x06d9: return 'لا';
    case 0x06da: return 'ج';
    case 0x06db: return 'ۛ';
    case 0x06dc: return 'ص';
    case 0x0615:
    case 0x0614: return 'ط';
    case 0x06e9: return 'سجدة';
    default: return '';
  }
}

export type HifzMarkerToken = {
  /** UTF-16 start index in the prepared display text. */
  start: number;
  /** UTF-16 end index (exclusive) in the prepared display text. */
  end: number;
  ayah: number;
  digits: string;
};

/** Pause cluster lifted from a stripped wrap marker onto the terminal circle. */
export type HifzDeferredCircleWaqf = {
  ayah: number;
  /** Indo-Pak pause codepoints in source order (bottom→top short labels first on paint). */
  marks: number[];
  labels: string[];
};

export type PreparedHifzAyahLine = {
  /** Line text with wrap-only markers removed; terminal ﴿n﴾ kept for spans. */
  text: string;
  /** Terminal markers that should be painted as ornaments. */
  ornaments: HifzMarkerToken[];
  /** Waqf that was glued to stripped wrap markers — draw on the terminal circle. */
  deferredCircleWaqf: HifzDeferredCircleWaqf[];
};

type MarkerOccurrence = {
  page: number;
  line: number;
  /** Occurrence index of this ayah's marker on this line (0-based among matches). */
  occurrenceOnLine: number;
  globalIndex: number;
};

/** Last (printed) occurrence of each ayah's end marker in mushaf order. */
const lastMarkerByAyah = new Map<string, MarkerOccurrence>();

function ayahKey(surah: number, ayah: number): string {
  return `${surah}:${ayah}`;
}

export function indexHifzMarkerEnds(pages: HifzPage[]): void {
  lastMarkerByAyah.clear();
  let globalIndex = 0;
  for (const page of pages) {
    for (const line of page.lines) {
      if (line.type !== 'ayah' || !line.text || line.surahNumber == null) continue;
      const surah = line.surahNumber;
      const matches = [...line.text.matchAll(AYAH_MARKER_RE)];
      const perAyah = new Map<number, number>();
      for (const match of matches) {
        const ayah = parseAyahMarkerDigits(match[1]);
        if (ayah < 1) continue;
        const occurrenceOnLine = perAyah.get(ayah) ?? 0;
        perAyah.set(ayah, occurrenceOnLine + 1);
        lastMarkerByAyah.set(ayahKey(surah, ayah), {
          page: page.page,
          line: line.line,
          occurrenceOnLine,
          globalIndex: globalIndex++,
        });
      }
    }
  }
}

function isTerminalMarker(
  surah: number,
  ayah: number,
  page: number,
  line: number,
  occurrenceOnLine: number,
): boolean {
  const last = lastMarkerByAyah.get(ayahKey(surah, ayah));
  if (!last) return true;
  return last.page === page && last.line === line && last.occurrenceOnLine === occurrenceOnLine;
}

function isDecorativeStopMark(cp: number): boolean {
  return cp >= 0x06ea && cp <= 0x06ed;
}

/** Walk back from `index` over spaces/tatweel/decorative dots and collect a trailing pause cluster. */
function takeTrailingPauseCluster(text: string, index: number): { marks: number[]; cut: number } {
  let i = index;
  while (i > 0) {
    const cp = text.codePointAt(i - 1)!;
    const len = cp > 0xffff ? 2 : 1;
    if (cp === 0x20 || cp === 0xa0 || cp === 0x0640 || isDecorativeStopMark(cp)) {
      i -= len;
      continue;
    }
    break;
  }
  const marks: number[] = [];
  while (i > 0) {
    const cp = text.codePointAt(i - 1)!;
    const len = cp > 0xffff ? 2 : 1;
    if (isDecorativeStopMark(cp)) {
      i -= len;
      continue;
    }
    if (!PAUSE_CODEPOINTS.has(cp)) break;
    marks.unshift(cp);
    i -= len;
  }
  return { marks, cut: i };
}

/**
 * Strip wrap-only ﴿n﴾ copies and record the terminal ornaments for one ayah line.
 * Pauses glued to stripped wrap markers are removed from the line and deferred
 * onto the terminal circle for that ayah.
 */
export function prepareHifzAyahLineForDraw(
  line: HifzLine,
  pageNumber: number,
): PreparedHifzAyahLine {
  if (line.type !== 'ayah' || !line.text || line.surahNumber == null) {
    return { text: line.text ?? '', ornaments: [], deferredCircleWaqf: [] };
  }
  const surah = line.surahNumber;
  const source = line.text;
  const matches = [...source.matchAll(AYAH_MARKER_RE)];
  if (matches.length === 0) return { text: source, ornaments: [], deferredCircleWaqf: [] };

  const perAyah = new Map<number, number>();
  let out = '';
  let cursor = 0;
  const ornaments: HifzMarkerToken[] = [];
  const deferredCircleWaqf: HifzDeferredCircleWaqf[] = [];

  for (const match of matches) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const digits = match[1];
    const ayah = parseAyahMarkerDigits(digits);
    const occurrenceOnLine = perAyah.get(ayah) ?? 0;
    perAyah.set(ayah, occurrenceOnLine + 1);

    if (isTerminalMarker(surah, ayah, pageNumber, line.line, occurrenceOnLine)) {
      out += source.slice(cursor, start);
      const tokenStart = out.length;
      out += match[0];
      ornaments.push({
        start: tokenStart,
        end: out.length,
        ayah,
        digits,
      });
    } else {
      // Wrap artifact: drop ﴿n﴾. If a pause cluster sat on it, lift that waqf
      // onto the terminal circle and omit it from mid-line paint.
      const { marks, cut } = takeTrailingPauseCluster(source, start);
      out += source.slice(cursor, cut);
      // Keep a single space if we removed pauses between letters and what follows.
      const needSpace =
        out.length > 0 &&
        end < source.length &&
        !/\s$/.test(out) &&
        !/^\s/.test(source.slice(end));
      if (needSpace) out += ' ';
      if (marks.length > 0) {
        const labels = marks.map(pauseLabelForCodePoint).filter(Boolean);
        if (labels.length > 0) {
          deferredCircleWaqf.push({ ayah, marks, labels });
        }
      }
    }
    cursor = end;
  }
  out += source.slice(cursor);
  // Collapse leftover double spaces from removed wrap markers / pauses.
  out = out.replace(/[ \u00A0]{2,}/g, ' ');

  // Recompute ornament ranges after whitespace collapse.
  const rebuilt: HifzMarkerToken[] = [];
  AYAH_MARKER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AYAH_MARKER_RE.exec(out)) != null) {
    rebuilt.push({
      start: m.index,
      end: m.index + m[0].length,
      ayah: parseAyahMarkerDigits(m[1]),
      digits: m[1],
    });
  }
  return { text: out, ornaments: rebuilt, deferredCircleWaqf };
}

/** Replace terminal ﴿n﴾ with a placeholder of known width for measurement, or strip for body-only stretch. */
export function replaceMarkersWithPlaceholder(
  text: string,
  placeholder = '\u25CB',
): string {
  return text.replace(AYAH_MARKER_RE, placeholder);
}

export function stripAllAyahMarkers(text: string): string {
  return text.replace(AYAH_MARKER_RE, '').replace(/[ \u00A0]{2,}/g, ' ').trim();
}
