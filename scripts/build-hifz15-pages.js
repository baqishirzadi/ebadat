#!/usr/bin/env node
/**
 * Build the Qudratullah Indo-Pak 15-line mushaf map used by the native reader.
 *
 * Source: QUL public preview for layout 12, paired with its Indopak Nastaleeq
 * word-by-word script. QUL exposes the approved page, line, and ayah positions
 * in the preview; this builder records that exact structure in the app format.
 *
 * The resulting file intentionally uses ordinary Arabic ayah markers (﴿n﴾).
 * They keep the reader's existing audio highlight and accessibility ranges
 * deterministic on both native platforms while preserving QUL's line breaks.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'data', 'hifz15-pages.json');
const META_PATH = path.join(ROOT, 'data', 'hifz15-meta.json');
const PAGE_COUNT = 610;
const LINES_PER_PAGE = 15;
const SOURCE = 'https://qul.tarteel.ai/resources/mushaf-layout/12';
const BISMILLAH = 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِیْمِ';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function fail(message) {
  throw new Error(`[build-hifz15] ${message}`);
}

function decodeHtml(value) {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function toArabicNumerals(value) {
  return String(value).replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

function loadSurahArabicNames() {
  const names = {};
  for (let surah = 1; surah <= 114; surah += 1) {
    const source = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'data', 'surahs', `${String(surah).padStart(3, '0')}.json`), 'utf8'),
    );
    names[surah] = source.name || source.arabic || `سورة ${surah}`;
  }
  return names;
}

function loadAyahJuz() {
  const result = new Map();
  for (let surah = 1; surah <= 114; surah += 1) {
    const source = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'data', 'surahs', `${String(surah).padStart(3, '0')}.json`), 'utf8'),
    );
    for (const ayah of source.ayahs || []) result.set(`${surah}:${ayah.number}`, ayah.juz);
  }
  return result;
}

async function fetchPage(page) {
  const response = await fetch(`${SOURCE}?page=${page}`, {
    headers: { 'User-Agent': 'EbadatApp/2.0 (mushaf layout importer)' },
  });
  if (!response.ok) fail(`page ${page}: HTTP ${response.status}`);
  return response.text();
}

function lineBlocks(html) {
  const starts = [...html.matchAll(/<div class="line-container" data-line="(\d+)">/g)];
  if (starts.length !== LINES_PER_PAGE) {
    fail(`expected ${LINES_PER_PAGE} rows, found ${starts.length}`);
  }
  return starts.map((match, index) => ({
    number: Number(match[1]),
    html: html.slice(match.index, starts[index + 1]?.index),
  }));
}

function parseLine(block, names) {
  const classMatch = block.html.match(/class="line\s+([^"\n]*)"/);
  const classes = classMatch?.[1] || '';
  const iconMatch = block.html.match(/surah(\d{3})/);
  if (classes.includes('line--surah-name')) {
    const surahNumber = Number(iconMatch?.[1]);
    if (!surahNumber) fail(`row ${block.number}: missing surah name`);
    return {
      line: block.number,
      type: 'surah_name',
      text: `سُورَةُ ${names[surahNumber] || surahNumber}`,
      centered: true,
      surahNumber,
    };
  }

  const words = [];
  const wordRegex = /<span\b([^>]*\bdata-ayah="(\d+):(\d+)"[^>]*)>([\s\S]*?)<\/span>/g;
  let wordMatch;
  while ((wordMatch = wordRegex.exec(block.html)) != null) {
    const attrs = wordMatch[1];
    const text = decodeHtml(wordMatch[4]);
    if (!text || /\bchar-end\b/.test(attrs)) continue;
    words.push({
      surah: Number(wordMatch[2]),
      ayah: Number(wordMatch[3]),
      text,
    });
  }

  if (classes.includes('line--bismillah')) {
    const first = words[0];
    return {
      line: block.number,
      type: 'basmallah',
      text: BISMILLAH,
      centered: true,
      ...(first ? { surahNumber: first.surah, ayahStart: first.ayah, ayahEnd: first.ayah } : {}),
    };
  }
  if (words.length === 0) {
    return { line: block.number, type: 'spacer', text: '' };
  }

  const surahs = new Set(words.map((word) => word.surah));
  if (surahs.size !== 1) fail(`row ${block.number}: crosses surahs`);
  const chunks = [];
  let current = null;
  for (const word of words) {
    if (!current || current.ayah !== word.ayah) {
      if (current) chunks.push(current);
      current = { ayah: word.ayah, words: [word.text] };
    } else {
      current.words.push(word.text);
    }
  }
  if (current) chunks.push(current);
  return {
    line: block.number,
    type: 'ayah',
    text: chunks.map((chunk) => `${chunk.words.join(' ')} ﴿${toArabicNumerals(chunk.ayah)}﴾`).join(' '),
    centered: classes.includes('line--center'),
    surahNumber: words[0].surah,
    ayahStart: chunks[0].ayah,
    ayahEnd: chunks[chunks.length - 1].ayah,
  };
}

async function mapWithConcurrency(values, limit, worker) {
  const result = new Array(values.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (true) {
      const index = next++;
      if (index >= values.length) return;
      result[index] = await worker(values[index], index);
    }
  }));
  return result;
}

async function main() {
  const names = loadSurahArabicNames();
  const ayahJuz = loadAyahJuz();
  const sourceHashes = [];
  const pages = await mapWithConcurrency(
    Array.from({ length: PAGE_COUNT }, (_, index) => index + 1),
    4,
    async (page) => {
      const html = await fetchPage(page);
      sourceHashes[page - 1] = crypto.createHash('sha256').update(html).digest('hex');
      const lines = lineBlocks(html).map((block) => parseLine(block, names));
      const firstAyah = lines.find((line) => line.type === 'ayah' && line.surahNumber && line.ayahStart != null);
      const juz = firstAyah ? ayahJuz.get(`${firstAyah.surahNumber}:${firstAyah.ayahStart}`) : null;
      if (!juz) fail(`page ${page}: no juz target`);
      process.stdout.write(`\r[build-hifz15] page ${page}/${PAGE_COUNT}`);
      return { page, juz, lines };
    },
  );
  process.stdout.write('\n');

  const covered = new Set();
  const surahFirstPage = {};
  for (const page of pages) {
    if (page.lines.length !== LINES_PER_PAGE) fail(`page ${page.page}: invalid row count`);
    for (const line of page.lines) {
      if (line.type === 'surah_name' && line.surahNumber && !surahFirstPage[line.surahNumber]) {
        surahFirstPage[line.surahNumber] = page.page;
      }
      if (line.type !== 'ayah' || !line.surahNumber || line.ayahStart == null || line.ayahEnd == null) continue;
      for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) covered.add(`${line.surahNumber}:${ayah}`);
    }
  }
  if (covered.size !== 6236) fail(`expected 6236 ayahs, found ${covered.size}`);
  if (Object.keys(surahFirstPage).length !== 114) fail(`expected 114 surah starts, found ${Object.keys(surahFirstPage).length}`);
  const payload = { version: 1, mushaf: 'indopak-15-qudratullah', pageCount: PAGE_COUNT, linesPerPage: LINES_PER_PAGE, pages };
  const sourceHash = crypto.createHash('sha256').update(sourceHashes.join('')).digest('hex');
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload)}\n`);
  fs.writeFileSync(META_PATH, `${JSON.stringify({ pageCount: PAGE_COUNT, linesPerPage: LINES_PER_PAGE, surahFirstPage, source: { layout: 12, url: SOURCE, previewSha256: sourceHash } })}\n`);
  console.log(`[build-hifz15] PASS: ${PAGE_COUNT} pages, ${LINES_PER_PAGE} rows/page, ${covered.size} ayahs.`);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
