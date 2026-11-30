#!/usr/bin/env node
/**
 * Build offline ruku / rub-el-hizb metadata for the Qudratullah 15-line reader.
 *
 * Source: Quran.com content API v4 verse fields, joined only by surah:ayah.
 * Madani page_number is discarded — it must never replace Qudratullah pages.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'data', 'hifz15-structure.json');
const PAGES_PATH = path.join(ROOT, 'data', 'hifz15-pages.json');
const SOURCE = {
  provider: 'quran.com',
  api: 'https://api.quran.com/api/v4',
  fields: ['verse_key', 'ruku_number', 'rub_el_hizb_number', 'juz_number'],
  note: 'Joined by surah:ayah only. page_number from this API is Madani and is not stored.',
};

const EXPECTED_RUKUS = 558;
const EXPECTED_RUBS = 240;
const EXPECTED_AYAHS = 6236;

function fail(message) {
  throw new Error(`[build-hifz15-structure] ${message}`);
}

async function fetchChapter(chapter) {
  const url =
    `${SOURCE.api}/verses/by_chapter/${chapter}` +
    `?fields=verse_key,ruku_number,rub_el_hizb_number,juz_number&per_page=300`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'EbadatApp/2.0 (hifz15 structure importer)' },
  });
  if (!response.ok) fail(`chapter ${chapter}: HTTP ${response.status}`);
  const json = await response.json();
  if (!Array.isArray(json.verses) || json.verses.length === 0) {
    fail(`chapter ${chapter}: empty verses`);
  }
  return json.verses;
}

function loadHifzAyahIndex() {
  const payload = JSON.parse(fs.readFileSync(PAGES_PATH, 'utf8'));
  const ayahs = new Set();
  for (const page of payload.pages) {
    for (const line of page.lines) {
      if (line.type !== 'ayah' || !line.surahNumber || line.ayahStart == null || line.ayahEnd == null) {
        continue;
      }
      for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) {
        ayahs.add(`${line.surahNumber}:${ayah}`);
      }
    }
  }
  return ayahs;
}

function printedLabelForRubInJuz(indexInJuz) {
  // Eight rubs per juz. Pakistani print labels quarter / half / three-quarters.
  // U+08DA ATH-THALATHA means three-quarters, never one-third.
  switch (indexInJuz) {
    case 3:
      return { printedLabel: 'ربع', unicode: 'U+08D4', meaning: 'quarter' };
    case 5:
      return { printedLabel: 'نصف', unicode: 'U+08DC', meaning: 'half' };
    case 7:
      return { printedLabel: 'ثلاثة', unicode: 'U+08DA', meaning: 'three-quarters' };
    default:
      return { printedLabel: null, unicode: null, meaning: null };
  }
}

function buildRukus(verses) {
  const groups = new Map();
  for (const verse of verses) {
    const ruku = verse.ruku_number;
    if (!Number.isInteger(ruku) || ruku < 1) fail(`invalid ruku on ${verse.verse_key}`);
    const [surah, ayah] = verse.verse_key.split(':').map(Number);
    const list = groups.get(ruku) ?? [];
    list.push({ surah, ayah, juz: verse.juz_number });
    groups.set(ruku, list);
  }
  if (groups.size !== EXPECTED_RUKUS) {
    fail(`expected ${EXPECTED_RUKUS} rukus, got ${groups.size}`);
  }

  const rukus = [];
  const rukuInSurah = new Map();
  const rukuInJuz = new Map();
  for (let index = 1; index <= EXPECTED_RUKUS; index += 1) {
    const list = groups.get(index);
    if (!list?.length) fail(`missing ruku ${index}`);
    const surah = list[0].surah;
    const juz = list[0].juz;
    if (list.some((item) => item.surah !== surah)) fail(`ruku ${index} crosses surahs`);
    const surahCount = (rukuInSurah.get(surah) ?? 0) + 1;
    rukuInSurah.set(surah, surahCount);
    const juzCount = (rukuInJuz.get(juz) ?? 0) + 1;
    rukuInJuz.set(juz, juzCount);
    const startAyah = list[0].ayah;
    const endAyah = list[list.length - 1].ayah;
    rukus.push({
      index,
      surah,
      startAyah,
      endAyah,
      ayahCount: list.length,
      rukuInSurah: surahCount,
      juz,
      rukuInJuz: juzCount,
    });
  }
  return rukus;
}

function buildRubs(verses) {
  const starts = [];
  let previous = null;
  for (const verse of verses) {
    const rub = verse.rub_el_hizb_number;
    if (!Number.isInteger(rub) || rub < 1) fail(`invalid rub on ${verse.verse_key}`);
    if (rub === previous) continue;
    const [surah, ayah] = verse.verse_key.split(':').map(Number);
    starts.push({
      index: rub,
      surah,
      ayah,
      juz: verse.juz_number,
    });
    previous = rub;
  }
  if (starts.length !== EXPECTED_RUBS) {
    fail(`expected ${EXPECTED_RUBS} rub boundaries, got ${starts.length}`);
  }

  const rubsPerJuz = new Map();
  return starts.map((item) => {
    const within = (rubsPerJuz.get(item.juz) ?? 0) + 1;
    rubsPerJuz.set(item.juz, within);
    if (within > 8) fail(`juz ${item.juz} has more than 8 rubs`);
    const label = printedLabelForRubInJuz(within);
    return {
      index: item.index,
      surah: item.surah,
      ayah: item.ayah,
      juz: item.juz,
      indexInJuz: within,
      ...label,
    };
  });
}

async function main() {
  const hifzAyahs = loadHifzAyahIndex();
  if (hifzAyahs.size !== EXPECTED_AYAHS) {
    fail(`hifz pages cover ${hifzAyahs.size} ayahs, expected ${EXPECTED_AYAHS}`);
  }

  const verses = [];
  for (let chapter = 1; chapter <= 114; chapter += 1) {
    const chapterVerses = await fetchChapter(chapter);
    for (const verse of chapterVerses) {
      if (!verse.verse_key || verse.ruku_number == null || verse.rub_el_hizb_number == null) {
        fail(`chapter ${chapter}: incomplete verse ${JSON.stringify(verse)}`);
      }
      verses.push(verse);
    }
    process.stdout.write(`\r[build-hifz15-structure] chapter ${chapter}/114`);
  }
  process.stdout.write('\n');
  if (verses.length !== EXPECTED_AYAHS) {
    fail(`API returned ${verses.length} ayahs, expected ${EXPECTED_AYAHS}`);
  }

  for (const verse of verses) {
    if (!hifzAyahs.has(verse.verse_key)) {
      fail(`ayah ${verse.verse_key} missing from 15-line pages`);
    }
  }

  const rukus = buildRukus(verses);
  const rubs = buildRubs(verses);

  const first = rukus[0];
  if (first.surah !== 1 || first.startAyah !== 1 || first.endAyah !== 7) {
    fail(`Fatiha ruku expected 1:1–1:7, got ${first.surah}:${first.startAyah}–${first.endAyah}`);
  }
  const juz2 = rubs.find((rub) => rub.juz === 2 && rub.indexInJuz === 1);
  if (!juz2 || juz2.surah !== 2 || juz2.ayah !== 142) {
    fail(`juz 2 start expected 2:142, got ${juz2 ? `${juz2.surah}:${juz2.ayah}` : 'missing'}`);
  }

  const labeled = rubs.filter((rub) => rub.printedLabel);
  if (labeled.length !== 90) {
    fail(`expected 90 labeled quarter stations, got ${labeled.length}`);
  }

  const payload = {
    version: 1,
    mushaf: 'indopak-15-qudratullah',
    source: SOURCE,
    expected: {
      rukus: EXPECTED_RUKUS,
      rubs: EXPECTED_RUBS,
      labeledRubs: 90,
    },
    rukus,
    rubs,
  };

  fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload)}\n`);
  console.log(
    `[build-hifz15-structure] PASS: ${rukus.length} rukus, ${rubs.length} rubs, ${labeled.length} printed labels.`,
  );
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
