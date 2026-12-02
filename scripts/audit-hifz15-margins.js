#!/usr/bin/env node
/**
 * Audit Indo-Pak 15-line display prep: sajdah loci, muʿānaqa margins, decorative
 * stop stripping, and header field presence across all 610 pages.
 */

const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');

function fail(message) {
  console.error(`[audit:hifz15-margins] FAIL: ${message}`);
  process.exit(1);
}

const SAJDAH_LOCI = [
  [7, 206, 1],
  [13, 15, 2],
  [16, 50, 3],
  [17, 109, 4],
  [19, 58, 5],
  [22, 18, 6],
  [22, 77, 7],
  [25, 60, 8],
  [27, 26, 9],
  [32, 15, 10],
  [38, 24, 11],
  [41, 38, 12],
  [53, 62, 13],
  [84, 21, 14],
  [96, 19, 15],
];

const payload = require(path.join(ROOT, 'data', 'hifz15-pages.json'));
const hifz16Source = fs.readFileSync(path.join(ROOT, 'utils', 'hifz16.ts'), 'utf8');
const iosView = fs.readFileSync(path.join(ROOT, 'ios', 'abadt', 'Hifz16PageView.swift'), 'utf8');
const androidView = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'afghandev', 'ebadat', 'Hifz15PageView.kt'),
  'utf8',
);
const rnView = fs.readFileSync(path.join(ROOT, 'components', 'quran', 'Hifz16View.tsx'), 'utf8');

if (!hifz16Source.includes('HIFZ_SAJDAH_LOCI') || !hifz16Source.includes("kind: 'sajdah'")) {
  fail('hifz16.ts missing sajdah loci / margin kind');
}
if (!hifz16Source.includes("kind: 'muanaqa'") || !hifz16Source.includes('معانقة')) {
  fail('hifz16.ts missing muanaqa margin kind');
}
if (!hifz16Source.includes('injectSajdahAndStripDecorative') || !hifz16Source.includes('\\u06E9')) {
  fail('hifz16.ts must inject U+06E9 and strip decorative stops');
}

// Header order: juz left, page center, surah right (RTL mushaf).
if (!iosView.includes('Single-row header: الجزء left | page center | surah right')) {
  fail('iOS header comment should describe juz | page | surah');
}
if (!androidView.includes('Header: الجزء left | page center | surah right')) {
  fail('Android header should document juz | page | surah order');
}
if (!rnView.includes('metaSurahRight') || !rnView.includes('metaCenter') || !rnView.includes('metaJuzLeft')) {
  fail('RN meta band should use juz-left / page-center / surah-right thirds');
}

if (!iosView.includes('drawSajdahMarginMark') || !iosView.includes('drawMuanaqaDots')) {
  fail('iOS missing sajdah margin or muanaqa three-dot paint');
}
if (!androidView.includes('drawMuanaqaDots') || !androidView.includes('drawSideNoteMark')) {
  fail('Android missing muanaqa dots or side note margin paint');
}
if (!rnView.includes('MuanaqaDots') || !rnView.includes("mark.kind === 'sajdah'")) {
  fail('RN missing MuanaqaDots or sajdah margin rendering');
}
if (!iosView.includes('isDecorativeStopMark') || !androidView.includes('0x06EA..0x06ED')) {
  fail('native prepare must skip U+06EA–U+06ED (Ghashiyah ؕ۫ fix)');
}

// Source still has no raw U+06E9; display layer injects them.
let rawSajdah = 0;
let muanaqaLines = 0;
const pagesByAyah = new Map();
for (const page of payload.pages) {
  for (const line of page.lines) {
    if (line.type !== 'ayah' || !line.text) continue;
    if (line.text.includes('\u06E9')) rawSajdah += 1;
    if (line.text.includes('\u06DB')) muanaqaLines += 1;
    if (line.surahNumber == null || line.ayahStart == null || line.ayahEnd == null) continue;
    for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) {
      const key = `${line.surahNumber}:${ayah}`;
      const pages = pagesByAyah.get(key) ?? [];
      if (pages[pages.length - 1] !== page.page) pages.push(page.page);
      pagesByAyah.set(key, pages);
    }
  }
}
if (rawSajdah !== 0) fail(`expected 0 raw U+06E9 in source JSON, found ${rawSajdah}`);
if (muanaqaLines < 20) fail(`expected many muanaqa source lines, found ${muanaqaLines}`);

for (const [surah, ayah, index] of SAJDAH_LOCI) {
  const pages = pagesByAyah.get(`${surah}:${ayah}`);
  if (!pages || pages.length === 0) fail(`sajdah ${index} (${surah}:${ayah}) missing from mushaf`);
  if (!hifz16Source.includes(`surah: ${surah}, ayah: ${ayah}, index: ${index}`)) {
    fail(`HIFZ_SAJDAH_LOCI missing ${surah}:${ayah} #${index}`);
  }
}

// Spot-check Ghashiyah 88:21 source still carries ط + decorative companion.
const page598 = payload.pages[597];
const line7 = page598.lines.find((line) => line.line === 7);
if (!line7?.text?.includes('فَذَكِّرْ') || !line7.text.includes('\u0615') || !line7.text.includes('\u06EB')) {
  fail('page 598 L7 should contain فذكر + U+0615 + U+06EB in source');
}

console.log(
  `[audit:hifz15-margins] PASS: 15 sajdah loci mapped, ${muanaqaLines} muanaqa source hits, header/paint guards OK`,
);
console.log(
  '[audit:hifz15-margins] Tip: run `npx tsx scripts/audit-hifz15-display.ts` for full display-layer coverage.',
);