#!/usr/bin/env node
/**
 * Build Pashto Mokhtasar tafsir JSON from spa5k/tafsir_api (pinned release).
 *
 * Source: Al-Mukhtasar fi Tafsir al-Qur'an al-Karim (Pashto),
 * Tafsir Center for Quranic Studies — redistributed via QUL / spa5k.
 *
 * Fail-closed: every ayah of every surah must be covered by non-empty text.
 * Consecutive ayahs with identical commentary are merged into one passage.
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const CACHE_DIR = path.join(__dirname, '.tmp', 'mokhtasar-pashto');
const OUT_DIR = path.join(ROOT, 'data', 'tafsir', 'mokhtasar-pashto');

const SPA5K_VERSION = 'v1.2.3';
const CDN_BASES = [
  `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@${SPA5K_VERSION}/tafsir/pashto-mokhtasar`,
  `https://fastly.jsdelivr.net/gh/spa5k/tafsir_api@${SPA5K_VERSION}/tafsir/pashto-mokhtasar`,
  'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/pashto-mokhtasar',
  'https://cdn.statically.io/gh/spa5k/tafsir_api/main/tafsir/pashto-mokhtasar',
];

const META = {
  id: 'mokhtasar-pashto',
  title: 'تفسیر المختصر',
  author: 'مرکز تفسیر للدراسات القرآنیة',
  language: 'pashto',
  attribution:
    'پښتو ژباړه د المختصر فی تفسیر القرآن الکریم؛ مرکز تفسیر للدراسات القرآنیة (CC BY 4.0)',
};

function loadAyahCount(surahNumber) {
  const file = path.join(ROOT, 'data', 'surahs', `${String(surahNumber).padStart(3, '0')}.json`);
  return JSON.parse(fs.readFileSync(file, 'utf8')).ayahs.length;
}

function stripHtml(text) {
  return String(text || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeForCompare(text) {
  return stripHtml(text).replace(/\s+/g, ' ').trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'User-Agent': 'EbadatApp-tafsir-build/1.0' } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchUrl(res.headers.location).then(resolve, reject);
          res.resume();
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          res.resume();
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      })
      .on('error', reject);
  });
}

async function fetchSurahRaw(surahNumber) {
  const errors = [];
  for (const base of CDN_BASES) {
    const url = `${base}/${surahNumber}.json`;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await fetchUrl(url);
      } catch (error) {
        errors.push(`${url}#${attempt}: ${error.message}`);
        await sleep(400 * attempt);
      }
    }
  }
  throw new Error(`all CDNs failed for surah ${surahNumber}: ${errors.slice(-3).join(' | ')}`);
}

async function loadSourceSurah(surahNumber) {
  const cacheFile = path.join(CACHE_DIR, `${surahNumber}.json`);
  if (fs.existsSync(cacheFile)) {
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  }
  const raw = await fetchSurahRaw(surahNumber);
  const data = JSON.parse(raw);
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cacheFile, `${JSON.stringify(data)}\n`, 'utf8');
  await sleep(150);
  return data;
}

function buildPassages(surahNumber, entries, ayahCount) {
  const byAyah = new Map();
  for (const entry of entries) {
    const ayah = Number(entry.ayah);
    if (!Number.isInteger(ayah) || ayah < 1) {
      throw new Error(`surah ${surahNumber}: invalid ayah ${entry.ayah}`);
    }
    const text = stripHtml(entry.text);
    if (!text) {
      throw new Error(`surah ${surahNumber} ayah ${ayah}: empty text`);
    }
    if (byAyah.has(ayah)) {
      const existing = byAyah.get(ayah);
      if (normalizeForCompare(existing) !== normalizeForCompare(text)) {
        throw new Error(`surah ${surahNumber} ayah ${ayah}: conflicting texts`);
      }
      continue;
    }
    byAyah.set(ayah, text);
  }

  const missing = [];
  for (let n = 1; n <= ayahCount; n += 1) {
    if (!byAyah.has(n)) missing.push(n);
  }
  if (missing.length) {
    throw new Error(
      `surah ${surahNumber}: missing ayahs ${missing.slice(0, 20).join(',')}${missing.length > 20 ? '…' : ''}`,
    );
  }
  if (byAyah.size > ayahCount) {
    const extras = [...byAyah.keys()].filter((n) => n > ayahCount);
    if (extras.length) {
      throw new Error(`surah ${surahNumber}: extra ayahs beyond ${ayahCount}: ${extras.join(',')}`);
    }
  }

  const passages = [];
  let start = 1;
  let currentText = byAyah.get(1);
  let currentKey = normalizeForCompare(currentText);

  for (let n = 2; n <= ayahCount + 1; n += 1) {
    const nextText = n <= ayahCount ? byAyah.get(n) : null;
    const nextKey = nextText == null ? null : normalizeForCompare(nextText);
    if (nextKey === currentKey) continue;
    passages.push({
      type: 'passage',
      ayahStart: start,
      ayahEnd: n - 1,
      paragraphs: [currentText],
    });
    if (n > ayahCount) break;
    start = n;
    currentText = nextText;
    currentKey = nextKey;
  }

  return passages;
}

function writeSurahJson(surahNumber, passages) {
  const payload = {
    surah: surahNumber,
    source: META.id,
    author: META.author,
    title: META.title,
    language: META.language,
    intro: [],
    passages,
  };
  const file = path.join(OUT_DIR, `${String(surahNumber).padStart(3, '0')}.json`);
  fs.writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  // Remove stale surah JSON before rewrite.
  for (const entry of fs.readdirSync(OUT_DIR)) {
    if (/^\d{3}\.json$/.test(entry)) {
      fs.unlinkSync(path.join(OUT_DIR, entry));
    }
  }

  const available = [];
  for (let surah = 1; surah <= 114; surah += 1) {
    const ayahCount = loadAyahCount(surah);
    process.stdout.write(`[build-mokhtasar-pashto] surah ${surah}… `);
    const entries = await loadSourceSurah(surah);
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`surah ${surah}: empty source array`);
    }
    const passages = buildPassages(surah, entries, ayahCount);
    writeSurahJson(surah, passages);
    available.push(surah);
    console.log(`ok (${passages.length} passages / ${ayahCount} ayahs)`);
  }

  const meta = { ...META, availableSurahs: available };
  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  const manifestPath = path.join(ROOT, 'data', 'tafsir', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.version = Math.max(Number(manifest.version) || 2, 2);
  manifest.updatedAt = new Date().toISOString().slice(0, 10);
  manifest.sources = manifest.sources || {};
  delete manifest.sources['maarif-pashto'];
  manifest.sources.anwar = manifest.sources.anwar || { surahs: [] };
  manifest.sources['mokhtasar-pashto'] = { surahs: available };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const catalogPath = path.join(ROOT, 'data', 'tafsir', 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  catalog.version = Math.max(Number(catalog.version) || 2, 2);
  catalog.sources = (catalog.sources || []).filter((item) => item.id !== 'maarif-pashto');
  const existing = catalog.sources.find((item) => item.id === 'mokhtasar-pashto');
  const catalogEntry = {
    id: META.id,
    title: META.title,
    author: META.author,
    language: META.language,
    attribution: META.attribution,
    bundledSurahs: available,
  };
  if (existing) {
    Object.assign(existing, catalogEntry);
  } else {
    catalog.sources.push(catalogEntry);
  }
  fs.writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

  console.log(
    `[build-mokhtasar-pashto] PASS available=${available.length} bundled=${available.length}`,
  );
}

main().catch((error) => {
  console.error(`[build-mokhtasar-pashto] FAIL: ${error.message}`);
  process.exit(1);
});
