#!/usr/bin/env node
/**
 * Build Anwar al-Quran tafsir JSON for all surahs present in volumes 1–3.
 *
 * Sources: cleaned Word exports under scripts/.tmp/anwar-vol{1,2,3}.txt
 * Arabic on-screen always comes from data/surahs; this script keeps Dari
 * commentary and ayah ranges, failing closed per-surah when coverage is incomplete.
 */

const fs = require('fs');
const path = require('path');
const { normalizeDariTafsirText } = require('./lib/normalizeDariTafsirText');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(__dirname, '.tmp');
const OUT_DIR = path.join(ROOT, 'data', 'tafsir', 'anwar');
const SOURCE_FILES = [
  path.join(TMP, 'anwar-vol1.txt'),
  path.join(TMP, 'anwar-vol2.txt'),
  path.join(TMP, 'anwar-vol3.txt'),
];

const EASTERN_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const WESTERN_DIGITS = '0123456789';
const EAST_TO_WEST = Object.fromEntries(
  [...EASTERN_DIGITS].map((ch, i) => [ch, WESTERN_DIGITS[i]]),
);
const ZWNJ = '\u200c';

/**
 * Title fragments as they appear after «سوره» in the Word exports,
 * plus Arabic mushaf names used inside ﴿…﴾ [name: n] citations.
 */
const SURAH_DEFS = [
  { number: 1, titles: ['فاتحه', 'فاتحة'], refNames: ['الفاتحة', 'فاتحه', 'فاتحة'] },
  { number: 2, titles: ['بقره'], refNames: ['البقرة', 'بقره'] },
  { number: 3, titles: ['آل عمران'], refNames: ['آل عمران', 'آل‌عمران'] },
  { number: 4, titles: ['نساء'], refNames: ['النساء', 'نساء'] },
  { number: 5, titles: ['مائده'], refNames: ['المائدة', 'مائده'] },
  { number: 6, titles: ['انعام'], refNames: ['الأنعام', 'انعام'] },
  { number: 7, titles: ['اعراف'], refNames: ['الأعراف', 'اعراف'] },
  { number: 8, titles: ['انفال'], refNames: ['الأنفال', 'انفال'] },
  { number: 9, titles: ['توبه'], refNames: ['التوبة', 'توبه'] },
  { number: 10, titles: ['یونس'], refNames: ['یونس', 'يونس'] },
  { number: 11, titles: ['هود'], refNames: ['هود'] },
  { number: 12, titles: ['یوسف'], refNames: ['یوسف', 'يوسف'] },
  { number: 13, titles: ['رعد'], refNames: ['الرعد', 'رعد'] },
  { number: 14, titles: ['ابراهیم'], refNames: ['إبراهیم', 'ابراهیم', 'إبراهيم'] },
  { number: 15, titles: ['حجر'], refNames: ['الحجر', 'حجر'] },
  { number: 16, titles: ['نحل'], refNames: ['النحل', 'نحل'] },
  { number: 17, titles: ['اسراء'], refNames: ['الإسراء', 'اسراء', 'إسراء'] },
  { number: 18, titles: ['کهف'], refNames: ['الکهف', 'کهف', 'الكهف'] },
  { number: 19, titles: ['مریم'], refNames: ['مریم', 'مريم'] },
  { number: 20, titles: ['طه'], refNames: ['طه'] },
  { number: 21, titles: ['أنبیاء', 'انبیاء'], refNames: ['الأنبیاء', 'أنبیاء', 'انبیاء', 'الأنبياء'] },
  { number: 22, titles: ['حج'], refNames: ['الحج', 'حج'] },
  { number: 23, titles: ['مومنون', 'مؤمنون'], refNames: ['المؤمنون', 'مومنون', 'مؤمنون'] },
  { number: 24, titles: ['نور'], refNames: ['النور', 'نور'] },
  { number: 25, titles: ['فرقان'], refNames: ['الفرقان', 'فرقان'] },
  { number: 26, titles: ['شعراء'], refNames: ['الشعراء', 'شعراء'] },
  { number: 27, titles: ['نمل'], refNames: ['النمل', 'نمل'] },
  { number: 28, titles: ['قصص'], refNames: ['القصص', 'قصص'] },
  { number: 29, titles: ['عنکبوت'], refNames: ['العنکبوت', 'عنکبوت', 'العنكبوت'] },
  { number: 30, titles: ['روم'], refNames: ['الروم', 'روم'] },
  { number: 31, titles: ['لقمان'], refNames: ['لقمان'] },
  { number: 32, titles: ['سجده'], refNames: ['السجدة', 'سجده'] },
  { number: 33, titles: ['احزاب'], refNames: ['الأحزاب', 'احزاب'] },
  { number: 34, titles: ['سباء', 'سبأ'], refNames: ['سبأ', 'سباء'] },
  { number: 35, titles: ['فاطر'], refNames: ['فاطر'] },
  { number: 36, titles: ['یس', 'يس'], refNames: ['یس', 'يس', 'يٰس'] },
  { number: 37, titles: ['صافات'], refNames: ['الصافات', 'صافات'] },
  { number: 38, titles: ['ص'], refNames: ['ص'] },
  { number: 39, titles: ['زمر'], refNames: ['الزمر', 'زمر'] },
  { number: 40, titles: ['غافر'], refNames: ['غافر', 'المؤمن'] },
  { number: 41, titles: ['فصلت'], refNames: ['فصلت', 'حم السجدة'] },
  { number: 42, titles: ['شوری', 'شورى'], refNames: ['الشوری', 'شوری', 'الشورى'] },
  { number: 43, titles: ['زخرف'], refNames: ['الزخرف', 'زخرف'] },
  { number: 44, titles: ['دخان'], refNames: ['الدخان', 'دخان'] },
  { number: 45, titles: ['جاثیه'], refNames: ['الجاثیه', 'جاثیه', 'الجاثية'] },
  { number: 46, titles: ['احقاف'], refNames: ['الأحقاف', 'احقاف'] },
  { number: 47, titles: ['محمد'], refNames: ['محمد'] },
  { number: 48, titles: ['فتح'], refNames: ['الفتح', 'فتح'] },
  { number: 49, titles: ['حجرات'], refNames: ['الحجرات', 'حجرات'] },
  { number: 50, titles: ['ق'], refNames: ['ق'] },
  { number: 51, titles: ['ذاریات'], refNames: ['الذاریات', 'ذاریات', 'الذاريات'] },
  { number: 52, titles: ['طور'], refNames: ['الطور', 'طور'] },
  { number: 53, titles: ['نجم'], refNames: ['النجم', 'نجم'] },
  { number: 54, titles: ['قمر'], refNames: ['القمر', 'قمر'] },
  { number: 55, titles: ['رحمن'], refNames: ['الرحمن', 'رحمن'] },
  { number: 56, titles: ['واقعه'], refNames: ['الواقعه', 'واقعه', 'الواقعة'] },
  { number: 57, titles: ['حدید'], refNames: ['الحدید', 'حدید', 'الحديد'] },
  { number: 58, titles: ['مجادله'], refNames: ['المجادله', 'مجادله', 'المجادلة'] },
  { number: 59, titles: ['حشر'], refNames: ['الحشر', 'حشر'] },
  { number: 60, titles: ['ممتحنه'], refNames: ['الممتحنه', 'ممتحنه', 'الممتحنة'] },
  { number: 61, titles: ['صف'], refNames: ['الصف', 'صف'] },
  { number: 62, titles: ['جمعه'], refNames: ['الجمعة', 'جمعه', 'الجمعة'] },
  { number: 63, titles: ['منافقون'], refNames: ['المنافقون', 'منافقون'] },
  { number: 64, titles: ['تغابن'], refNames: ['التغابن', 'تغابن'] },
  { number: 65, titles: ['طلاق'], refNames: ['الطلاق', 'طلاق'] },
  { number: 66, titles: ['تحریم'], refNames: ['التحریم', 'تحریم', 'التحريم'] },
  { number: 67, titles: ['ملک'], refNames: ['الملک', 'ملک', 'الملك'] },
  { number: 68, titles: ['قلم'], refNames: ['القلم', 'قلم'] },
  { number: 69, titles: ['الحاقه', 'حاقه'], refNames: ['الحاقة', 'الحاقه', 'حاقه'] },
  { number: 70, titles: ['معارج'], refNames: ['المعارج', 'معارج'] },
  { number: 71, titles: ['نوح'], refNames: ['نوح'] },
  { number: 72, titles: ['جن'], refNames: ['الجن', 'جن'] },
  { number: 73, titles: ['مزمل'], refNames: ['المزمل', 'مزمل'] },
  { number: 74, titles: ['مدثر'], refNames: ['المدثر', 'مدثر'] },
  { number: 75, titles: ['قیامت'], refNames: ['القیامة', 'قیامت', 'القيامة'] },
  { number: 76, titles: ['انسان'], refNames: ['الإنسان', 'انسان', 'الدهر'] },
  { number: 77, titles: ['مرسلات'], refNames: ['المرسلات', 'مرسلات'] },
  { number: 78, titles: ['نبأ'], refNames: ['النبأ', 'نبأ'] },
  { number: 79, titles: ['نازعات'], refNames: ['النازعات', 'نازعات'] },
  { number: 80, titles: ['عبس'], refNames: ['عبس'] },
  { number: 81, titles: ['تکویر'], refNames: ['التکویر', 'تکویر', 'التكوير'] },
  { number: 82, titles: ['انفطار'], refNames: ['الانفطار', 'انفطار', 'الانفطار'] },
  { number: 83, titles: ['مطففین'], refNames: ['المطففین', 'مطففین', 'المطففين'] },
  { number: 84, titles: ['انشقاق'], refNames: ['الانشقاق', 'انشقاق'] },
  { number: 85, titles: ['بروج'], refNames: ['البروج', 'بروج'] },
  { number: 86, titles: ['طارق'], refNames: ['الطارق', 'طارق'] },
  { number: 87, titles: ['اعلی'], refNames: ['الأعلی', 'اعلی', 'الأعلى'] },
  { number: 88, titles: ['غاشیه'], refNames: ['الغاشیه', 'غاشیه', 'الغاشية'] },
  { number: 89, titles: ['فجر'], refNames: ['الفجر', 'فجر'] },
  { number: 90, titles: ['بلد'], refNames: ['البلد', 'بلد'] },
  { number: 91, titles: ['شمس'], refNames: ['الشمس', 'شمس'] },
  { number: 92, titles: ['لیل'], refNames: ['اللیل', 'لیل', 'الليل'] },
  { number: 93, titles: ['ضحی'], refNames: ['الضحی', 'ضحی', 'الضحى'] },
  { number: 94, titles: ['شرح یا انشراح', 'شرح', 'انشراح'], refNames: ['الشرح', 'انشراح', 'شرح'] },
  { number: 95, titles: ['تین'], refNames: ['التین', 'تین', 'التين'] },
  { number: 96, titles: ['علق'], refNames: ['العلق', 'علق'] },
  { number: 97, titles: ['قدر'], refNames: ['القدر', 'قدر'] },
  { number: 98, titles: ['بینه'], refNames: ['البینة', 'بینه', 'البينة'] },
  { number: 99, titles: ['زلزله'], refNames: ['الزلزلة', 'زلزله'] },
  { number: 100, titles: ['عادیات'], refNames: ['العادیات', 'عادیات', 'العاديات'] },
  { number: 101, titles: ['قارعه'], refNames: ['القارعة', 'قارعه'] },
  { number: 102, titles: ['تکاثر'], refNames: ['التکاثر', 'تکاثر', 'التكاثر'] },
  { number: 103, titles: ['عصر'], refNames: ['العصر', 'عصر'] },
  { number: 104, titles: ['هُمَزه', 'همزه'], refNames: ['الهمزة', 'همزه', 'هُمَزه'] },
  { number: 105, titles: ['فیل'], refNames: ['الفیل', 'فیل', 'الفيل'] },
  { number: 106, titles: ['قریش'], refNames: ['قریش', 'قريش'] },
  { number: 107, titles: ['ماعون'], refNames: ['الماعون', 'ماعون'] },
  { number: 108, titles: ['کوثر'], refNames: ['الکوثر', 'کوثر', 'الكوثر'] },
  { number: 109, titles: ['کافرون'], refNames: ['الکافرون', 'کافرون', 'الكافرون'] },
  { number: 110, titles: ['نصر'], refNames: ['النصر', 'نصر'] },
  { number: 111, titles: ['مسد'], refNames: ['المسد', 'مسد', 'اللهب'] },
  { number: 112, titles: ['اخلاص'], refNames: ['الإخلاص', 'اخلاص'] },
  { number: 113, titles: ['فلق'], refNames: ['الفلق', 'فلق'] },
  { number: 114, titles: ['ناس'], refNames: ['الناس', 'ناس'] },
];

function fail(message) {
  console.error(`[build-anwar-tafsir] FAIL: ${message}`);
  process.exit(1);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function titlePattern(title) {
  const parts = title.split(/\s+/).map((part) => escapeRegExp(part)).join(`[${ZWNJ}\\s]+`);
  return new RegExp(`^\\s*سوره[${ZWNJ}\\s]+${parts}[${ZWNJ}\\s]*$`, 'm');
}

function normalizeArabic(input) {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[ٱ]/g, 'ا')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF]/g, '')
    .replace(/\s+/g, '');
}

function loadSurahAyahs(surahNumber) {
  const file = path.join(ROOT, 'data', 'surahs', `${String(surahNumber).padStart(3, '0')}.json`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return data.ayahs.map((ayah) => ({
    number: ayah.number,
    text: ayah.text,
    normalized: normalizeArabic(ayah.text),
  }));
}

function loadSources() {
  const missing = SOURCE_FILES.filter((file) => !fs.existsSync(file));
  if (missing.length) {
    fail(`missing source text: ${missing.map((file) => path.relative(ROOT, file)).join(', ')}`);
  }
  return SOURCE_FILES.map((file, index) => ({
    volume: index + 1,
    file,
    text: fs.readFileSync(file, 'utf8'),
  }));
}

function buildSpec(def, ayahCount) {
  const titlePatterns = def.titles.map(titlePattern);
  return {
    number: def.number,
    titlePatterns,
    ayahCount,
    refNames: def.refNames,
  };
}

function findSection(sources, spec, nextSpec) {
  for (const source of sources) {
    const titleMatches = [];
    for (const pattern of spec.titlePatterns) {
      for (const match of source.text.matchAll(new RegExp(pattern.source, 'gm'))) {
        titleMatches.push(match.index);
      }
    }
    titleMatches.sort((a, b) => a - b);
    // Skip TOC hits near the top of the volume.
    const start = titleMatches.find((index) => index > 1500) ?? titleMatches[0];
    if (start == null) continue;

    let end = source.text.length;
    if (nextSpec) {
      for (const pattern of nextSpec.titlePatterns) {
        for (const match of source.text.matchAll(new RegExp(pattern.source, 'gm'))) {
          if (match.index > start + 200) {
            end = Math.min(end, match.index);
            break;
          }
        }
      }
    }
    return { section: source.text.slice(start, end), volume: source.volume };
  }
  return null;
}

function parseEasternInt(raw) {
  const western = String(raw).replace(/[٠-٩]/g, (ch) => EAST_TO_WEST[ch] || ch);
  const value = Number.parseInt(western, 10);
  return Number.isFinite(value) ? value : null;
}

function parseRefRange(ref) {
  const cleaned = ref.replace(/\s+/g, ' ').trim();
  const match = cleaned.match(/^([^:]+):\s*(\d+)(?:\s*[-–—]\s*(\d+))?$/);
  if (!match) return null;
  const start = Number.parseInt(match[2], 10);
  const end = match[3] ? Number.parseInt(match[3], 10) : start;
  return {
    name: match[1].trim(),
    start,
    end: Number.isFinite(end) ? end : start,
  };
}

function isCurrentSurahRef(refName, spec) {
  const compact = normalizeArabic(refName);
  return spec.refNames.some((name) => compact.includes(normalizeArabic(name)));
}

function splitParagraphs(body) {
  return body
    .replace(/\r/g, '')
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .filter((line) => !/^تفسیر انوار القرآن/.test(line))
    .filter((line) => !/^تفسير انوار القرآن/.test(line))
    .filter((line) => !/^\d+\s*$/.test(line));
}

function cleanCommentary(raw) {
  return splitParagraphs(raw)
    .map((line) =>
      normalizeDariTafsirText(
        line
          .replace(/﴿[^﴾]+﴾(?:\s*\[[^\]]+\])?/g, ' ')
          .replace(/^[«"\s.]+|[»"\s.]+$/g, ''),
      ),
    )
    .filter((line) => line.length > 1)
    .filter((line) => !/^بِسۡ?مِ ٱ?لل[َّ]?هِ/.test(line) || line.length > 80);
}

function stripLeadingBasmala(normalized) {
  return String(normalized || '').replace(/^بسماللهالرحمنالرحيم/, '');
}

function scoreAgainstAyah(markerArabic, ayah) {
  const markerNorm = normalizeArabic(markerArabic.replace(/[٠-٩0-9]+$/g, ''));
  if (!markerNorm) return 0;
  const candidates = [ayah.normalized, stripLeadingBasmala(ayah.normalized)].filter(Boolean);
  let best = 0;
  for (const ayahNorm of candidates) {
    if (ayahNorm.includes(markerNorm) || markerNorm.includes(ayahNorm)) {
      best = Math.max(best, Math.min(markerNorm.length, ayahNorm.length));
      continue;
    }
    let overlap = 0;
    const limit = Math.min(markerNorm.length, ayahNorm.length, 48);
    for (let i = 0; i < limit; i += 1) {
      if (markerNorm[i] !== ayahNorm[i]) break;
      overlap += 1;
    }
    const needed = Math.min(8, Math.floor(ayahNorm.length * 0.7));
    if (overlap >= needed) best = Math.max(best, overlap);
  }
  return best;
}

function collectPrimaryMarkers(section, spec, ayahs) {
  const basmalaMatches = [...section.matchAll(/بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ/g)];
  // Only treat an early basmala as the body start. A late match is usually a
  // quotation mid-surah and would hide the real ayah headings.
  const bodyBasmala =
    basmalaMatches.find((item) => {
      const index = item.index ?? 0;
      return index > 200 && index < 5000;
    }) || null;
  const bodyStart = bodyBasmala?.index ?? 0;

  const markers = [];
  if (bodyBasmala && bodyBasmala.index != null) {
    const ayah = ayahs[0];
    if (ayah && (scoreAgainstAyah(bodyBasmala[0], ayah) > 0 || ayah.normalized.includes(normalizeArabic(bodyBasmala[0])))) {
      markers.push({
        index: bodyBasmala.index,
        end: bodyBasmala.index + bodyBasmala[0].length,
        arabic: bodyBasmala[0],
        ayahStart: 1,
        ayahEnd: 1,
      });
    }
  }

  const braceRe = /﴿([^﴾]+)﴾(?:\s*\[([^\]]+)\])?/g;
  let match;
  while ((match = braceRe.exec(section))) {
    if (match.index < bodyStart) continue;

    const arabic = match[1].trim();
    const refRaw = match[2] ? match[2].trim() : null;
    const ref = refRaw ? parseRefRange(refRaw) : null;
    let ayahStart = null;
    let ayahEnd = null;
    let primary = false;

    if (ref && isCurrentSurahRef(ref.name, spec)) {
      ayahStart = ref.start;
      ayahEnd = ref.end;
      primary = true;
    } else if (!ref) {
      const trailing = parseEasternInt((arabic.match(/[٠-٩]{1,3}\s*$/) || [])[0] || '');
      if (trailing && trailing >= 1 && trailing <= spec.ayahCount) {
        const ayah = ayahs[trailing - 1];
        if (ayah && scoreAgainstAyah(arabic, ayah) > 0) {
          ayahStart = trailing;
          ayahEnd = trailing;
          primary = true;
        }
      }
    }

    if (!primary) continue;
    markers.push({
      index: match.index,
      end: match.index + match[0].length,
      arabic,
      ayahStart,
      ayahEnd,
    });
  }

  markers.sort((a, b) => a.index - b.index);

  // Allow small unlabeled gaps (e.g. 9 → 11) to be absorbed into the next
  // heading. Large jumps are treated as forward citations and skipped.
  const MAX_GAP = 12;
  const primary = [];
  let expected = 1;
  for (const marker of markers) {
    if (marker.ayahEnd < expected) continue;
    if (marker.ayahStart > expected + MAX_GAP) continue;
    const ayahStart = expected;
    const ayahEnd = Math.max(marker.ayahEnd, expected);
    primary.push({
      ...marker,
      ayahStart,
      ayahEnd,
    });
    expected = ayahEnd + 1;
    if (expected > spec.ayahCount) break;
  }
  // Some volumes omit a trailing ayah heading; fold leftover into the last passage.
  if (primary.length && expected <= spec.ayahCount && spec.ayahCount - expected + 1 <= MAX_GAP) {
    primary[primary.length - 1].ayahEnd = spec.ayahCount;
  }
  return primary;
}

function buildPassages(section, markers) {
  if (markers.length === 0) {
    throw new Error('no primary ayah markers');
  }

  const introText = section.slice(0, markers[0].index);
  const introParagraphs = cleanCommentary(
    introText.replace(/^سوره[^\n]*\n?/, ''),
  );

  const passages = [];
  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i];
    const next = markers[i + 1];
    const body = section.slice(marker.end, next ? next.index : section.length);
    const paragraphs = cleanCommentary(body);
    if (paragraphs.length === 0) {
      // Basmala-only / empty heading: fold range into the next passage.
      if (next) {
        next.ayahStart = Math.min(next.ayahStart, marker.ayahStart);
        next.ayahEnd = Math.max(next.ayahEnd, marker.ayahEnd);
        continue;
      }
      throw new Error(`empty commentary for ayah ${marker.ayahStart}`);
    }
    passages.push({
      type: 'passage',
      ayahStart: marker.ayahStart,
      ayahEnd: marker.ayahEnd,
      paragraphs,
    });
  }

  if (passages.length === 0) {
    throw new Error('no passages after dropping empty headings');
  }

  return { introParagraphs, passages };
}

function assertCoverage(passages, spec) {
  const covered = new Array(spec.ayahCount + 1).fill(false);
  let previousEnd = 0;
  for (const passage of passages) {
    if (passage.ayahStart < 1 || passage.ayahEnd > spec.ayahCount) {
      throw new Error(`ayah range out of bounds: ${passage.ayahStart}-${passage.ayahEnd}`);
    }
    if (passage.ayahStart <= previousEnd) {
      throw new Error(
        `overlapping/out-of-order range at ${passage.ayahStart}-${passage.ayahEnd} (previous end ${previousEnd})`,
      );
    }
    if (passage.ayahStart > previousEnd + 1) {
      throw new Error(
        `gap before ayah ${passage.ayahStart} (previous end ${previousEnd})`,
      );
    }
    for (let n = passage.ayahStart; n <= passage.ayahEnd; n += 1) {
      covered[n] = true;
    }
    previousEnd = Math.max(previousEnd, passage.ayahEnd);
  }
  const missing = [];
  for (let n = 1; n <= spec.ayahCount; n += 1) {
    if (!covered[n]) missing.push(n);
  }
  if (missing.length) {
    throw new Error(`missing ayahs: ${missing.slice(0, 20).join(', ')}`);
  }
}

function buildSurahJson(spec, section) {
  const ayahs = loadSurahAyahs(spec.number);
  if (ayahs.length !== spec.ayahCount) {
    throw new Error(`expected ${spec.ayahCount} ayahs, got ${ayahs.length}`);
  }
  const markers = collectPrimaryMarkers(section, spec, ayahs);
  const { introParagraphs, passages } = buildPassages(section, markers);
  assertCoverage(passages, spec);

  return {
    surah: spec.number,
    source: 'anwar',
    author: 'دکتور عبدالرؤوف مخلص',
    title: 'تفسیر انوار القرآن',
    language: 'dari',
    intro: introParagraphs,
    passages,
  };
}

function main() {
  const sources = loadSources();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const specs = SURAH_DEFS.map((def) => {
    const ayahs = loadSurahAyahs(def.number);
    return buildSpec(def, ayahs.length);
  });

  const available = [];
  const failures = [];

  for (let index = 0; index < specs.length; index += 1) {
    const spec = specs[index];
    const nextSpec = specs[index + 1] || null;
    try {
      const found = findSection(sources, spec, nextSpec);
      if (!found) throw new Error('section title not found in any volume');
      const json = buildSurahJson(spec, found.section);
      const outPath = path.join(OUT_DIR, `${String(spec.number).padStart(3, '0')}.json`);
      fs.writeFileSync(outPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
      const bytes = fs.statSync(outPath).size;
      available.push(spec.number);
      console.log(
        `[build-anwar-tafsir] wrote surah ${spec.number} (vol ${found.volume}): ${json.passages.length} passages, ${(bytes / 1024).toFixed(1)} KB`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ surah: spec.number, message });
      console.warn(`[build-anwar-tafsir] skip surah ${spec.number}: ${message}`);
    }
  }

  // Remove stale JSON for surahs that no longer pass.
  for (const entry of fs.readdirSync(OUT_DIR)) {
    const match = entry.match(/^(\d{3})\.json$/);
    if (!match) continue;
    const surah = Number.parseInt(match[1], 10);
    if (!available.includes(surah)) {
      fs.unlinkSync(path.join(OUT_DIR, entry));
      console.warn(`[build-anwar-tafsir] removed stale ${entry}`);
    }
  }

  const meta = {
    id: 'anwar',
    title: 'تفسیر انوار القرآن',
    author: 'دکتور عبدالرؤوف مخلص',
    language: 'dari',
    attribution:
      'گزیده‌ای از فتح القدیر، ابن کثیر و المنیر؛ تألیف دکتور عبدالرؤوف مخلص هروی',
    availableSurahs: available,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  console.log(
    `[build-anwar-tafsir] PASS available=${available.length}/114 failed=${failures.length}`,
  );
  if (failures.length) {
    for (const item of failures.slice(0, 30)) {
      console.warn(`  - ${item.surah}: ${item.message}`);
    }
  }
  if (!available.includes(1) || !available.includes(2)) {
    fail('Fatiha and Baqarah must build successfully');
  }
  if (available.length < 100) {
    fail(`too few surahs built (${available.length}); expected most of 114`);
  }
}

main();
