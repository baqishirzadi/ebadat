#!/usr/bin/env node
/**
 * Re-run Dari editorial polish on every Anwar tafsir JSON surah.
 * Safe, mechanical fixes only (punctuation, quotes, spaced OCR compounds).
 */

const fs = require('fs');
const path = require('path');
const { normalizeDariTafsirText } = require('./lib/normalizeDariTafsirText');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'tafsir', 'anwar');

const GLITCH_PATTERNS = [
  'بر ابر',
  'در خواست',
  'به ترین',
  'می‌با شد',
  'می با شد',
  'بر ساند',
  'اونیست',
  'قرارگرفته',
  'در بر داشتن',
  ' «.',
  '«. ',
];

function listSurahFiles() {
  return fs
    .readdirSync(DIR)
    .filter((name) => /^\d{3}\.json$/.test(name))
    .sort();
}

function collectParagraphs(data) {
  const out = [];
  for (const line of data.intro || []) out.push(line);
  for (const passage of data.passages || []) {
    for (const line of passage.paragraphs || []) out.push(line);
  }
  return out;
}

function mapParagraphs(data, mapper) {
  return {
    ...data,
    intro: (data.intro || []).map(mapper).filter((line) => line.length > 0),
    passages: (data.passages || []).map((passage) => ({
      ...passage,
      paragraphs: (passage.paragraphs || [])
        .map(mapper)
        .filter((line) => line.length > 0),
    })),
  };
}

function metrics(paragraphs) {
  let noEndPunct = 0;
  let orphanQuotes = 0;
  let endsWithColon = 0;
  const glitches = Object.fromEntries(GLITCH_PATTERNS.map((p) => [p, 0]));

  for (const raw of paragraphs) {
    const t = String(raw || '').trim();
    if (!t) continue;
    if (t.endsWith(':')) endsWithColon += 1;
    if (!/[.!?؟۔]$/.test(t) && !t.endsWith(':') && t.length > 40) noEndPunct += 1;
    const open = (t.match(/«/g) || []).length;
    const close = (t.match(/»/g) || []).length;
    if (open !== close) orphanQuotes += 1;
    for (const pattern of GLITCH_PATTERNS) {
      if (t.includes(pattern)) glitches[pattern] += 1;
    }
  }

  return {
    paragraphs: paragraphs.length,
    noEndPunct,
    orphanQuotes,
    endsWithColon,
    glitches,
  };
}

function main() {
  const files = listSurahFiles();
  if (files.length !== 114) {
    console.warn(`[polish-anwar] expected 114 surah files, found ${files.length}`);
  }

  const beforeParas = [];
  const afterParas = [];
  let changedFiles = 0;
  let changedParas = 0;

  for (const file of files) {
    const filePath = path.join(DIR, file);
    const original = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    beforeParas.push(...collectParagraphs(original));

    const polished = mapParagraphs(original, (line) => {
      const next = normalizeDariTafsirText(line, { ensurePeriod: true });
      if (next !== String(line || '').trim()) changedParas += 1;
      return next;
    });

    afterParas.push(...collectParagraphs(polished));

    const beforeJson = JSON.stringify(original);
    const afterJson = `${JSON.stringify(polished, null, 2)}\n`;
    if (beforeJson !== JSON.stringify(polished)) {
      fs.writeFileSync(filePath, afterJson, 'utf8');
      changedFiles += 1;
    }
  }

  const before = metrics(beforeParas);
  const after = metrics(afterParas);

  console.log('[polish-anwar] DONE');
  console.log(`  files changed: ${changedFiles}/${files.length}`);
  console.log(`  paragraphs touched: ${changedParas}`);
  console.log('  before:', JSON.stringify({
    paragraphs: before.paragraphs,
    noEndPunct: before.noEndPunct,
    orphanQuotes: before.orphanQuotes,
    glitches: before.glitches,
  }));
  console.log('  after:', JSON.stringify({
    paragraphs: after.paragraphs,
    noEndPunct: after.noEndPunct,
    orphanQuotes: after.orphanQuotes,
    glitches: after.glitches,
  }));
}

main();
