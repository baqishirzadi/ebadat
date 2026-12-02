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

const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

const catalog = readJson(CATALOG_PATH);
const anwarCatalog = catalog.sources.find((source) => source.id === 'anwar');
if (!anwarCatalog) fail('catalog missing anwar source');
if (JSON.stringify(anwarCatalog.bundledSurahs) !== JSON.stringify(ALL_SURAHS)) {
  fail('catalog anwar.bundledSurahs must be 1..114');
}
if (!/دکتور\s*عبدالرؤوف\s*مخلص/.test(anwarCatalog.author || '')) {
  fail('catalog anwar.author must name دکتور عبدالرؤوف مخلص');
}
if (catalog.sources.some((source) => String(source.id).startsWith('kabuli'))) {
  fail('catalog must not include Kabuli sources');
}
const mokhtasarCatalog = catalog.sources.find((source) => source.id === 'mokhtasar-pashto');
if (!mokhtasarCatalog) fail('catalog missing mokhtasar-pashto source');
if (catalog.sources.some((source) => source.id === 'maarif-pashto')) {
  fail('catalog must not include retired maarif-pashto source');
}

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
if (manifest.sources?.['maarif-pashto']) {
  fail('manifest must not list retired maarif-pashto source');
}
if (!manifest.sources?.['mokhtasar-pashto']) {
  fail('manifest missing mokhtasar-pashto source entry');
}

const wiringFiles = [
  'utils/anwarTafsir.ts',
  'utils/tafsirCatalog.ts',
  'utils/tafsirBundledLoaders.generated.ts',
  'components/quran/TafsirView.tsx',
  'app/quran/[surah].tsx',
  'context/AppContext.tsx',
  'types/quran.ts',
];
for (const relative of wiringFiles) {
  const full = path.join(ROOT, relative);
  if (!fs.existsSync(full)) fail(`missing ${relative}`);
  const source = fs.readFileSync(full, 'utf8');
  if (relative.endsWith('[surah].tsx')) {
    if (!source.includes('TafsirView')) {
      fail('reader screen does not mount TafsirView');
    }
    if (!source.includes('forcedScrollTarget') || !source.includes('setForcedScrollTarget')) {
      fail('reader must keep forcedScrollTarget for tafsir/translation mode switches');
    }
    if (!source.includes('scrollSurahNumber') || !source.includes('scrollInitialAyah')) {
      fail('reader must mount tafsir/translation from forced scroll target while params settle');
    }
    if (!source.includes('audioOnSurah')) {
      fail('openTafsirForAyah must preserve playback UI for any active ayah in the surah');
    }
  }
  if (relative.endsWith('AppContext.tsx') && !source.includes('quranReadingMode')) {
    fail('AppContext missing quranReadingMode');
  }
  if (relative.endsWith('types/quran.ts') && !source.includes('QuranReadingMode')) {
    fail('types missing QuranReadingMode');
  }
  if (relative.endsWith('TafsirView.tsx')) {
    if (source.includes('tafsirDownloadService') || source.includes('downloadTafsirSurah')) {
      fail('TafsirView must not depend on remote tafsir downloads');
    }
    if (!source.includes('openSeedPlayingRef') || !source.includes('requestFollowAyah')) {
      fail('TafsirView must seed open-target vs playing ayah and retry follow scrolls');
    }
  }
  if (relative.endsWith('tafsirCatalog.ts')) {
    if (!source.includes('bundledTafsirLoaders')) {
      fail('tafsirCatalog must import bundledTafsirLoaders');
    }
    if (source.includes('functions/v1/tafsir-packs') || source.includes('expo-file-system')) {
      fail('tafsirCatalog must be local-bundled only (no remote/FS download path)');
    }
    if (source.includes('kabuli-dari') || source.includes('kabuli-pashto')) {
      fail('tafsirCatalog must not reference Kabuli sources');
    }
    if (!source.includes('mokhtasar-pashto')) {
      fail('tafsirCatalog missing mokhtasar-pashto source wiring');
    }
  }
  if (relative.endsWith('tafsirBundledLoaders.generated.ts')) {
    if (!source.includes("require('@/data/tafsir/anwar/001.json')")) {
      fail('bundled loaders missing Anwar Fatiha');
    }
    if (!source.includes("require('@/data/tafsir/anwar/114.json')")) {
      fail('bundled loaders missing Anwar 114');
    }
    if (!source.includes("require('@/data/tafsir/mokhtasar-pashto/001.json')")) {
      fail('bundled loaders missing Mokhtasar Fatiha');
    }
    if (!source.includes("require('@/data/tafsir/mokhtasar-pashto/114.json')")) {
      fail('bundled loaders missing Mokhtasar 114');
    }
    const anwarRequires = (source.match(/data\/tafsir\/anwar\/\d{3}\.json/g) || []).length;
    const mokhtasarRequires = (source.match(/data\/tafsir\/mokhtasar-pashto\/\d{3}\.json/g) || []).length;
    if (anwarRequires !== 114) fail(`bundled Anwar loaders expected 114, found ${anwarRequires}`);
    if (mokhtasarRequires !== 114) {
      fail(`bundled Mokhtasar loaders expected 114, found ${mokhtasarRequires}`);
    }
  }
}

if (fs.existsSync(path.join(ROOT, 'utils', 'tafsirDownloadService.ts'))) {
  fail('retired utils/tafsirDownloadService.ts must be removed');
}

console.log(
  `[verify:anwar-tafsir] PASS: ${meta.availableSurahs.length} surahs, author=${meta.author}, bundled=1..114`,
);
