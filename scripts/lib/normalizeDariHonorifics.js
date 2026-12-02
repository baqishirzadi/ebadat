/**
 * Expand Word-font honorific letter stubs in Anwar Dari tafsir to compact Unicode marks.
 *
 * All honorifics use Arabic Presentation Forms ligatures (same family as ﷺ / ﷻ):
 *   ص → ﷺ U+FDFA (Prophet Muhammad)
 *   ب / س → U+FD41 radi (male) / U+FD42 (female names)
 *   ش → U+FD43 radi plural (companions)
 *   ÷ / ‡ → U+FD47 alayhi as-salaam (other prophets / angels)
 *
 * Long spelled-out phrases collapse to the same ligatures:
 *   رضی الله تعالی عنه/ها/هم → FD41 / FD42 / FD43
 *   علیه‌السلام → FD47
 *   جل جلاله → ﷻ
 *
 * Legacy annotation signs U+0611 / U+0613 are migrated to FD47 / FD41.
 *
 * IMPORTANT: stub letters must be separated by real whitespace (`\s+`),
 * never optional `\s*`, or the final letter of names like عباس/کتاب is eaten.
 */

const BOUNDARY = '(?=[\\s،.؛:;!?؟۔»"\'\\)\\]\\}/]|$)';
/** After distinctive prophet titles: boundary, tatweel, or glued next Arabic token. */
const AFTER_SAD = '(?=[\\s،.؛:;!?؟۔»"\'\\)\\]\\}/]|ـ|[\\u0600-\\u06FF]|$)';

const SALALLAH = 'ﷺ';
/** U+FD41 ARABIC LIGATURE RADI ALLAAHU ANH */
const RADI_MALE = '\uFD41';
/** U+FD42 ARABIC LIGATURE RADI ALLAAHU ANHAA */
const RADI_FEMALE = '\uFD42';
/** U+FD43 ARABIC LIGATURE RADI ALLAAHU ANHUM */
const RADI_PLURAL = '\uFD43';
/** Default radi when gender is unknown — male form (most common). */
const RADI = RADI_MALE;
/** U+FD47 ARABIC LIGATURE ALAYHI AS-SALAAM — other prophets / angels. */
const ALAYHIS = '\uFD47';
/** U+FD48 ARABIC LIGATURE ALAYHIM AS-SALAAM */
const ALAYHIM = '\uFD48';
/** U+FD40 ARABIC LIGATURE RAHIMAHU ALLAAH — scholars. */
const RAHIMAHU = '\uFD40';
/** U+FDFB ARABIC LIGATURE JALLAJALALOUHOU — after Allah / خدا. */
const JALLA = 'ﷻ';

/** All presentation-form honorific ligatures used in Anwar prose. */
const HONORIFIC_CLASS = `${SALALLAH}${JALLA}${RAHIMAHU}${RADI_MALE}${RADI_FEMALE}${RADI_PLURAL}${ALAYHIS}${ALAYHIM}`;

const FEMALE_NAMES = [
  'عائشه',
  'عایشه',
  'حفصه',
  'فاطمه',
  'خدیجه',
  'ام‌سلمه',
  'ام سلمة',
  'ام‌سلمة',
  'ام المؤمنین',
  'ام‌المؤمنین',
  'زینب',
  'میمونه',
  'اسماء',
  'صفیه',
  'رقیه',
  'ام حبیبه',
  'ام‌حبیبه',
];

const MALE_NAME_TAILS = [
  'عباس',
  'مسعود',
  'عمر',
  'عثمان',
  'علی',
  'ابوبکر',
  'ابو بکر',
  'بکر',
  'هریره',
  'ابوهریره',
  'أبوهریره',
  'انس',
  'مالک',
  'جابر',
  'خدری',
  'ابوذر',
  'أبوذر',
  'ذر',
  'طلحه',
  'زبیر',
  'زید',
  'سعید',
  'بلال',
  'حذیفه',
  'حذیفة',
  'معاذ',
  'المقداد',
  'سلمان',
  'عمار',
  'کعب',
  'وهب',
  'عوف',
  'حسین',
  'حسن',
  'المعلی',
  'معلی',
  'طالب',
  'ایاس',
  'بریده',
  'بریدة',
  'نعمان',
  'سعد',
  'سهل',
  'براء',
  'ثابت',
  'عباده',
  'عبادة',
  'اسامه',
  'أسامه',
  'جریر',
  'مغیره',
  'مغیرة',
  'عروه',
  'عروة',
  'مسور',
  'عدی',
  'واثله',
  'واثلة',
  'عمرو',
];

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Collapse already-expanded long honorific phrases to compact marks.
 * @param {string} text
 * @returns {string}
 */
function collapseLongHonorificPhrases(text) {
  return text
    .replace(/رضی\s+الله(?:\s+تعالی)?\s+عنهم/g, RADI_PLURAL)
    .replace(/رضي\s+الله(?:\s+تعالی)?\s+عنهم/g, RADI_PLURAL)
    .replace(/رضی\s+الله(?:\s+تعالی)?\s+عنها/g, RADI_FEMALE)
    .replace(/رضي\s+الله(?:\s+تعالی)?\s+عنها/g, RADI_FEMALE)
    .replace(/رضی\s+الله(?:\s+تعالی)?\s+عنه/g, RADI_MALE)
    .replace(/رضي\s+الله(?:\s+تعالی)?\s+عنه/g, RADI_MALE)
    .replace(/علیهم(?:‌|\s+)?السلام|عليهم(?:‌|\s+)?السلام/g, ALAYHIM)
    .replace(/علیه‌السلام|علیه\s+السلام|عليه‌السلام|عليه\s+السلام/g, ALAYHIS)
    .replace(/رحمه‌الله|رحمه\s+الله|رحمه الله/g, RAHIMAHU)
    .replace(/جل\s+جلاله/g, JALLA);
}

/**
 * Migrate legacy annotation signs and Word daggers to presentation ligatures.
 * @param {string} text
 * @returns {string}
 */
function migrateLegacyHonorificMarks(text) {
  return text
    .replace(/\u0613/g, RADI_MALE) // old radi annotation → FD41
    .replace(/\u0611/g, ALAYHIS) // old alayhis annotation → FD47
    .replace(/\u0612/g, RAHIMAHU) // old rahmatullah annotation → FD40
    .replace(/‡/g, ALAYHIS)
    .replace(/÷/g, ALAYHIS);
}

/**
 * @param {string} text
 * @param {string} titlePattern
 * @param {string} afterLookahead
 * @returns {string}
 */
function replaceProphetSad(text, titlePattern, afterLookahead = AFTER_SAD) {
  return text
    .replace(new RegExp(`(${titlePattern})\\s+صـ+`, 'g'), `$1 ${SALALLAH} `)
    .replace(
      new RegExp(`(${titlePattern})\\s+ص${afterLookahead}`, 'g'),
      `$1 ${SALALLAH} `,
    );
}

/**
 * @param {string} text
 * @returns {string}
 */
function expandProphetSad(text) {
  let out = text;

  // OCR/export truncation: رسول خد ص → رسول خدا ﷺ
  out = out.replace(/رسول\s+خد\s+صـ+/g, `رسول خدا ${SALALLAH} `);
  out = out.replace(
    new RegExp(`رسول\\s+خد\\s+ص${AFTER_SAD}`, 'g'),
    `رسول خدا ${SALALLAH} `,
  );

  // High-confidence phrases — allow glued ص (Word export often drops the following space).
  const distinctive = [
    'رسول\\s+گرامی(?:\\s+خویش)?',
    'رسول\\s+اکرم',
    'رسول‌اکرم',
    'رسول\\s+خدا',
    'رسول‌خدا',
    'رسولخدا',
    'رسول\\s+الله',
    'رسول‌الله',
    'رسول\\s+کریم',
    'رسول\\s+معظم',
    'رسول\\s+مبارک',
    'رسول\\s+خویش',
    'رسول\\s+خود',
    'رسول\\s+وی',
    'رسول\\s+او',
    'رسول\\s+ایشان',
    'رسول\\s+ما',
    'رسولش',
    'پیامبر\\s+گرامی\\s+اسلام',
    'پیامبر\\s+آخرالزمان',
    'پیامبر\\s+اکرم',
    'پیامبر\\s+خدا',
    'پیامبرخدا',
    'پیامبر\\s+ما',
    'پیامبرما',
    'پیامبر\\s+خویش',
    'پیامبر\\s+خود',
    'پیامبر\\s+وی',
    'پیامبر\\s+او',
    'پیامبر\\s+ایشان',
    'پیامبر\\s+شان',
    'پیامبرشان',
    'پیامبرش',
    'نبی\\s+اکرم',
    'نبی‌اکرم',
    'نبی\\s+الله',
    'آن\\s+حضرت',
    'حضرت\\s+محمد',
    'خاتم\\s+النبیین',
    'خاتم‌النبیین',
    'خاتم\\s+الانبیا',
    'خاتم‌الانبیا',
    'سیدالبشر',
    'سید\\s+البشر',
    'مسجدالنبی',
    'مسجد\\s+النبی',
    'شریعت\\s+محمدی',
    'ای\\s+محمد',
    'امت\\s+محمد',
    'بعثت\\s+(?:حضرت\\s+)?محمد',
    'سوی\\s+محمد',
    'به\\s+محمد',
  ];
  for (const title of distinctive) {
    out = replaceProphetSad(out, title, AFTER_SAD);
  }

  // Distinctive single tokens that still appear as Word stubs; allow glue.
  for (const title of [
    'محمدی',
    'نبوی',
    'مصطفی',
    'آخرالزمان',
    'النبیین',
    'الانبیا',
    'النبی',
    'گرامیش',
    'مسجدالنبی',
    'خاتم',
  ]) {
    out = replaceProphetSad(out, title, AFTER_SAD);
  }

  // Ambiguous short tokens — boundary only (never eat next word starting with ص).
  for (const title of [
    'پیامبر',
    'رسول',
    'حضرت',
    'اکرم',
    'محمد',
    'احمد',
    'اسلام',
    'معصوم',
    'مقبول',
    'مبارک',
    'معظم',
    'کریم',
    'الله',
    'خدا',
    'نبوت',
    'الاطلاق',
    'رحمت',
    'حق',
    'خویش',
    'خود',
    'ما',
    'وی',
    'او',
    'ایشان',
    'شان',
    'شما',
  ]) {
    out = replaceProphetSad(out, title, BOUNDARY);
  }

  return out;
}

/**
 * @param {string} text
 * @returns {string}
 */
function expandPluralShin(text) {
  let out = text.replace(
    new RegExp(
      `(صحابه(?:\\s+کرام)?|اصحاب(?:\\s+کرام)?|انصار|صحابه‌کرام)\\s+ش${BOUNDARY}`,
      'g',
    ),
    `$1 ${RADI_PLURAL}`,
  );

  // Named companions occasionally got ش instead of ب/س
  out = expandNamedLetter(out, 'ش', RADI_FEMALE, FEMALE_NAMES);
  out = expandNamedLetter(out, 'ش', RADI_MALE, MALE_NAME_TAILS);
  out = out.replace(
    new RegExp(
      `((?:ابن|ابو|ابی|أبو|أبی|بن)\\s+[\\u0600-\\u06FF]{2,}(?:\\s+[\\u0600-\\u06FF]{2,}){0,2})\\s+ش${BOUNDARY}`,
      'g',
    ),
    `$1 ${RADI_MALE}`,
  );

  return out;
}

/**
 * @param {string} text
 * @param {'ب'|'س'|'ش'} letter
 * @param {string} honorific
 * @param {string[]} names
 * @returns {string}
 */
function expandNamedLetter(text, letter, honorific, names) {
  let out = text;
  const sorted = [...names].sort((a, b) => b.length - a.length);
  for (const name of sorted) {
    out = out.replace(
      new RegExp(`(${escapeRegExp(name)})\\s+${letter}${BOUNDARY}`, 'g'),
      `$1 ${honorific}`,
    );
  }
  return out;
}

/**
 * @param {string} text
 * @returns {string}
 */
function expandNasabMarkers(text) {
  return text
    .replace(
      new RegExp(
        `((?:ابن|ابو|ابی|أبو|أبی|بن)\\s+[\\u0600-\\u06FF]{2,}(?:\\s+[\\u0600-\\u06FF]{2,}){0,2})\\s+[بس]${BOUNDARY}`,
        'g',
      ),
      `$1 ${RADI_MALE}`,
    )
    .replace(
      new RegExp(
        `(عبد(?:الله|الرحمن|العزیز|الملک|الوهاب)(?:\\s+بن\\s+[\\u0600-\\u06FF]{2,})?)\\s+[بس]${BOUNDARY}`,
        'g',
      ),
      `$1 ${RADI_MALE}`,
    );
}

/**
 * @param {string} text
 * @returns {string}
 */
function expandRemainingCompanionLetters(text) {
  const skip = new Set([
    'است', 'بود', 'شد', 'که', 'این', 'آن', 'او', 'وی', 'هر', 'از', 'در', 'به', 'با', 'تا', 'یا',
    'هم', 'نیز', 'پس', 'چون', 'اگر', 'ولی', 'اما', 'بلکه', 'فقط', 'خود', 'چنین', 'برای', 'نزد',
    'روی', 'زیر', 'بالا', 'بین', 'میان', 'قبل', 'بعد', 'هنگام', 'وقت', 'هیچ', 'همه', 'تمام',
    'یک', 'دو', 'سه', 'چند', 'بعضی', 'برخی', 'دیگر', 'همین', 'همان', 'چرا', 'چگونه', 'کجا',
    'سوره', 'آیه', 'آیات', 'قرآن', 'کتاب', 'حدیث', 'شریف', 'کریمه', 'جل', 'جلال', 'خدا',
    'تعالی', 'عنه', 'عنها', 'عنهم', 'کتای', 'امر', 'یطوف',
  ]);

  return text.replace(
    new RegExp(`([\\u0600-\\u06FF]{2,})\\s+([بس])${BOUNDARY}`, 'g'),
    (full, word) => {
      if (skip.has(word)) return full;
      return `${word} ${RADI_MALE}`;
    },
  );
}

/**
 * Normalize spacing around honorific marks and collapse duplicates.
 * @param {string} text
 * @returns {string}
 */
function finalizeHonorificSpacing(text) {
  let out = text;
  const classRe = `[${HONORIFIC_CLASS}]`;

  // Ensure a single space before honorific ligatures when mid-prose.
  out = out
    .replace(new RegExp(`([^\\s])(${classRe})`, 'g'), '$1 $2')
    .replace(new RegExp(`(${classRe})\\s+(?=[\\u0600-\\u06FF«"'(])`, 'g'), '$1 ')
    .replace(new RegExp(`(${classRe}){2,}`, 'g'), '$1');

  out = out
    .replace(new RegExp(`(?:${escapeRegExp(SALALLAH)}\\s*){2,}`, 'g'), `${SALALLAH} `)
    .replace(new RegExp(`(?:${escapeRegExp(RADI_MALE)}\\s*){2,}`, 'g'), `${RADI_MALE} `)
    .replace(new RegExp(`(?:${escapeRegExp(RADI_FEMALE)}\\s*){2,}`, 'g'), `${RADI_FEMALE} `)
    .replace(new RegExp(`(?:${escapeRegExp(RADI_PLURAL)}\\s*){2,}`, 'g'), `${RADI_PLURAL} `)
    .replace(new RegExp(`(?:${escapeRegExp(ALAYHIS)}\\s*){2,}`, 'g'), `${ALAYHIS} `)
    .replace(new RegExp(`(?:${escapeRegExp(ALAYHIM)}\\s*){2,}`, 'g'), `${ALAYHIM} `)
    .replace(new RegExp(`(?:${escapeRegExp(RAHIMAHU)}\\s*){2,}`, 'g'), `${RAHIMAHU} `)
    .replace(new RegExp(`(?:${escapeRegExp(JALLA)}\\s*){2,}`, 'g'), `${JALLA} `)
    .replace(/\s{2,}/g, ' ');

  return out;
}

/**
 * @param {string} input
 * @returns {string}
 */
function normalizeDariHonorifics(input) {
  let text = String(input || '');

  // Migrate old annotation ticks / Word daggers before phrase collapse.
  text = migrateLegacyHonorificMarks(text);

  // First collapse already-spelled phrases from prior polish runs.
  text = collapseLongHonorificPhrases(text);

  text = expandProphetSad(text);
  text = text.replace(/([^\s،.؛:;!?؟۔»"'\(\[]{2,})\s+[÷‡]/g, `$1 ${ALAYHIS}`);
  text = expandPluralShin(text);
  text = expandNamedLetter(text, 'ب', RADI_FEMALE, FEMALE_NAMES);
  text = expandNamedLetter(text, 'س', RADI_FEMALE, FEMALE_NAMES);
  text = expandNasabMarkers(text);
  text = expandNamedLetter(text, 'ب', RADI_MALE, MALE_NAME_TAILS);
  text = expandNamedLetter(text, 'س', RADI_MALE, MALE_NAME_TAILS);
  text = expandRemainingCompanionLetters(text);

  text = text
    .replace(/خداوند\s*[ﷲﻷأ]/g, `خداوند ${JALLA}`)
    .replace(/خدای\s*[ﷲﻷأ]/g, `خدای ${JALLA}`)
    .replace(/(^|[^\u0600-\u06FF])أ(?=[^\u0600-\u06FF]|$)/g, `$1${JALLA}`);

  // Catch any phrases / legacy marks reintroduced by earlier steps (defensive).
  text = collapseLongHonorificPhrases(text);
  text = migrateLegacyHonorificMarks(text);
  text = finalizeHonorificSpacing(text);

  return text;
}

module.exports = {
  normalizeDariHonorifics,
  SALALLAH,
  RADI,
  RADI_MALE,
  RADI_FEMALE,
  RADI_PLURAL,
  ALAYHIS,
  ALAYHIM,
  RAHIMAHU,
  JALLA,
};
