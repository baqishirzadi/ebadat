#!/usr/bin/env node

/** Static guard rails for the Qudratullah 15-line native reader. */
const payload = require('../data/hifz15-pages.json');

function fail(message) {
  console.error(`[verify:hifz15] FAIL: ${message}`);
  process.exit(1);
}

if (payload.mushaf !== 'indopak-15-qudratullah') fail(`unexpected mushaf ${payload.mushaf}`);
if (payload.pageCount !== 610 || payload.pages.length !== 610) {
  fail(`expected 610 pages, got metadata=${payload.pageCount}, entries=${payload.pages.length}`);
}
if (payload.linesPerPage !== 15) fail(`expected 15 lines per page, got ${payload.linesPerPage}`);

const ayahs = new Set();
const surahs = new Set();
const juzStarts = new Set();
for (const [index, page] of payload.pages.entries()) {
  if (page.page !== index + 1) fail(`page order breaks at index ${index}`);
  if (!Array.isArray(page.lines) || page.lines.length !== 15) fail(`page ${page.page}: expected 15 rows`);
  if (!Number.isInteger(page.juz) || page.juz < 1 || page.juz > 30) fail(`page ${page.page}: invalid juz`);
  juzStarts.add(page.juz);
  for (const line of page.lines) {
    if (!Number.isInteger(line.line) || line.line < 1 || line.line > 15) fail(`page ${page.page}: invalid line number`);
    if (line.type === 'surah_name' && line.surahNumber) surahs.add(line.surahNumber);
    if (line.type !== 'ayah') continue;
    if (!line.surahNumber || !line.ayahStart || !line.ayahEnd || line.ayahEnd < line.ayahStart) {
      fail(`page ${page.page}, row ${line.line}: invalid ayah range`);
    }
    for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) ayahs.add(`${line.surahNumber}:${ayah}`);
  }
}
if (ayahs.size !== 6236) fail(`expected 6236 ayahs, got ${ayahs.size}`);
if (surahs.size !== 114) fail(`expected 114 surah headings, got ${surahs.size}`);
if (juzStarts.size !== 30) fail(`expected 30 juz values, got ${juzStarts.size}`);
const final = payload.pages[609];
if (!final.lines.some((line) => line.surahNumber === 114 && line.ayahEnd === 6)) fail('final page does not end at 114:6');
console.log('[verify:hifz15] PASS: 610 pages, 15 rows/page, 30 juz, 114 surah headings, 6236 ayahs.');
