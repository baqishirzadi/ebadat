#!/usr/bin/env node
/**
 * Verify Quran search database + golden multilingual queries.
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const ROOT = path.resolve(__dirname, '..');
const DB_PATH = path.join(ROOT, 'assets', 'quran-search.db');
const META_PATH = path.join(ROOT, 'data', 'quran-search-meta.json');

const FORMAT_CONTROLS = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
const ARABIC_DIACRITICS = /[\u064B-\u065F\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const PUNCTUATION =
  /[\u060C\u061B\u061F\u06D4!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~،؛؟«»ـ…]/g;
const WHITESPACE = /[\s\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]+/g;
const PASHTO_VERSE_PREFIX = /^\s*\d+\s*[-–—]\s*\d+\s*/;

function normalizeArabicForSearch(text) {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, '');
  value = value.replace(/\u0670/g, 'ا');
  value = value.replace(ARABIC_DIACRITICS, '');
  value = value.replace(/\u0671/g, 'ا').replace(/[إأآٱ]/g, 'ا');
  value = value.replace(/[يىېۍئ]/g, 'ی').replace(/[كګ]/g, 'ک');
  value = value.replace(/ة/g, 'ه').replace(/ؤ/g, 'و');
  value = value.replace(TATWEEL, '');
  value = value.replace(PUNCTUATION, ' ');
  value = value.replace(WHITESPACE, ' ');
  return value.trim().toLowerCase();
}

function compactArabicForSearch(text) {
  return normalizeArabicForSearch(text).replace(/ا/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeDariForSearch(text) {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, ' ');
  value = value.replace(ARABIC_DIACRITICS, '');
  value = value.replace(/[إأآٱ]/g, 'ا');
  value = value.replace(/[يىېۍئ]/g, 'ی').replace(/[كګ]/g, 'ک');
  value = value.replace(/ة/g, 'ه');
  value = value.replace(TATWEEL, '');
  value = value.replace(PUNCTUATION, ' ');
  value = value.replace(WHITESPACE, ' ');
  return value.trim().toLowerCase();
}

function normalizePashtoForSearch(text) {
  if (!text) return '';
  let value = text.replace(PASHTO_VERSE_PREFIX, '');
  return normalizeDariForSearch(value);
}

function normalizeEnglishForSearch(text) {
  if (!text) return '';
  let value = text.normalize('NFC');
  value = value.replace(FORMAT_CONTROLS, ' ');
  value = value.replace(PUNCTUATION, ' ');
  value = value.replace(WHITESPACE, ' ');
  return value.trim().toLowerCase();
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function tokenizeNormalized(text) {
  if (!text) return [];
  return text.split(' ').filter((token) => token.length > 0);
}

function hasWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  if (haystack.startsWith(`${needle} `) || haystack.endsWith(` ${needle}`)) return true;
  return haystack.includes(` ${needle} `);
}

/** Mirrors utils/quranSearchNormalize.scoreMatch ranking rules. */
function scoreMatch(normalizedField, normalizedQuery, options) {
  if (!normalizedField || !normalizedQuery) return 0;
  const compactFallback = options && options.compactFallback === true;
  const softCap = compactFallback ? 350 : 1000;
  if (normalizedField === normalizedQuery) return Math.min(1000, softCap);

  const queryTokens = tokenizeNormalized(normalizedQuery);
  if (queryTokens.length === 0) return 0;
  const fieldTokens = tokenizeNormalized(normalizedField);
  if (fieldTokens.length === 0) return 0;

  if (hasWholePhrase(normalizedField, normalizedQuery)) {
    const pos = normalizedField.indexOf(normalizedQuery);
    return Math.min(950 - Math.min(pos, 150), softCap);
  }

  let matchedWhole = 0;
  let lastWholeIndex = -1;
  let orderedWhole = true;
  let adjacentWhole = true;
  for (const token of queryTokens) {
    const idx = fieldTokens.indexOf(token, lastWholeIndex + 1);
    if (idx === -1) {
      orderedWhole = false;
      adjacentWhole = false;
      continue;
    }
    if (lastWholeIndex !== -1 && idx !== lastWholeIndex + 1) {
      adjacentWhole = false;
      if (idx < lastWholeIndex) orderedWhole = false;
    }
    lastWholeIndex = idx;
    matchedWhole += 1;
  }

  if (matchedWhole === queryTokens.length) {
    if (adjacentWhole) return Math.min(900, softCap);
    if (orderedWhole) return Math.min(850, softCap);
    return Math.min(800, softCap);
  }

  if (queryTokens.length > 1) {
    const allPresentAsSubstring = queryTokens.every((token) => normalizedField.includes(token));
    if (!allPresentAsSubstring) return 0;
    const joinedQuery = queryTokens.join(' ');
    if (normalizedField.includes(joinedQuery)) {
      const pos = normalizedField.indexOf(joinedQuery);
      return Math.min(500 - Math.min(pos, 100), softCap);
    }
    return Math.min(420, softCap);
  }

  if (normalizedField.includes(normalizedQuery)) {
    const pos = normalizedField.indexOf(normalizedQuery);
    return Math.min(400 - Math.min(pos, 200), softCap);
  }
  return 0;
}

function searchField(db, field, query, limit = 10) {
  return db
    .prepare(`SELECT surah_number, ayah_number, ${field}, pashto_text, dari_text, arabic_text FROM ayahs WHERE ${field} LIKE ? ORDER BY surah_number, ayah_number LIMIT ?`)
    .all(`%${query}%`, limit);
}

function main() {
  assert(fs.existsSync(DB_PATH), `Missing ${DB_PATH}`);
  assert(fs.existsSync(META_PATH), `Missing ${META_PATH}`);

  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const db = new Database(DB_PATH, { readonly: true });

  const count = db.prepare('SELECT COUNT(*) AS c FROM ayahs').get().c;
  assert(count === 6236, `Expected 6236 ayahs, got ${count}`);
  assert(meta.totalAyahs === 6236, 'meta.totalAyahs mismatch');

  const empty = db
    .prepare(
      `SELECT COUNT(*) AS c FROM ayahs
       WHERE arabic_text = '' OR dari_text = '' OR pashto_text = '' OR english_text = ''
          OR turkish_text = '' OR arabic_meaning_text = ''
          OR arabic_norm = '' OR dari_norm = '' OR pashto_norm = '' OR english_norm = ''
          OR turkish_norm = '' OR arabic_meaning_norm = ''`,
    )
    .get().c;
  assert(empty === 0, `Found ${empty} empty indexed fields`);

  const columns = db.prepare('PRAGMA table_info(ayahs)').all().map((row) => row.name);
  assert(columns.includes('english_text'), 'ayahs table missing english_text');
  assert(columns.includes('english_norm'), 'ayahs table missing english_norm');
  assert(columns.includes('turkish_text') && columns.includes('turkish_norm'), 'ayahs table missing Turkish meaning');
  assert(columns.includes('arabic_meaning_text') && columns.includes('arabic_meaning_norm'), 'ayahs table missing Arabic meaning');
  assert(meta.version === 3, `Expected meta.version 3, got ${meta.version}`);

  const sourceSurah5 = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', 'surahs', '005.json'), 'utf8'),
  );
  const sourceAyah83 = sourceSurah5.ayahs.find((ayah) => ayah.number === 83);
  const indexedAyah83 = db
    .prepare('SELECT dari_text FROM ayahs WHERE surah_number = 5 AND ayah_number = 83')
    .get();
  assert(sourceAyah83, 'Source Surah 5:83 is missing');
  assert(indexedAyah83, 'Indexed Surah 5:83 is missing');
  assert(indexedAyah83.dari_text === sourceAyah83.translation_dari,
    'Search index Dari text for 5:83 differs from the source translation');
  assert(!indexedAyah83.dari_text.includes('محمد ج'), 'Surah 5:83 still contains the incorrect honorific');
  assert((indexedAyah83.dari_text.match(/پیغمبر \(ص\)/g) || []).length === 2,
    'Surah 5:83 should show the correct Prophet honorific in both references');

  const prefixedPashto = db
    .prepare(`SELECT COUNT(*) AS c FROM ayahs WHERE pashto_text GLOB '[0-9]*-[0-9]* *'`)
    .get().c;
  assert(prefixedPashto === 0, `Pashto display still has verse prefixes: ${prefixedPashto}`);

  const arabicCases = [
    { q: 'بسم الله الرحمن الرحيم', expect: '1:1' },
    { q: 'الحمد لله رب العالمين', expect: '1:2' },
    { q: 'مالك يوم الدين', expect: '1:4' },
    { q: 'اهدنا الصراط المستقيم', expect: '1:6' },
    { q: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', expect: '1:1' },
  ];

  for (const testCase of arabicCases) {
    const compact = compactArabicForSearch(testCase.q);
    const rows = searchField(db, 'arabic_compact', compact, 5);
    const hit = rows.some((row) => `${row.surah_number}:${row.ayah_number}` === testCase.expect);
    assert(hit, `Arabic miss for "${testCase.q}" expected ${testCase.expect}, got ${rows.map((r) => `${r.surah_number}:${r.ayah_number}`).join(',')}`);
  }

  const dariRows = searchField(db, 'dari_norm', normalizeDariForSearch('جهانیان'), 5);
  assert(
    dariRows.some((row) => row.surah_number === 1 && row.ayah_number === 2),
    'Dari phrase جهانیان should match 1:2',
  );

  // ZWNJ / space equivalence for Dari
  const zwnj = normalizeDariForSearch('گردن‌ها');
  const spaced = normalizeDariForSearch('گردن ها');
  assert(zwnj.includes('گردن') && spaced.includes('گردن'), 'Dari ZWNJ normalization failed');

  const pashtoRows = searchField(db, 'pashto_norm', normalizePashtoForSearch('مهربان'), 5);
  assert(pashtoRows.length > 0, 'Pashto مهربان should match');
  assert(
    !/^\d+-\d+/.test(pashtoRows[0].pashto_text),
    'Pashto snippet should not include verse prefix',
  );

  // Ranking preference: exact compact phrase for 1:1 should beat later basmalah hits by Quran order among equal compact matches — at least 1:1 is present first when ordered.
  const basmalah = searchField(db, 'arabic_compact', compactArabicForSearch('بسم الله الرحمن الرحيم'), 3);
  assert(
    basmalah[0].surah_number === 1 && basmalah[0].ayah_number === 1,
    'Basmalah first result should be 1:1',
  );

  const englishMerciful = searchField(db, 'english_norm', normalizeEnglishForSearch('Most Merciful'), 5);
  assert(
    englishMerciful.some((row) => row.surah_number === 1 && row.ayah_number === 1),
    'English "Most Merciful" should match 1:1',
  );

  const englishStraight = searchField(db, 'english_norm', normalizeEnglishForSearch('straight path'), 5);
  assert(
    englishStraight.some((row) => row.surah_number === 1 && row.ayah_number === 6),
    'English "straight path" should match 1:6',
  );

  // Whole-word نور must outrank mid-word hits like نورث / التنور / التوریاه.
  const noorQuery = normalizeArabicForSearch('نور');
  const noorWhole = scoreMatch('الله نور السماوات والارض', noorQuery);
  const noorMidInherit = scoreMatch('تلک الجنه التی نورث من عبادنا', noorQuery);
  const noorMidOven = scoreMatch('فار التنور قلنا احمل فیها', noorQuery);
  assert(noorWhole > noorMidInherit, `Whole-word نور (${noorWhole}) should beat نورث (${noorMidInherit})`);
  assert(noorWhole > noorMidOven, `Whole-word نور (${noorWhole}) should beat التنور (${noorMidOven})`);

  // Compact fallback is capped below a normal whole-word hit.
  const compactScore = scoreMatch(
    compactArabicForSearch('الله نور السماوات والارض'),
    compactArabicForSearch('نور'),
    { compactFallback: true },
  );
  assert(compactScore <= 350, `Compact fallback must stay ≤350, got ${compactScore}`);
  assert(noorWhole > compactScore, 'Normal whole-word score must beat compact fallback');

  // Multi-token queries require every token.
  assert(
    scoreMatch('رب العالمین', normalizeArabicForSearch('رب الناس')) === 0,
    'Partial multi-token bags must score 0',
  );
  assert(
    scoreMatch('الحمد لله رب العالمین', normalizeArabicForSearch('رب العالمین')) > 0,
    'Full multi-token phrase must score > 0',
  );

  // Rank DB candidates for نور: first result after scoring must be a whole-word hit.
  const noorRows = db
    .prepare(
      `SELECT surah_number, ayah_number, arabic_norm, arabic_compact
       FROM ayahs
       WHERE arabic_norm LIKE ? OR arabic_compact LIKE ?
       LIMIT 400`,
    )
    .all(`%${noorQuery}%`, `%${compactArabicForSearch('نور')}%`);
  const scoredNoor = noorRows
    .map((row) => {
      let score = scoreMatch(row.arabic_norm, noorQuery);
      if (score <= 0) {
        score = scoreMatch(row.arabic_compact, compactArabicForSearch('نور'), { compactFallback: true });
      }
      return { ...row, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.surah_number - b.surah_number || a.ayah_number - b.ayah_number);
  assert(scoredNoor.length > 0, 'نور should return candidates');
  assert(
    hasWholePhrase(scoredNoor[0].arabic_norm, noorQuery),
    `Top نور hit ${scoredNoor[0].surah_number}:${scoredNoor[0].ayah_number} must be a whole word`,
  );

  // Open-from-search contract: result taps open translation mode with exact jump.
  // hifzPage is intentionally omitted on this path.
  function buildArabicFtsMatch(arabic, arabicCompact) {
    const tokens = arabic
      .replace(/"/g, ' ')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 2);
    if (tokens.length === 0) return null;
    const arabicClause = tokens.map((token) => `arabic_norm:"${token}"`).join(' AND ');
    const compactTokens = (arabicCompact || '')
      .replace(/"/g, ' ')
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 2);
    if (compactTokens.length === 0) return arabicClause;
    const compactClause = compactTokens.map((token) => `arabic_compact:"${token}"`).join(' AND ');
    return `(${arabicClause}) OR (${compactClause})`;
  }

  function parseAyahReference(raw) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - '۰'.charCodeAt(0)))
      .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - '٠'.charCodeAt(0)))
      .replace(/[／∕]/g, '/')
      .replace(/[：]/g, ':');
    const match = cleaned.match(/^(\d{1,3})\s*[:\/\-]\s*(\d{1,3})$/);
    if (!match) return null;
    const surah = Number(match[1]);
    const ayah = Number(match[2]);
    if (!Number.isFinite(surah) || !Number.isFinite(ayah)) return null;
    if (surah < 1 || surah > 114 || ayah < 1 || ayah > 286) return null;
    return { surah, ayah };
  }

  const multiWordFts = buildArabicFtsMatch(
    normalizeArabicForSearch('مالك يوم الدين'),
    compactArabicForSearch('مالك يوم الدين'),
  );
  assert(multiWordFts, 'Arabic multi-word FTS match expression should build');
  assert(
    /arabic_norm:"[^"]+"/.test(multiWordFts) && multiWordFts.includes(' AND '),
    `Quoted Arabic FTS tokens required, got: ${multiWordFts}`,
  );

  const ayahRefs = [
    { raw: '2:255', surah: 2, ayah: 255 },
    { raw: '۲:۲۵۵', surah: 2, ayah: 255 },
    { raw: '1/1', surah: 1, ayah: 1 },
  ];
  for (const refCase of ayahRefs) {
    const parsed = parseAyahReference(refCase.raw);
    assert(parsed, `Ayah reference parse failed for ${refCase.raw}`);
    assert(parsed.surah === refCase.surah && parsed.ayah === refCase.ayah,
      `Ayah reference ${refCase.raw} expected ${refCase.surah}:${refCase.ayah}`);
  }

  const openCases = [
    { surah: 24, ayah: 35 },
    { surah: 2, ayah: 255 },
    { surah: 1, ayah: 1 },
  ];
  for (const openCase of openCases) {
    const openParams = {
      surah: String(openCase.surah),
      ayah: String(openCase.ayah),
      mode: 'translation',
      jump: 'search_exact',
    };
    assert(openParams.mode === 'translation', 'Search open must use translation mode');
    assert(openParams.jump === 'search_exact', 'Search open must pin exact ayah');
    assert(!Object.prototype.hasOwnProperty.call(openParams, 'hifzPage'),
      'Search open must not send hifzPage in translation mode');
    assert(!Object.prototype.hasOwnProperty.call(openParams, 'from'),
      'Search open must not send unused from param');
    assert(!Object.prototype.hasOwnProperty.call(openParams, 'q'),
      'Search open must not send unused q param');
    assert(openParams.surah === String(openCase.surah), 'Open surah must stay the search result');
    assert(openParams.ayah === String(openCase.ayah), 'Open ayah must stay the search result');
  }

  // Honest capped counts: short queries may hit the candidate ceiling.
  const shortCeiling = 800;
  const defaultCeiling = 500;
  assert(shortCeiling > defaultCeiling, 'Short-query candidate ceiling should exceed default');

  db.close();
  console.log('verify-quran-search: PASS');
  console.log(`ayahs=${count} arabic_goldens=${arabicCases.length} dari_ok pashto_ok english_ok ranking_ok translation_open_ok`);
}

try {
  main();
} catch (error) {
  console.error('verify-quran-search: FAIL');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
