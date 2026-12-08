/**
 * Indo-Pak 15-line (Qudratullah) fixed mushaf helpers.
 * Page numbers here are 1–610 and must not be mixed with Madani 1–604 pages.
 */

import hifzMeta from '@/data/hifz15-meta.json';
import hifzStructure from '@/data/hifz15-structure.json';
import { getSurah } from '@/data/surahNames';
import { parseAyahMarkerDigits, splitAyahSpans, visibleLength } from '@/utils/hifzKashida';
import {
  indexHifzMarkerEnds,
  prepareHifzAyahLineForDraw,
  type HifzDeferredCircleWaqf,
} from '@/utils/hifzMarkers';

export type HifzLineType = 'ayah' | 'surah_name' | 'basmallah' | 'spacer';

export interface HifzLine {
  line: number;
  type: HifzLineType;
  text: string;
  centered?: boolean;
  surahNumber?: number;
  ayahStart?: number;
  ayahEnd?: number;
}

export interface HifzPage {
  page: number;
  juz: number;
  lines: HifzLine[];
}

export type HifzRuku = {
  index: number;
  surah: number;
  startAyah: number;
  endAyah: number;
  ayahCount: number;
  rukuInSurah: number;
  juz: number;
  rukuInJuz: number;
};

export type HifzRub = {
  index: number;
  surah: number;
  ayah: number;
  juz: number;
  indexInJuz: number;
  printedLabel: string | null;
  unicode: string | null;
  meaning: 'quarter' | 'half' | 'three-quarters' | null;
};

export type HifzMarginMark =
  | {
      kind: 'ruku';
      line: number;
      rukuInSurah: number;
      ayahCount: number;
      rukuInJuz: number;
      /** Last ayah of this ruku — native draws ع above that circle. */
      endAyah: number;
    }
  | {
      kind: 'rub';
      line: number;
      label: string;
      meaning: 'quarter' | 'half' | 'three-quarters';
    }
  | {
      kind: 'sajdah';
      line: number;
      /** Sequential Indo-Pak sajdah index 1…15. */
      index: number;
      label: string;
    }
  | {
      kind: 'muanaqa';
      line: number;
      label: string;
    };

/** Canonical 15 sajdah loci (Indo-Pak / both Hajj sajdahs). */
export const HIFZ_SAJDAH_LOCI: ReadonlyArray<{ surah: number; ayah: number; index: number }> = [
  { surah: 7, ayah: 206, index: 1 },
  { surah: 13, ayah: 15, index: 2 },
  { surah: 16, ayah: 50, index: 3 },
  { surah: 17, ayah: 109, index: 4 },
  { surah: 19, ayah: 58, index: 5 },
  { surah: 22, ayah: 18, index: 6 },
  { surah: 22, ayah: 77, index: 7 },
  { surah: 25, ayah: 60, index: 8 },
  { surah: 27, ayah: 26, index: 9 },
  { surah: 32, ayah: 15, index: 10 },
  { surah: 38, ayah: 24, index: 11 },
  { surah: 41, ayah: 38, index: 12 },
  { surah: 53, ayah: 62, index: 13 },
  { surah: 84, ayah: 21, index: 14 },
  { surah: 96, ayah: 19, index: 15 },
];

const SAJDAH_MARK = '\u06E9';
/** Decorative empty-centre / stop dots that must not remain in the body run. */
const DECORATIVE_STOP_RE = /[\u06EA-\u06ED]/g;
const AYAH_MARKER_INJECT_RE = /﴿([٠-٩۰-۹0-9]+)﴾/gu;

/** Surah-start notes drawn inside the heading band (native + RN). */
export type HifzSurahHeadingMeta = {
  surah: number;
  /** مكية or مدنية */
  revelation: string;
  ayahCount: number;
};

/** Waqf lifted onto a terminal ﴿n﴾ circle (from stripped wrap markers). */
export type HifzCircleWaqf = {
  ayah: number;
  labels: string[];
};

/** Page payload for native / RN paint: wrap markers stripped, margin marks attached. */
export type HifzDisplayPage = HifzPage & {
  headerSurah: number;
  headerSurahName: string;
  marginMarks: HifzMarginMark[];
  /** One entry per surah_name row on this page. */
  surahHeadings: HifzSurahHeadingMeta[];
  /** End-ayah ج/لا/… to paint above ﴿n﴾ like ruku ع. */
  circleWaqf: HifzCircleWaqf[];
};

type HifzPayload = {
  version: number;
  mushaf: string;
  pageCount: number;
  linesPerPage: number;
  pages: HifzPage[];
};

type HifzMeta = {
  pageCount: number;
  linesPerPage: number;
  surahFirstPage: Record<string, number>;
};

const meta = hifzMeta as HifzMeta;
const structure = hifzStructure as {
  version: number;
  mushaf: string;
  rukus: HifzRuku[];
  rubs: HifzRub[];
};

/**
 * The fixed 15-line reader navigates these relationships constantly while audio is
 * playing. Build them once with the bundled data instead of walking all 610
 * pages for every position update.
 *
 * The 2.3 MB pages JSON is required lazily so home / cold start do not parse it.
 */
const pageByNumber = new Map<number, HifzPage>();
const pagesByAyah = new Map<string, number[]>();
const firstPageBySurah = new Map<number, number>();
const juzPageRanges = new Map<number, { start: number; end: number }>();
let hifzPagesReady = false;

function ayahKey(surahNumber: number, ayahNumber: number): string {
  return `${surahNumber}:${ayahNumber}`;
}

const SAJDAH_BY_AYAH = new Map(
  HIFZ_SAJDAH_LOCI.map((locus) => [ayahKey(locus.surah, locus.ayah), locus]),
);

function ensureHifzPagesLoaded(): void {
  if (hifzPagesReady) return;

  // Metro keeps this behind inlineRequires until the mushaf actually opens.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const payload = require('@/data/hifz15-pages.json') as HifzPayload;
  indexHifzMarkerEnds(payload.pages);

  for (const page of payload.pages) {
    pageByNumber.set(page.page, page);
    const juzRange = juzPageRanges.get(page.juz);
    if (juzRange) {
      juzRange.end = page.page;
    } else {
      juzPageRanges.set(page.juz, { start: page.page, end: page.page });
    }

    for (const line of page.lines) {
      if (
        line.type !== 'ayah' ||
        line.surahNumber == null ||
        line.ayahStart == null ||
        line.ayahEnd == null
      ) {
        continue;
      }
      if (!firstPageBySurah.has(line.surahNumber)) {
        firstPageBySurah.set(line.surahNumber, page.page);
      }
      for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) {
        const key = ayahKey(line.surahNumber, ayah);
        const pages = pagesByAyah.get(key);
        if (pages?.[pages.length - 1] !== page.page) {
          (pages ?? pagesByAyah.set(key, []).get(key)!).push(page.page);
        }
      }
    }
  }

  hifzPagesReady = true;
}

/** Inject U+06E9 before the terminal ﴿n﴾ of a sajdah ayah; strip decorative 06EA–06ED. */
function injectSajdahAndStripDecorative(
  text: string,
  surah: number | undefined,
  page: number,
  lineNumber: number,
): string {
  ensureHifzPagesLoaded();
  let out = text.replace(DECORATIVE_STOP_RE, '');
  if (surah == null || !out.includes('﴿')) return out;
  AYAH_MARKER_INJECT_RE.lastIndex = 0;
  const matches = [...out.matchAll(AYAH_MARKER_INJECT_RE)];
  if (matches.length === 0) return out;
  // Work right-to-left so earlier splice offsets stay valid.
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const match = matches[i];
    const ayah = parseAyahMarkerDigits(match[1]);
    if (ayah < 1) continue;
    const locus = SAJDAH_BY_AYAH.get(ayahKey(surah, ayah));
    if (!locus) continue;
    // Only the last page that carries this ayah gets the mark.
    const pages = pagesByAyah.get(ayahKey(surah, ayah)) ?? [];
    if (pages.at(-1) !== page) continue;
    const start = match.index ?? 0;
    if (out.slice(Math.max(0, start - 2), start).includes(SAJDAH_MARK)) continue;
    // Last marker for this ayah on the line (terminal after wrap stripping).
    const laterSame = matches
      .slice(i + 1)
      .some((m) => parseAyahMarkerDigits(m[1]) === ayah);
    if (laterSame) continue;
    void lineNumber;
    out = `${out.slice(0, start)}${SAJDAH_MARK}${out.slice(start)}`;
  }
  return out;
}

export const HIFZ16_PAGE_COUNT = meta.pageCount;
export const HIFZ16_LINES_PER_PAGE = meta.linesPerPage;
/** Preferred names for the Qudratullah 15-line layout. */
export const HIFZ15_PAGE_COUNT = meta.pageCount;
export const HIFZ15_LINES_PER_PAGE = meta.linesPerPage;

export function getHifzPage(pageNumber: number): HifzPage | null {
  ensureHifzPagesLoaded();
  return pageByNumber.get(pageNumber) ?? null;
}

export function getHifzSurahStartPage(surahNumber: number): number {
  const fromMeta = meta.surahFirstPage[String(surahNumber)];
  if (fromMeta != null) return fromMeta;
  ensureHifzPagesLoaded();
  return firstPageBySurah.get(surahNumber) ?? 1;
}

/** First page of a juz in the fixed 15-line mushaf (1–30). */
export function findHifzJuzStartPage(juzNumber: number): number | null {
  ensureHifzPagesLoaded();
  return juzPageRanges.get(juzNumber)?.start ?? null;
}

/** First and last fixed 15-line page of a juz (1–30). */
export function getHifzJuzPageRange(juzNumber: number): { start: number; end: number } | null {
  ensureHifzPagesLoaded();
  return juzPageRanges.get(juzNumber) ?? null;
}

/** Surah and ayah that open the start of a juz in the fixed 15-line reader. */
export function findHifzJuzStartAyah(
  juzNumber: number
): { surah: number; ayah: number; page: number } | null {
  const pageNumber = findHifzJuzStartPage(juzNumber);
  if (pageNumber == null) return null;
  const page = getHifzPage(pageNumber);
  if (!page) return null;
  for (const line of page.lines) {
    const target = getHifzLinePlayTarget(line);
    if (target) return { ...target, page: pageNumber };
  }
  return null;
}

/** First ayah on a line that can start audio playback. */
export function getHifzLinePlayTarget(line: HifzLine): { surah: number; ayah: number } | null {
  if (line.type !== 'ayah' || !line.surahNumber || line.ayahStart == null) {
    return null;
  }
  return { surah: line.surahNumber, ayah: line.ayahStart };
}

/** True when this page contains the given surah+ayah. */
export function hifzPageContainsAyah(
  pageNumber: number,
  surahNumber: number,
  ayahNumber: number,
): boolean {
  const page = getHifzPage(pageNumber);
  if (!page) return false;
  return page.lines.some(
    (line) =>
      line.type === 'ayah' &&
      line.surahNumber === surahNumber &&
      line.ayahStart != null &&
      line.ayahEnd != null &&
      line.ayahStart <= ayahNumber &&
      ayahNumber <= line.ayahEnd,
  );
}

/**
 * Best play / dock target for a visible page:
 * playing ayah on this page, else saved position on this page, else first playable ayah.
 */
export function resolveHifzPageTarget(
  pageNumber: number,
  options?: {
    playingSurah?: number | null;
    playingAyah?: number | null;
    savedSurah?: number | null;
    savedAyah?: number | null;
  },
): { surah: number; ayah: number; page: number } | null {
  const page = getHifzPage(pageNumber);
  if (!page) return null;

  const playingSurah = options?.playingSurah ?? null;
  const playingAyah = options?.playingAyah ?? null;
  if (
    playingSurah != null &&
    playingAyah != null &&
    hifzPageContainsAyah(pageNumber, playingSurah, playingAyah)
  ) {
    return { surah: playingSurah, ayah: playingAyah, page: pageNumber };
  }

  const savedSurah = options?.savedSurah ?? null;
  const savedAyah = options?.savedAyah ?? null;
  if (
    savedSurah != null &&
    savedAyah != null &&
    hifzPageContainsAyah(pageNumber, savedSurah, savedAyah)
  ) {
    return { surah: savedSurah, ayah: savedAyah, page: pageNumber };
  }

  for (const line of page.lines) {
    const target = getHifzLinePlayTarget(line);
    if (target) return { ...target, page: pageNumber };
  }
  return null;
}

export function findHifzPageForAyah(surahNumber: number, ayahNumber: number): number | null {
  const pages = listHifzPagesForAyah(surahNumber, ayahNumber);
  return pages[0] ?? null;
}

/** Every hifz page that contains this ayah, in mushaf order. */
export function listHifzPagesForAyah(surahNumber: number, ayahNumber: number): number[] {
  ensureHifzPagesLoaded();
  return pagesByAyah.get(ayahKey(surahNumber, ayahNumber)) ?? [];
}

/**
 * Visible Arabic length of one ayah on a page (for mid-ayah page-turn timing).
 * Returns 0 when the ayah is not on the page.
 */
export function hifzAyahVisibleLengthOnPage(
  pageNumber: number,
  surahNumber: number,
  ayahNumber: number
): number {
  const page = getHifzPage(pageNumber);
  if (!page) return 0;
  let total = 0;
  for (const line of page.lines) {
    if (
      line.type !== 'ayah' ||
      line.surahNumber !== surahNumber ||
      line.ayahStart == null ||
      line.ayahEnd == null ||
      line.ayahStart > ayahNumber ||
      ayahNumber > line.ayahEnd ||
      !line.text
    ) {
      continue;
    }
    const prepared = prepareHifzAyahLineForDraw(line, pageNumber);
    for (const span of splitAyahSpans(prepared.text, line.ayahStart, line.ayahEnd)) {
      if (span.ayah === ayahNumber) total += visibleLength(span.text);
    }
  }
  return total;
}

/** Surah that owns the page header: opening heading row, else first ayah on the page. */
export function pageHeaderSurah(page: HifzPage): number | null {
  const firstContent = page.lines.find(
    (line) =>
      (line.type === 'surah_name' && line.surahNumber != null) ||
      (line.type === 'ayah' && line.surahNumber != null) ||
      (line.type === 'basmallah' && line.surahNumber != null),
  );
  return firstContent?.surahNumber ?? null;
}

export function pageHeaderSurahName(page: HifzPage): string {
  const surah = pageHeaderSurah(page);
  if (surah == null) return '';
  const named = getSurah(surah);
  return named ? `سُورَةُ ${named.arabic}` : `سُورَةُ ${surah}`;
}

const rukuByEndAyah = new Map<string, HifzRuku>();
const labeledRubByStartAyah = new Map<string, HifzRub>();

for (const ruku of structure.rukus) {
  rukuByEndAyah.set(ayahKey(ruku.surah, ruku.endAyah), ruku);
}
for (const rub of structure.rubs) {
  if (!rub.printedLabel || !rub.meaning) continue;
  labeledRubByStartAyah.set(ayahKey(rub.surah, rub.ayah), rub);
}

export function getHifzRukus(): HifzRuku[] {
  return structure.rukus;
}

export function getHifzRubs(): HifzRub[] {
  return structure.rubs;
}

export function getHifzLabeledRubs(): HifzRub[] {
  return structure.rubs.filter((rub) => rub.printedLabel != null);
}

function lineContainsAyah(line: HifzLine, surah: number, ayah: number): boolean {
  return (
    line.type === 'ayah' &&
    line.surahNumber === surah &&
    line.ayahStart != null &&
    line.ayahEnd != null &&
    line.ayahStart <= ayah &&
    ayah <= line.ayahEnd
  );
}

/** Last ayah fragment on this page for a given surah:ayah (for ruku end anchoring). */
function lastLineForAyah(page: HifzPage, surah: number, ayah: number): HifzLine | null {
  let found: HifzLine | null = null;
  for (const line of page.lines) {
    if (lineContainsAyah(line, surah, ayah)) found = line;
  }
  return found;
}

function firstLineForAyah(page: HifzPage, surah: number, ayah: number): HifzLine | null {
  for (const line of page.lines) {
    if (lineContainsAyah(line, surah, ayah)) return line;
  }
  return null;
}

export function marginMarksForPage(page: HifzPage): HifzMarginMark[] {
  const marks: HifzMarginMark[] = [];
  const seenRuku = new Set<number>();
  const seenRub = new Set<number>();
  const seenSajdah = new Set<number>();
  const seenMuanaqaLines = new Set<number>();

  for (const line of page.lines) {
    if (line.type !== 'ayah' || line.surahNumber == null || line.ayahStart == null || line.ayahEnd == null) {
      continue;
    }
    // Muʿānaqa margin note once per line that carries U+06DB.
    if (line.text?.includes('\u06DB') && !seenMuanaqaLines.has(line.line)) {
      seenMuanaqaLines.add(line.line);
      marks.push({ kind: 'muanaqa', line: line.line, label: 'معانقة' });
    }
    for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) {
      const key = ayahKey(line.surahNumber, ayah);
      const ruku = rukuByEndAyah.get(key);
      if (ruku && !seenRuku.has(ruku.index)) {
        const anchor = lastLineForAyah(page, ruku.surah, ruku.endAyah);
        if (anchor && listHifzPagesForAyah(ruku.surah, ruku.endAyah).at(-1) === page.page) {
          seenRuku.add(ruku.index);
          marks.push({
            kind: 'ruku',
            line: anchor.line,
            rukuInSurah: ruku.rukuInSurah,
            ayahCount: ruku.ayahCount,
            rukuInJuz: ruku.rukuInJuz,
            endAyah: ruku.endAyah,
          });
        }
      }
      const rub = labeledRubByStartAyah.get(key);
      if (rub && rub.printedLabel && rub.meaning && !seenRub.has(rub.index)) {
        const anchor = firstLineForAyah(page, rub.surah, rub.ayah);
        if (anchor && listHifzPagesForAyah(rub.surah, rub.ayah)[0] === page.page) {
          seenRub.add(rub.index);
          marks.push({
            kind: 'rub',
            line: anchor.line,
            label: rub.printedLabel,
            meaning: rub.meaning,
          });
        }
      }
      const sajdah = SAJDAH_BY_AYAH.get(key);
      if (sajdah && !seenSajdah.has(sajdah.index)) {
        const pages = listHifzPagesForAyah(sajdah.surah, sajdah.ayah);
        if (pages.at(-1) === page.page) {
          const anchor = lastLineForAyah(page, sajdah.surah, sajdah.ayah);
          if (anchor) {
            seenSajdah.add(sajdah.index);
            marks.push({
              kind: 'sajdah',
              line: anchor.line,
              index: sajdah.index,
              label: 'سجدة',
            });
          }
        }
      }
    }
  }

  const kindRank = (kind: HifzMarginMark['kind']): number => {
    switch (kind) {
      case 'ruku':
        return 0;
      case 'sajdah':
        return 1;
      case 'muanaqa':
        return 2;
      case 'rub':
        return 3;
      default:
        return 4;
    }
  };
  return marks.sort((a, b) => a.line - b.line || kindRank(a.kind) - kindRank(b.kind));
}

function surahHeadingMeta(surah: number): HifzSurahHeadingMeta {
  const info = getSurah(surah);
  return {
    surah,
    revelation: info?.revelationType === 'مدنی' ? 'مدنية' : 'مكية',
    ayahCount: info?.ayahCount ?? 0,
  };
}

/** Merge deferred pause labels for the same ayah (stable order). */
function mergeCircleWaqf(entries: HifzDeferredCircleWaqf[]): HifzCircleWaqf[] {
  const byAyah = new Map<number, string[]>();
  for (const entry of entries) {
    if (entry.ayah < 1 || entry.labels.length === 0) continue;
    const prev = byAyah.get(entry.ayah) ?? [];
    for (const label of entry.labels) {
      if (!prev.includes(label)) prev.push(label);
    }
    byAyah.set(entry.ayah, prev);
  }
  return [...byAyah.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ayah, labels]) => ({ ayah, labels }));
}

/** Display-ready page: terminal markers only, header surah, margin marks, circle waqf. */
export function toHifzDisplayPage(page: HifzPage): HifzDisplayPage {
  const headerSurah = pageHeaderSurah(page) ?? 1;
  const surahHeadings: HifzSurahHeadingMeta[] = [];
  for (const line of page.lines) {
    if (line.type === 'surah_name' && line.surahNumber != null) {
      surahHeadings.push(surahHeadingMeta(line.surahNumber));
    }
  }
  const deferred: HifzDeferredCircleWaqf[] = [];
  const lines = page.lines.map((line) => {
    if (line.type !== 'ayah' || !line.text) return line;
    const prepared = prepareHifzAyahLineForDraw(line, page.page);
    deferred.push(...prepared.deferredCircleWaqf);
    const text = injectSajdahAndStripDecorative(
      prepared.text,
      line.surahNumber,
      page.page,
      line.line,
    );
    return { ...line, text };
  });
  return {
    ...page,
    headerSurah,
    headerSurahName: pageHeaderSurahName(page),
    marginMarks: marginMarksForPage(page),
    surahHeadings,
    circleWaqf: mergeCircleWaqf(deferred),
    lines,
  };
}
