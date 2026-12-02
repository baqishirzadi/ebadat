/**
 * Full-Quran display-layer audit for sajdah / muʿānaqa / Ghashiyah 88:21.
 * Run: npx tsx scripts/audit-hifz15-display.ts
 */

import {
  getHifzPage,
  HIFZ_SAJDAH_LOCI,
  HIFZ16_PAGE_COUNT,
  toHifzDisplayPage,
} from '../utils/hifz16';

function fail(message: string): never {
  console.error(`[audit:hifz15-display] FAIL: ${message}`);
  process.exit(1);
}

let sajdahInText = 0;
let sajdahMargins = 0;

for (const locus of HIFZ_SAJDAH_LOCI) {
  let lastPage: number | null = null;
  for (let pageNumber = 1; pageNumber <= HIFZ16_PAGE_COUNT; pageNumber += 1) {
    const page = getHifzPage(pageNumber);
    if (!page) continue;
    if (
      page.lines.some(
        (line) =>
          line.type === 'ayah' &&
          line.surahNumber === locus.surah &&
          line.ayahStart != null &&
          line.ayahStart <= locus.ayah &&
          (line.ayahEnd ?? 0) >= locus.ayah,
      )
    ) {
      lastPage = pageNumber;
    }
  }
  if (lastPage == null) fail(`sajdah ${locus.index} (${locus.surah}:${locus.ayah}) not found`);
  const display = toHifzDisplayPage(getHifzPage(lastPage)!);
  const hasText = display.lines.some(
    (line) =>
      Boolean(line.text?.includes('\u06E9')) &&
      line.surahNumber === locus.surah &&
      (line.ayahStart ?? 0) <= locus.ayah &&
      (line.ayahEnd ?? 0) >= locus.ayah,
  );
  const hasMargin = display.marginMarks.some(
    (mark) => mark.kind === 'sajdah' && mark.index === locus.index,
  );
  if (hasText) sajdahInText += 1;
  if (hasMargin) sajdahMargins += 1;
  if (!hasText || !hasMargin) {
    fail(
      `sajdah ${locus.index} (${locus.surah}:${locus.ayah}) on p${lastPage}: text=${hasText} margin=${hasMargin}`,
    );
  }
}

let muanaqaSource = 0;
let muanaqaNotes = 0;
for (let pageNumber = 1; pageNumber <= HIFZ16_PAGE_COUNT; pageNumber += 1) {
  const page = getHifzPage(pageNumber);
  if (!page) continue;
  const hits = page.lines.filter((line) => line.text?.includes('\u06DB')).length;
  if (!hits) continue;
  muanaqaSource += hits;
  const display = toHifzDisplayPage(page);
  const notes = display.marginMarks.filter((mark) => mark.kind === 'muanaqa').length;
  muanaqaNotes += notes;
  if (notes < 1) fail(`page ${pageNumber}: has U+06DB but no معانقة margin note`);
}

const ghashiyah = toHifzDisplayPage(getHifzPage(598)!).lines.find((line) => line.line === 7);
if (!ghashiyah?.text?.includes('\u0615') || ghashiyah.text.includes('\u06EB')) {
  fail('88:21 display must keep ط (U+0615) and strip U+06EB');
}

const page2 = toHifzDisplayPage(getHifzPage(2)!);
if (!page2.headerSurahName) fail('page 2 missing headerSurahName');
if (!page2.marginMarks.some((mark) => mark.kind === 'muanaqa')) {
  fail('page 2 should carry a muanaqa margin note');
}

console.log(
  `[audit:hifz15-display] PASS: sajdah ${sajdahInText}/15 text + ${sajdahMargins}/15 margin, muanaqa source=${muanaqaSource} notes=${muanaqaNotes}, 88:21 OK`,
);
