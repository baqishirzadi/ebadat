/**
 * Indo-Pak 15-line (Qudratullah) fixed mushaf helpers.
 * Page numbers here are 1–610 and must not be mixed with Madani 1–604 pages.
 */

import hifzMeta from '@/data/hifz15-meta.json';
import hifzPages from '@/data/hifz15-pages.json';
import hifzStructure from '@/data/hifz15-structure.json';
import { getSurah } from '@/data/surahNames';
import { splitAyahSpans, visibleLength } from '@/utils/hifzKashida';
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
    };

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

const payload = hifzPages as HifzPayload;
const meta = hifzMeta as HifzMeta;
const structure = hifzStructure as {
  version: number;
  mushaf: string;
  rukus: HifzRuku[];
  rubs: HifzRub[];
};

indexHifzMarkerEnds(payload.pages);

/**
 * The fixed 15-line reader navigates these relationships constantly while audio is
 * playing. Build them once with the bundled data instead of walking all 610
 * pages for every position update.
 */
const pageByNumber = new Map<number, HifzPage>();
const pagesByAyah = new Map<string, number[]>();
const firstPageBySurah = new Map<number, number>();
const juzPageRanges = new Map<number, { start: number; end: number }>();

function ayahKey(surahNumber: number, ayahNumber: number): string {
  return `${surahNumber}:${ayahNumber}`;
}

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

export const HIFZ16_PAGE_COUNT = payload.pageCount;
export const HIFZ16_LINES_PER_PAGE = payload.linesPerPage;
/** Preferred names for the Qudratullah 15-line layout. */
export const HIFZ15_PAGE_COUNT = payload.pageCount;
export const HIFZ15_LINES_PER_PAGE = payload.linesPerPage;

export function getHifzPage(pageNumber: number): HifzPage | null {
  return pageByNumber.get(pageNumber) ?? null;
}

export function getHifzSurahStartPage(surahNumber: number): number {
  return firstPageBySurah.get(surahNumber) ?? meta.surahFirstPage[String(surahNumber)] ?? 1;
}

/** First page of a juz in the fixed 15-line mushaf (1–30). */
export function findHifzJuzStartPage(juzNumber: number): number | null {
  return juzPageRanges.get(juzNumber)?.start ?? null;
}

/** First and last fixed 15-line page of a juz (1–30). */
export function getHifzJuzPageRange(juzNumber: number): { start: number; end: number } | null {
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

  for (const line of page.lines) {
    if (line.type !== 'ayah' || line.surahNumber == null || line.ayahStart == null || line.ayahEnd == null) {
      continue;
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
    }
  }

  return marks.sort((a, b) => a.line - b.line || (a.kind === 'ruku' ? -1 : 1));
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
    return { ...line, text: prepared.text };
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
