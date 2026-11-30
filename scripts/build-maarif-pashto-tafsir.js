#!/usr/bin/env node
/**
 * Build Maarif al-Quran (Pashto) tafsir JSON when extractable full-ayah text exists.
 *
 * Source candidate: Archive OCR/text under scripts/.tmp/maarif-pashto/
 * Fail-closed: only write a surah when every ayah is covered by real paragraphs.
 * No fabricated or truncated commentary is shipped.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(__dirname, '.tmp', 'maarif-pashto');
const OUT_DIR = path.join(ROOT, 'data', 'tafsir', 'maarif-pashto');

const META = {
  id: 'maarif-pashto',
  title: 'معارف القرآن',
  author: 'مفتی محمد شفیع عثمانی',
  language: 'pashto',
  attribution: 'پښتو ژباړه د معارف القرآن؛ ژباړن: ډاکټر قاضی محمد مبارک',
};

function loadAyahCount(surahNumber) {
  const file = path.join(ROOT, 'data', 'surahs', `${String(surahNumber).padStart(3, '0')}.json`);
  return JSON.parse(fs.readFileSync(file, 'utf8')).ayahs.length;
}

function scorePashtoTextQuality(text) {
  const sample = String(text || '').slice(0, 20000);
  const letters = (sample.match(/[\u0600-\u06FF]/g) || []).length;
  const garbage = (sample.match(/[|¦¬]|_{2,}|\.{4,}|[A-Za-z]{8,}/g) || []).length;
  const words = sample.split(/\s+/).filter((w) => /[\u0600-\u06FF]{3,}/.test(w)).length;
  return { letters, garbage, words, ok: letters > 2000 && garbage < 80 && words > 200 };
}

/**
 * Very conservative seed: only emit Fatiha when a clear 7-ayah commentary block
 * can be derived. Current Archive OCR dumps fail this gate on purpose.
 */
function tryBuildFatiha(sourceText) {
  const quality = scorePashtoTextQuality(sourceText);
  if (!quality.ok) {
    return { ok: false, reason: `source quality too low (letters=${quality.letters}, garbage=${quality.garbage})` };
  }

  // Look for a titled Fatiha section with enough continuous prose.
  const start =
    sourceText.search(/سورة\s*فاتحه|سورت\s*فاتحه|د\s*سورة\s*فاتحه/) ;
  if (start < 0) {
    return { ok: false, reason: 'fatiha heading not found' };
  }
  const slice = sourceText.slice(start, start + 25000);
  const ayahCount = loadAyahCount(1);
  // Without reliable ayah markers in OCR, refuse to invent per-ayah splits.
  const markerHits = (slice.match(/آیت\s*[۰-۹0-9]+|آيه\s*[۰-۹0-9]+|\[\s*1\s*:\s*[1-7]\s*\]/g) || []).length;
  if (markerHits < ayahCount) {
    return {
      ok: false,
      reason: `insufficient ayah markers for Fatiha (found ${markerHits}, need ${ayahCount})`,
    };
  }
  return { ok: false, reason: 'ayah segmentation not yet reliable for OCR source' };
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const available = [];

  const candidates = [];
  const preferredNames = [
    'vol01-hocr_searchtext.txt',
    'hocr_searchtext.txt',
    'vol01-text.txt',
    'vol01.txt',
  ];
  for (const name of preferredNames) {
    const file = path.join(TMP, name);
    if (fs.existsSync(file)) candidates.push(file);
  }
  if (fs.existsSync(TMP)) {
    for (const entry of fs.readdirSync(TMP)) {
      if (/hocr_searchtext/i.test(entry)) {
        const file = path.join(TMP, entry);
        if (!candidates.includes(file)) candidates.push(file);
      }
    }
  }

  if (!candidates.length) {
    console.warn('[build-maarif-pashto] no source text under scripts/.tmp/maarif-pashto/');
  } else {
    let seeded = false;
    for (const candidate of candidates) {
      const sourceText = fs.readFileSync(candidate, 'utf8');
      const result = tryBuildFatiha(sourceText);
      if (result.ok) {
        seeded = true;
        console.log(`[build-maarif-pashto] accepted source ${path.basename(candidate)}`);
        break;
      }
      console.warn(
        `[build-maarif-pashto] skip ${path.basename(candidate)}: ${result.reason}`,
      );
    }
    if (!seeded) {
      console.warn('[build-maarif-pashto] no clean extractable text — bundledSurahs stay empty');
    }
  }

  // Remove any partial JSON so the app never loads incomplete coverage.
  for (const entry of fs.readdirSync(OUT_DIR)) {
    if (/^\d{3}\.json$/.test(entry)) {
      fs.unlinkSync(path.join(OUT_DIR, entry));
      console.warn(`[build-maarif-pashto] removed partial ${entry}`);
    }
  }

  const meta = { ...META, availableSurahs: available };
  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  // Keep local manifest in sync (remote cloud still Anwar-only until packs are uploaded).
  const manifestPath = path.join(ROOT, 'data', 'tafsir', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.sources = manifest.sources || {};
  manifest.sources['maarif-pashto'] = { surahs: available };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const catalogPath = path.join(ROOT, 'data', 'tafsir', 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const source = catalog.sources.find((item) => item.id === 'maarif-pashto');
  if (source) source.bundledSurahs = available;
  fs.writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');

  console.log(
    `[build-maarif-pashto] PASS available=${available.length ? available.join(',') : '(none)'} — Hanafi Maarif Pashto wired; waiting for clean extractable text`,
  );
}

main();
