#!/usr/bin/env node

/** Static guard rails for the Qudratullah 15-line native reader. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pagesPath = path.join(ROOT, 'data', 'hifz15-pages.json');
const structurePath = path.join(ROOT, 'data', 'hifz15-structure.json');
const payload = require(pagesPath);
const structure = require(structurePath);

function fail(message) {
  console.error(`[verify:hifz15] FAIL: ${message}`);
  process.exit(1);
}

if (payload.mushaf !== 'indopak-15-qudratullah') fail(`unexpected mushaf ${payload.mushaf}`);
if (payload.pageCount !== 610 || payload.pages.length !== 610) {
  fail(`expected 610 pages, got metadata=${payload.pageCount}, entries=${payload.pages.length}`);
}
if (payload.linesPerPage !== 15) fail(`expected 15 lines per page, got ${payload.linesPerPage}`);

const pageTextHash = crypto.createHash('sha256').update(fs.readFileSync(pagesPath)).digest('hex');
if (!/^[a-f0-9]{64}$/.test(pageTextHash)) fail('unable to hash hifz15-pages.json');

const ayahs = new Set();
const surahs = new Set();
const juzStarts = new Set();
const pauseMarks = new Set();
const expectedPauseMarks = new Set(Array.from({ length: 7 }, (_, index) => String.fromCodePoint(0x06D6 + index)));
let pagesWithoutHeaderSurah = 0;

for (const [index, page] of payload.pages.entries()) {
  if (page.page !== index + 1) fail(`page order breaks at index ${index}`);
  if (!Array.isArray(page.lines) || page.lines.length !== 15) fail(`page ${page.page}: expected 15 rows`);
  if (!Number.isInteger(page.juz) || page.juz < 1 || page.juz > 30) fail(`page ${page.page}: invalid juz`);
  juzStarts.add(page.juz);

  const header = page.lines.find(
    (line) =>
      (line.type === 'surah_name' && line.surahNumber) ||
      (line.type === 'ayah' && line.surahNumber) ||
      (line.type === 'basmallah' && line.surahNumber),
  );
  if (!header?.surahNumber) pagesWithoutHeaderSurah += 1;

  for (const line of page.lines) {
    if (!Number.isInteger(line.line) || line.line < 1 || line.line > 15) fail(`page ${page.page}: invalid line number`);
    if (line.type === 'surah_name' && line.surahNumber) surahs.add(line.surahNumber);
    if (line.type !== 'ayah') continue;
    if (!line.surahNumber || !line.ayahStart || !line.ayahEnd || line.ayahEnd < line.ayahStart) {
      fail(`page ${page.page}, row ${line.line}: invalid ayah range`);
    }
    for (const character of line.text) {
      if (expectedPauseMarks.has(character)) pauseMarks.add(character);
    }
    const markers = [...line.text.matchAll(/﴿([٠-٩]+)﴾/gu)].map((match) =>
      [...match[1]].reduce((value, digit) => value * 10 + '٠١٢٣٤٥٦٧٨٩'.indexOf(digit), 0),
    );
    if (markers.some((ayah) => ayah < line.ayahStart || ayah > line.ayahEnd)) {
      fail(`page ${page.page}, row ${line.line}: ayah marker is outside its declared range`);
    }
    if (markers.some((ayah, markerIndex) => markerIndex > 0 && ayah < markers[markerIndex - 1])) {
      fail(`page ${page.page}, row ${line.line}: ayah markers are out of order`);
    }
    for (let ayah = line.ayahStart; ayah <= line.ayahEnd; ayah += 1) ayahs.add(`${line.surahNumber}:${ayah}`);
  }
}

if (ayahs.size !== 6236) fail(`expected 6236 ayahs, got ${ayahs.size}`);
if (surahs.size !== 114) fail(`expected 114 surah headings, got ${surahs.size}`);
if (juzStarts.size !== 30) fail(`expected 30 juz values, got ${juzStarts.size}`);
if (pagesWithoutHeaderSurah !== 0) {
  fail(`expected a header surah on every page, ${pagesWithoutHeaderSurah} pages have none`);
}
if ([...expectedPauseMarks].some((mark) => !pauseMarks.has(mark))) {
  fail(`Qudratullah source pause signs are missing: ${[...expectedPauseMarks].filter((mark) => !pauseMarks.has(mark)).join(' ')}`);
}

const final = payload.pages[609];
if (!final.lines.some((line) => line.surahNumber === 114 && line.ayahEnd === 6)) {
  fail('final page does not end at 114:6');
}

if (structure.mushaf !== 'indopak-15-qudratullah') fail(`structure mushaf mismatch: ${structure.mushaf}`);
if (!Array.isArray(structure.rukus) || structure.rukus.length !== 558) {
  fail(`expected 558 rukus, got ${structure.rukus?.length}`);
}
if (!Array.isArray(structure.rubs) || structure.rubs.length !== 240) {
  fail(`expected 240 rubs, got ${structure.rubs?.length}`);
}

const firstRuku = structure.rukus[0];
if (firstRuku.surah !== 1 || firstRuku.startAyah !== 1 || firstRuku.endAyah !== 7) {
  fail(`Fatiha ruku expected 1:1–1:7, got ${firstRuku.surah}:${firstRuku.startAyah}–${firstRuku.endAyah}`);
}

const juz2 = structure.rubs.find((rub) => rub.juz === 2 && rub.indexInJuz === 1);
if (!juz2 || juz2.surah !== 2 || juz2.ayah !== 142) {
  fail(`juz 2 start expected 2:142, got ${juz2 ? `${juz2.surah}:${juz2.ayah}` : 'missing'}`);
}

const labeled = structure.rubs.filter((rub) => rub.printedLabel);
if (labeled.length !== 90) fail(`expected 90 labeled rubs, got ${labeled.length}`);
for (const rub of labeled) {
  if (!ayahs.has(`${rub.surah}:${rub.ayah}`)) {
    fail(`labeled rub ${rub.index} ayah ${rub.surah}:${rub.ayah} missing from 15-line pages`);
  }
  if (rub.printedLabel === 'ثلاثة' && rub.meaning !== 'three-quarters') {
    fail(`ثلاثة must mean three-quarters, got ${rub.meaning}`);
  }
}
for (const ruku of structure.rukus) {
  if (!ayahs.has(`${ruku.surah}:${ruku.startAyah}`) || !ayahs.has(`${ruku.surah}:${ruku.endAyah}`)) {
    fail(`ruku ${ruku.index} boundary missing from 15-line pages`);
  }
}

// Layout helpers: single small body scale and native gutter/pause floors.
const bodyScalePath = path.join(ROOT, 'utils', 'hifzBodyScale.ts');
const bodyScaleSrc = fs.readFileSync(bodyScalePath, 'utf8');
if (!bodyScaleSrc.includes('small: 0.46')) {
  fail('hifzBodyScale must lock to small: 0.46');
}
if (bodyScaleSrc.includes('medium: 0.') || bodyScaleSrc.includes('xlarge:') || bodyScaleSrc.includes('large: 0.')) {
  fail('hifzBodyScale must only expose small');
}

const iosView = fs.readFileSync(path.join(ROOT, 'ios', 'abadt', 'Hifz16PageView.swift'), 'utf8');
if (!iosView.includes('bodyScale = 0.46')) {
  fail('iOS setBodyScale must clamp to 0.46');
}
if (!iosView.includes('blockHeight = span * rowHeight')) {
  fail('iOS opening pages must place the real content block inside the floral band');
}
if (!iosView.includes('opening && line.type == "ayah"')) {
  fail('iOS opening pages must justify ayahs edge-to-edge');
}
const androidView = fs.readFileSync(
  path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'afghandev', 'ebadat', 'Hifz15PageView.kt'),
  'utf8',
);
if (!iosView.includes('marksGutter: CGFloat = 26')) {
  fail('iOS Hifz16PageView missing outer marksGutter=26 (wider Quran frame)');
}
if (
  !iosView.includes('hasWaqfStack ? 2.4 : 2.2')
  || !iosView.includes('midAyahPreferredScale')
  || !iosView.includes('circleWaqfPreferredScale')
) {
  fail('iOS pause columns should use ≥2.2pt gaps and preferred pause scales');
}
if (!iosView.includes('func orderedPauseLabels') || !iosView.includes('func placePauseColumns')) {
  fail('iOS must order short then long pause labels and place before draw');
}
if (!iosView.includes('func resolvePauseCollisions') || !iosView.includes('func drawPlacedPauseLabels')) {
  fail('iOS must resolve horizontal pause collisions then draw placed labels');
}
if (!iosView.includes('rowHeight * 0.95') || !iosView.includes('min(11.5, box.width * 0.42)')) {
  fail('iOS ruku margin stack should be tiny (~0.95×row, ع ≤11.5)');
}
if (!iosView.includes('let minGap: CGFloat = 2.2') || !iosView.includes('let hairClear: CGFloat = 2') || !iosView.includes('slotH = content.height / 4')) {
  fail('iOS ruku stack needs 4 equal slots with ≥2.2pt gaps and hairline clearance');
}
if (!iosView.includes('المنزل') || !iosView.includes('func manzilNumber(forSurah')) {
  fail('iOS must draw المنزل via manzilNumber(forSurah:)');
}
if (!iosView.includes('outerBottom + 3') || !iosView.includes('manzilBand')) {
  fail('iOS المنزل must sit below the gold frame (outerBottom + 3), not under الجزء');
}
if (!iosView.includes('headerSurah = json["headerSurah"]')) {
  fail('iOS must parse headerSurah for manzil placement');
}
if (!iosView.includes('case 5...9: return 2') || !iosView.includes('case 37...49: return 6') || !iosView.includes('default: return 7')) {
  fail('iOS manzil ranges must cover the 7 weekly divisions');
}
if (!iosView.includes('func drawInkLabel') || !iosView.includes('func ayahMarkerAfterPause')) {
  fail('iOS must ink-place pause labels and glue pauses to ayah markers');
}
if (!iosView.includes('func placeRukuAinAboveCircles') || !iosView.includes('endAyah')) {
  fail('iOS must place ruku ع above the end-ayah circle');
}
if (!iosView.includes('func paintedOrnamentTop') || !iosView.includes('paintedOrnamentTop(run:')) {
  fail('iOS waqf/circle ع must use paintedOrnamentTop matching drawAyahOrnaments');
}
if (!iosView.includes('let scale: CGFloat = 0.28') || !iosView.includes('if inkBottom - height < rowTop - 6 { continue }')) {
  fail('iOS circle ع should be ~0.28×body and skip when there is no room');
}
if (!fs.readFileSync(path.join(ROOT, 'utils', 'hifz16.ts'), 'utf8').includes('endAyah: ruku.endAyah')) {
  fail('marginMarks must pass ruku endAyah for circle placement');
}
if (!iosView.includes('case 0x06D9: return "لا"') || !iosView.includes('case 0x06E9: return "سجدة"')) {
  fail('iOS missing pause labels for لا / سجدة');
}
if (!iosView.includes('Single-row header: الجزء left | page center | surah right') || !iosView.includes('forceFillCap')) {
  fail('iOS header must be juz|page|surah and ayah forceFill must use forceFillCap');
}
if (!iosView.includes('drawSajdahMarginMark') || !iosView.includes('isDecorativeStopMark')) {
  fail('iOS must draw sajdah margin notes and skip decorative stop marks');
}
if (!iosView.includes('surahHeadings')) {
  fail('iOS must parse surahHeadings for Makki/Madani');
}
if (!iosView.includes('drawOpeningPlaque(line:') || !iosView.includes('آياتها \\(arabicDigits(meta.ayahCount))')) {
  fail('iOS opening plaque must draw Makki/Madani + ayah count');
}
if (!iosView.includes('func spanInkBounds') || !iosView.includes('alpha: 0.55')) {
  fail('iOS playback highlight must use span ink bounds (not a full-row band)');
}
if (!iosView.includes('highlights.append(visual)') || !iosView.includes('previous.union(visual)')) {
  fail('iOS playback highlight must merge adjacent same-row spans');
}
if (
  !iosView.includes('let sidePad: CGFloat = 7') ||
  !iosView.includes('let endTrim: CGFloat = 3') ||
  !iosView.includes('ink.insetBy(dx: -sidePad, dy: -4.5)') ||
  !iosView.includes('rowH * 0.20')
) {
  fail('iOS playback highlight must keep side pad with a slight end trim so it does not invade the next ayah');
}
if (!iosView.includes('func surahSideSlots') || !iosView.includes('func drawSurahCenterContent')) {
  fail('iOS surah banner must use measured side slots and a clipped center');
}
if (!iosView.includes('minScale: 0.62') || !iosView.includes('clip: true')) {
  fail('iOS banner fitting must allow scale down to 0.62 with slot clipping');
}
if (!iosView.includes('Self.inlineBismillah') || !iosView.includes('nameH')) {
  fail('iOS inline bismillah must stack under the surah name inside the center slot');
}
if (!iosView.includes('"الربع"') || !iosView.includes('"النصف"') || !iosView.includes('"الثلثة"')) {
  fail('iOS rub labels should print الربع / النصف / الثلثة');
}
if (!iosView.includes('leftOuterPad: CGFloat = 2') || !iosView.includes('rightOuterPad: CGFloat = 4')) {
  fail('iOS should use asymmetric outer pads (2 / 4) for a wider text column');
}

// Pause marks that only have spaces/tatweel/annotation dots before ﴿n﴾ must glue.
{
  const pauseRe = /[\u0614\u0615\u06D6-\u06DC\u06E9]/g;
  const markerRe = /﴿[٠-٩۰-۹0-9]+﴾/;
  let glueCases = 0;
  for (const page of payload.pages) {
    for (const line of page.lines || []) {
      if (line.type !== 'ayah' || typeof line.text !== 'string') continue;
      const text = line.text;
      let m;
      pauseRe.lastIndex = 0;
      while ((m = pauseRe.exec(text))) {
        const rest = text.slice(m.index + m[0].length);
        const skipped = rest.replace(/^[\s\u0640\u06EA-\u06ED]+/, '');
        if (markerRe.test(skipped) && skipped.search(markerRe) === 0) glueCases += 1;
      }
    }
  }
  if (glueCases < 200) {
    fail(`expected many pause→ayah glue cases, found ${glueCases}`);
  }
  console.log(`[verify:hifz15] pause→ayah glue cases: ${glueCases}`);
}
if (!androidView.includes('marksGutterDp = 26f') || !androidView.includes('midAyahPreferredScale')) {
  fail('Android Hifz15PageView missing marksGutterDp=26 or iOS-scale midAyahPreferredScale');
}
if (!androidView.includes('circleWaqf') || !androidView.includes('placeDeferredCircleWaqf') || !androidView.includes('placeRukuAinAboveCircles')) {
  fail('Android must parse/draw circleWaqf and ruku ع on circles');
}
if (!androidView.includes('المنزل') || !androidView.includes('fun manzilNumber') || !androidView.includes('headerSurah')) {
  fail('Android must draw المنزل via headerSurah / manzilNumber');
}
if (!androidView.includes('stretchPrepared') || !androidView.includes('prepareAyahLine(line.text)')) {
  fail('Android must lift pauses before stretch (prepare then stretchPrepared)');
}
if (
  !androidView.includes('drawBaseline: Float')
  || !androidView.includes('drawBaseline + ink.top')
  || !androidView.includes('drawBaseline + ink.bottom')
) {
  fail('Android playback highlight must align Y to drawBaseline + ink bounds');
}
if (androidView.includes('top + drop,\n') && androidView.includes('visualBottom,')) {
  fail('Android playback highlight must not use row top+opticalDrop for Y');
}
if (
  !androidView.includes('val side = 3f * density')
  || !androidView.includes('val startPad = 5f * density')
  || !androidView.includes('val ornamentGap = 4f * density')
  || !androidView.includes('val topPad = 5f * density')
  || !androidView.includes('val bottomPad = 8f * density')
  || !androidView.includes('bodyRight + startPad')
  || !androidView.includes('ink.bottom + bottomPad')
) {
  fail('Android playback highlight must pad RTL start and drop the bottom edge clear of kasra');
}
{
  const onDraw = androidView.slice(androidView.indexOf('override fun onDraw'), androidView.indexOf('private fun ensureBodyBitmap'));
  const paperAt = onDraw.indexOf('canvas.drawColor(paperColor)');
  const hlAt = onDraw.indexOf('drawActiveHighlights(canvas)');
  const bmpAt = onDraw.indexOf('canvas.drawBitmap(frozen');
  if (paperAt < 0 || hlAt < 0 || bmpAt < 0 || !(paperAt < hlAt && hlAt < bmpAt)) {
    fail('Android onDraw must paint paper → highlights → body bitmap so mint sits behind glyphs');
  }
}
if (!androidView.includes('PorterDuff.Mode.CLEAR') || androidView.includes('private fun drawPageBody(canvas: Canvas) {\n    canvas.drawColor(paperColor)')) {
  fail('Android body bitmap must stay transparent (no opaque paper fill) so highlights show under text');
}
if (
  !androidView.includes('val manzilBand = 20f * density')
  || !androidView.includes('bottomInset - manzilBand')
  || !androidView.includes('val textBottom = outerBottom - 9f * density')
  || !androidView.includes('val manzilBoxTop = outerBottom + 1.5f * density')
  || !androidView.includes('val manzilBoxH = 16f * density')
) {
  fail('Android gold frame must sit 4dp lower with anchored textBottom (outerBottom - 9) and المنزل below (outerBottom + 1.5)');
}
if (
  !androidView.includes('val cardNudge = 3f * density')
  || !androidView.includes('val contentTop = top + ruleGap + drop')
  || !androidView.includes('contentTop + cardNudge')
) {
  fail('Android surah card rect must nudge down without moving title baselines off contentTop');
}
if (
  !androidView.includes('val inset = 2.2f * density')
  || !androidView.includes('canvas.drawRoundRect(inner,')
  || !androidView.includes('val metaBaseline = (band.top + band.bottom) / 2f')
) {
  fail('Android surah card must use a neat inset gold rounded border with vertically centered meta');
}
if (!androidView.includes('fun pauseFloorScale') || !androidView.includes('0.28f')) {
  fail('Android pause floor should follow iOS (~0.24–0.28)');
}
if (!androidView.includes('0x06D9 -> "لا"') || !androidView.includes('0x06E9 -> "سجدة"')) {
  fail('Android missing pause labels for لا / سجدة');
}
if (!androidView.includes('Header: الجزء left | page center | surah right')) {
  fail('Android header must be juz|page|surah');
}
if (!androidView.includes('drawMuanaqaDots') || !androidView.includes('drawSideNoteMark')) {
  fail('Android must paint muanaqa dots and sajdah/muanaqa side notes');
}
if (!androidView.includes('surahHeadings')) {
  fail('Android must parse surahHeadings for Makki/Madani');
}
if (!androidView.includes('drawOpeningNamePlaque') || !androidView.includes('"آياتها ${toArabicNumerals(ayahCount)}"')) {
  fail('Android opening plaque must draw Makki/Madani + ayah count');
}
const rnView = fs.readFileSync(path.join(ROOT, 'components', 'quran', 'Hifz16View.tsx'), 'utf8');
if (!rnView.includes('const MARKS_GUTTER = 36') || !rnView.includes('pageWithGutter')) {
  fail('RN Hifz16View missing outer marks gutter layout');
}
if (!rnView.includes('fontSize * 0.85') || !rnView.includes('fontSize * 0.6')) {
  fail('RN PauseColumn should prefer ~0.85× body with floor ~0.6×');
}
if (!rnView.includes("return 'لا'") || !rnView.includes("return 'سجدة'")) {
  fail('RN missing pause labels for لا / سجدة');
}
if (!rnView.includes('metaSurahRight') || !rnView.includes('MuanaqaDots') || !rnView.includes("mark.kind === 'sajdah'")) {
  fail('RN must use surah-right header thirds, MuanaqaDots, and sajdah margin notes');
}
const hifz16 = fs.readFileSync(path.join(ROOT, 'utils', 'hifz16.ts'), 'utf8');
if (!hifz16.includes('HIFZ_SAJDAH_LOCI') || !hifz16.includes("kind: 'muanaqa'")) {
  fail('hifz16 must define sajdah loci and muanaqa margin marks');
}
if (!rnView.includes('surahHeaderSideNote')) {
  fail('RN surah header should show Makki/Madani side notes');
}

console.log(
  `[verify:hifz15] PASS: 610 pages, 15 rows/page, 30 juz, 114 surah headings, 6236 ayahs, 558 rukus, 240 rubs, pagesSha256=${pageTextHash.slice(0, 12)}…`,
);
