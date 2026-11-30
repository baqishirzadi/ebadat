#!/usr/bin/env node
/**
 * Static guard rails for Anwar al-Quran tafsir data + wiring.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data', 'tafsir', 'anwar');
const CATALOG_PATH = path.join(ROOT, 'data', 'tafsir', 'catalog.json');
const MANIFEST_PATH = path.join(ROOT, 'data', 'tafsir', 'manifest.json');

function fail(message) {
  console.error(`[verify:anwar-tafsir] FAIL: ${message}`);
  process.exit(1);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadAyahCount(surahNumber) {
  const file = path.join(ROOT, 'data', 'surahs', `${String(surahNumber).padStart(3, '0')}.json`);
  return readJson(file).ayahs.length;
}

function assertCoverage(surahNumber, ayahCount, passages) {
  const covered = new Array(ayahCount + 1).fill(false);
  let previousEnd = 0;
  for (const passage of passages) {
    if (!Array.isArray(passage.paragraphs) || passage.paragraphs.length === 0) {
      fail(`surah ${surahNumber} passage ${passage.ayahStart}-${passage.ayahEnd} has no paragraphs`);
    }
    for (const paragraph of passage.paragraphs) {
      if (typeof paragraph !== 'string' || paragraph.trim().length < 2) {
        fail(`surah ${surahNumber} passage ${passage.ayahStart} has an empty paragraph`);
      }
      if (/عبدالرؤوف\s*مخلص/.test(paragraph) && paragraph.length < 80) {
        fail(`surah ${surahNumber} dropped author metadata into commentary`);
      }
    }
    if (passage.ayahStart < 1 || passage.ayahEnd > ayahCount || passage.ayahStart > passage.ayahEnd) {
      fail(`surah ${surahNumber} invalid range ${passage.ayahStart}-${passage.ayahEnd}`);
    }
    if (passage.ayahStart <= previousEnd) {
      fail(`surah ${surahNumber} overlapping range at ${passage.ayahStart}-${passage.ayahEnd}`);
    }
    if (passage.ayahStart > previousEnd + 1) {
      fail(`surah ${surahNumber} gap before ayah ${passage.ayahStart}`);
    }
    for (let n = passage.ayahStart; n <= passage.ayahEnd; n += 1) covered[n] = true;
    previousEnd = passage.ayahEnd;
  }
  const missing = [];
  for (let n = 1; n <= ayahCount; n += 1) {
    if (!covered[n]) missing.push(n);
  }
  if (missing.length) {
    fail(`surah ${surahNumber} missing ayahs: ${missing.slice(0, 20).join(', ')}`);
  }
}

const metaPath = path.join(DATA_DIR, 'meta.json');
if (!fs.existsSync(metaPath)) fail('missing data/tafsir/anwar/meta.json');
const meta = readJson(metaPath);
if (meta.id !== 'anwar') fail('meta.id must be anwar');
if (!/دکتور\s*عبدالرؤوف\s*مخلص/.test(meta.author || '')) {
  fail('meta.author must name دکتور عبدالرؤوف مخلص');
}
if (!Array.isArray(meta.availableSurahs) || meta.availableSurahs.length < 2) {
  fail('meta.availableSurahs must include at least Fatiha and Baqarah');
}
if (!meta.availableSurahs.includes(1) || !meta.availableSurahs.includes(2)) {
  fail('meta.availableSurahs must include Fatiha and Baqarah');
}

const jsonFiles = fs
  .readdirSync(DATA_DIR)
  .filter((name) => /^\d{3}\.json$/.test(name))
  .sort();

if (jsonFiles.length !== meta.availableSurahs.length) {
  fail(
    `meta.availableSurahs length ${meta.availableSurahs.length} != json files ${jsonFiles.length}`,
  );
}

for (const fileName of jsonFiles) {
  const surah = Number.parseInt(fileName.slice(0, 3), 10);
  if (!meta.availableSurahs.includes(surah)) {
    fail(`json ${fileName} not listed in meta.availableSurahs`);
  }
  const ayahCount = loadAyahCount(surah);
  const filePath = path.join(DATA_DIR, fileName);
  const data = readJson(filePath);
  if (data.surah !== surah) fail(`${filePath} surah mismatch`);
  if (!Array.isArray(data.intro)) fail(`surah ${surah} intro must be an array`);
  if (!Array.isArray(data.passages) || data.passages.length === 0) {
    fail(`surah ${surah} missing passages`);
  }
  assertCoverage(surah, ayahCount, data.passages);

  if (surah === 1) {
    if (!Array.isArray(data.intro) || data.intro.length === 0) {
      fail('surah 1 missing intro');
    }
    const totalChars = data.passages.reduce(
      (sum, passage) => sum + passage.paragraphs.join(' ').length,
      0,
    );
    if (totalChars < 4000) fail('Fatiha commentary looks truncated');
    const blob = JSON.stringify(data);
    if (/سوره‌را/.test(blob)) fail('Fatiha still has سوره‌را glued ZWNJ form');
    if (!/سوره را/.test(blob)) fail('Fatiha missing normalized سوره را');
    if (/ازکتاب/.test(blob)) fail('Fatiha still has ازکتاب glued form');
    if (!/از کتاب/.test(blob)) fail('Fatiha missing normalized از کتاب');
    if (/\u200c،/.test(blob)) fail('Fatiha still has ZWNJ before Arabic comma');
  }
  if (surah === 2) {
    const early = data.passages.find((passage) => passage.ayahStart === 1);
    if (!early || early.paragraphs.join(' ').length < 200) {
      fail('Baqarah ayah 1 commentary looks truncated');
    }
  }
}

const catalog = readJson(CATALOG_PATH);
const anwarCatalog = catalog.sources.find((source) => source.id === 'anwar');
if (!anwarCatalog) fail('catalog missing anwar source');
if (JSON.stringify(anwarCatalog.bundledSurahs) !== JSON.stringify([1, 2])) {
  fail('catalog anwar.bundledSurahs must remain [1, 2]');
}
if (!/دکتور\s*عبدالرؤوف\s*مخلص/.test(anwarCatalog.author || '')) {
  fail('catalog anwar.author must name دکتور عبدالرؤوف مخلص');
}
if (catalog.sources.some((source) => String(source.id).startsWith('kabuli'))) {
  fail('catalog must not include Kabuli sources');
}
const maarifCatalog = catalog.sources.find((source) => source.id === 'maarif-pashto');
if (!maarifCatalog) fail('catalog missing maarif-pashto source');

const manifest = readJson(MANIFEST_PATH);
const published = manifest.sources?.anwar?.surahs;
if (!Array.isArray(published) || published.length !== meta.availableSurahs.length) {
  fail('manifest anwar.surahs must match meta.availableSurahs');
}
for (const surah of meta.availableSurahs) {
  if (!published.includes(surah)) fail(`manifest missing published surah ${surah}`);
}
if (manifest.sources?.['kabuli-dari'] || manifest.sources?.['kabuli-pashto']) {
  fail('manifest must not list Kabuli sources');
}
if (!manifest.sources?.['maarif-pashto']) {
  fail('manifest missing maarif-pashto source entry');
}

const wiringFiles = [
  'utils/anwarTafsir.ts',
  'utils/tafsirCatalog.ts',
  'components/quran/TafsirView.tsx',
  'app/quran/[surah].tsx',
  'context/AppContext.tsx',
  'types/quran.ts',
];
for (const relative of wiringFiles) {
  const full = path.join(ROOT, relative);
  if (!fs.existsSync(full)) fail(`missing ${relative}`);
  const source = fs.readFileSync(full, 'utf8');
  if (relative.endsWith('[surah].tsx') && !source.includes('TafsirView')) {
    fail('reader screen does not mount TafsirView');
  }
  if (relative.endsWith('AppContext.tsx') && !source.includes('quranReadingMode')) {
    fail('AppContext missing quranReadingMode');
  }
  if (relative.endsWith('types/quran.ts') && !source.includes('QuranReadingMode')) {
    fail('types missing QuranReadingMode');
  }
  if (relative.endsWith('tafsirCatalog.ts')) {
    if (!source.includes("1: () => require('@/data/tafsir/anwar/001.json')")) {
      fail('tafsirCatalog missing bundled Fatiha loader');
    }
    if (!source.includes("2: () => require('@/data/tafsir/anwar/002.json')")) {
      fail('tafsirCatalog missing bundled Baqarah loader');
    }
    if (/anwar:\s*\{[^}]*3:\s*\(\)\s*=>\s*require/.test(source)) {
      fail('tafsirCatalog must not bundle surah 3+');
    }
    if (!source.includes('functions/v1/tafsir-packs')) {
      fail('tafsirCatalog must derive Cloud tafsir-packs URL');
    }
    if (source.includes('kabuli-dari') || source.includes('kabuli-pashto')) {
      fail('tafsirCatalog must not reference Kabuli sources');
    }
    if (!source.includes('maarif-pashto')) {
      fail('tafsirCatalog missing maarif-pashto source wiring');
    }
  }
}

console.log(
  `[verify:anwar-tafsir] PASS: ${meta.availableSurahs.length} surahs, author=${meta.author}, bundled=1,2`,
);
