/**
 * Prepare Qudratullah 15-line ayah markers for drawing.
 *
 * Source lines inject ﴿n﴾ after every chunk of an ayah. The printed mushaf
 * shows the number once, at the real end. Earlier copies are wrap artifacts
 * and must be stripped before kashida / native paint.
 */

import type { HifzLine, HifzPage } from '@/utils/hifz16';
import { parseAyahMarkerDigits } from '@/utils/hifzKashida';

const AYAH_MARKER_RE = /﴿([٠-٩۰-۹0-9]+)﴾/gu;

export type HifzMarkerToken = {
  /** UTF-16 start index in the prepared display text. */
  start: number;
  /** UTF-16 end index (exclusive) in the prepared display text. */
  end: number;
  ayah: number;
  digits: string;
};

export type PreparedHifzAyahLine = {
  /** Line text with wrap-only markers removed; terminal ﴿n﴾ kept for spans. */
  text: string;
  /** Terminal markers that should be painted as ornaments. */
  ornaments: HifzMarkerToken[];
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

/**
 * Strip wrap-only ﴿n﴾ copies and record the terminal ornaments for one ayah line.
 */
export function prepareHifzAyahLineForDraw(
  line: HifzLine,
  pageNumber: number,
): PreparedHifzAyahLine {
  if (line.type !== 'ayah' || !line.text || line.surahNumber == null) {
    return { text: line.text ?? '', ornaments: [] };
  }
  const surah = line.surahNumber;
  const source = line.text;
  const matches = [...source.matchAll(AYAH_MARKER_RE)];
  if (matches.length === 0) return { text: source, ornaments: [] };

  const perAyah = new Map<number, number>();
  let out = '';
  let cursor = 0;
  const ornaments: HifzMarkerToken[] = [];

  for (const match of matches) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const digits = match[1];
    const ayah = parseAyahMarkerDigits(digits);
    const occurrenceOnLine = perAyah.get(ayah) ?? 0;
    perAyah.set(ayah, occurrenceOnLine + 1);
    out += source.slice(cursor, start);
    if (isTerminalMarker(surah, ayah, pageNumber, line.line, occurrenceOnLine)) {
      const tokenStart = out.length;
      out += match[0];
      ornaments.push({
        start: tokenStart,
        end: out.length,
        ayah,
        digits,
      });
    }
    cursor = end;
  }
  out += source.slice(cursor);
  // Collapse leftover double spaces from removed wrap markers.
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
  return { text: out, ornaments: rebuilt };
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
