#!/usr/bin/env node
/**
 * Static guard rails for Pashto Mokhtasar tafsir data + wiring.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data', 'tafsir', 'mokhtasar-pashto');
const CATALOG_PATH = path.join(ROOT, 'data', 'tafsir', 'catalog.json');
const MANIFEST_PATH = path.join(ROOT, 'data', 'tafsir', 'manifest.json');

function fail(message) {
  console.error(`[verify:mokhtasar-pashto-tafsir] FAIL: ${message}`);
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
      if (/<[^>]+>/.test(paragraph)) {
        fail(`surah ${surahNumber} passage ${passage.ayahStart} still contains HTML`);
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
if (!fs.existsSync(metaPath)) fail('missing data/tafsir/mokhtasar-pashto/meta.json');
const meta = readJson(metaPath);
if (meta.id !== 'mokhtasar-pashto') fail('meta.id must be mokhtasar-pashto');
if (meta.language !== 'pashto') fail('meta.language must be pashto');
if (!/مرکز\s*تفسیر/.test(meta.author || '')) {
  fail('meta.author must name مرکز تفسیر');
}
if (!Array.isArray(meta.availableSurahs) || meta.availableSurahs.length !== 114) {
  fail('meta.availableSurahs must list all 114 surahs');
}
for (let n = 1; n <= 114; n += 1) {
  if (!meta.availableSurahs.includes(n)) fail(`meta.availableSurahs missing surah ${n}`);
}

const jsonFiles = fs
  .readdirSync(DATA_DIR)
  .filter((name) => /^\d{3}\.json$/.test(name))
  .sort();

if (jsonFiles.length !== 114) {
  fail(`expected 114 surah JSON files, found ${jsonFiles.length}`);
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
  if (data.source !== 'mokhtasar-pashto') fail(`surah ${surah} source must be mokhtasar-pashto`);
  if (data.language !== 'pashto') fail(`surah ${surah} language must be pashto`);
  if (!Array.isArray(data.intro)) fail(`surah ${surah} intro must be an array`);
  if (!Array.isArray(data.passages) || data.passages.length === 0) {
    fail(`surah ${surah} missing passages`);
  }
  assertCoverage(surah, ayahCount, data.passages);

  if (surah === 1) {
    const totalChars = data.passages.reduce(
      (sum, passage) => sum + passage.paragraphs.join(' ').length,
      0,
    );
    if (totalChars < 400) fail('Fatiha commentary looks truncated');
    const blob = data.passages.map((p) => p.paragraphs.join(' ')).join(' ');
    if (!/الله/.test(blob)) fail('Fatiha missing expected Pashto/Arabic الله');
  }
  if (surah === 2) {
    const early = data.passages.find((passage) => passage.ayahStart === 1);
    if (!early || early.paragraphs.join(' ').length < 80) {
      fail('Baqarah ayah 1 commentary looks truncated');
    }
  }
}

const catalog = readJson(CATALOG_PATH);
const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);
const mokhtasarCatalog = catalog.sources.find((source) => source.id === 'mokhtasar-pashto');
if (!mokhtasarCatalog) fail('catalog missing mokhtasar-pashto source');
if (JSON.stringify(mokhtasarCatalog.bundledSurahs) !== JSON.stringify(ALL_SURAHS)) {
  fail('catalog mokhtasar-pashto.bundledSurahs must be 1..114');
}
if (catalog.sources.some((source) => source.id === 'maarif-pashto')) {
  fail('catalog must not include retired maarif-pashto');
}
if (catalog.sources.some((source) => String(source.id).startsWith('kabuli'))) {
  fail('catalog must not include Kabuli sources');
}

const manifest = readJson(MANIFEST_PATH);
const published = manifest.sources?.['mokhtasar-pashto']?.surahs;
if (!Array.isArray(published) || published.length !== 114) {
  fail('manifest mokhtasar-pashto.surahs must list all 114 surahs');
}
for (let n = 1; n <= 114; n += 1) {
  if (!published.includes(n)) fail(`manifest missing published surah ${n}`);
}
if (manifest.sources?.['maarif-pashto']) {
  fail('manifest must not list retired maarif-pashto');
}

const wiringFiles = [
  'utils/tafsirCatalog.ts',
  'utils/tafsirBundledLoaders.generated.ts',
  'components/quran/TafsirView.tsx',
  'types/quran.ts',
  'utils/i18n/messages/quran.ts',
];
for (const relative of wiringFiles) {
  const full = path.join(ROOT, relative);
  if (!fs.existsSync(full)) fail(`missing ${relative}`);
  const source = fs.readFileSync(full, 'utf8');
  if (source.includes('maarif-pashto')) {
    fail(`${relative} still references retired maarif-pashto`);
  }
  if (relative.endsWith('tafsirCatalog.ts')) {
    if (!source.includes('mokhtasar-pashto')) {
      fail('tafsirCatalog missing mokhtasar-pashto');
    }
    if (!source.includes('bundledTafsirLoaders')) {
      fail('tafsirCatalog missing bundledTafsirLoaders import');
    }
    if (source.includes('tafsirDownloadService') || source.includes('functions/v1/tafsir-packs')) {
      fail('tafsirCatalog must not use remote download path');
    }
  }
  if (relative.endsWith('tafsirBundledLoaders.generated.ts')) {
    const mokhtasarRequires = (source.match(/data\/tafsir\/mokhtasar-pashto\/\d{3}\.json/g) || []).length;
    if (mokhtasarRequires !== 114) {
      fail(`bundled Mokhtasar loaders expected 114, found ${mokhtasarRequires}`);
    }
  }
  if (relative.endsWith('TafsirView.tsx')) {
    if (source.includes('downloadTafsirSurah') || source.includes('tafsirDownloadService')) {
      fail('TafsirView must not depend on remote tafsir downloads');
    }
  }
  if (relative.endsWith('quran.ts') && relative.includes('messages')) {
    if (!source.includes('quran.tafsir.source.mokhtasar-pashto')) {
      fail('i18n missing mokhtasar-pashto source label');
    }
  }
}

if (fs.existsSync(path.join(ROOT, 'data', 'tafsir', 'maarif-pashto'))) {
  fail('retired data/tafsir/maarif-pashto directory must be removed');
}
if (fs.existsSync(path.join(ROOT, 'scripts', 'build-maarif-pashto-tafsir.js'))) {
  fail('retired scripts/build-maarif-pashto-tafsir.js must be removed');
}
if (fs.existsSync(path.join(ROOT, 'utils', 'tafsirDownloadService.ts'))) {
  fail('retired utils/tafsirDownloadService.ts must be removed');
}

console.log(
  `[verify:mokhtasar-pashto-tafsir] PASS: ${meta.availableSurahs.length} surahs, author=${meta.author}, bundled=1..114`,
);
