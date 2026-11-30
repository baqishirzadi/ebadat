/**
 * Build-time / polish-time Dari prose cleanup for Anwar tafsir JSON.
 * Keeps meaningful existing ZWNJ (می‌ / نمی‌ / بی‌ / …) and fixes Word-export glitches.
 * Does not invent new ZWNJ inside ordinary words or rewrite meaning.
 */

const ZWNJ = '\u200c';

const LETTER = '[\\u0621-\\u063A\\u0641-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC]';

/**
 * Re-join Word/OCR compounds that were wrongly spaced.
 * @param {string} text
 * @returns {string}
 */
function fixSpacedCompounds(text) {
  return text
    .replace(/بر\s+ابر/g, 'برابر')
    .replace(/در\s+خواست/g, 'درخواست')
    .replace(/به\s+ترین/g, 'بهترین')
    .replace(/به\s+تر(?!ین)(?=[\s،.؛:!?؟۔»"']|$)/g, 'بهتر')
    .replace(/بر\s+تری/g, 'برتری')
    // می + optional ZWNJ + با + space + شد (Word broke می‌باشد)
    .replace(/نمی\u200c?با\s+شد/g, 'نمی‌باشد')
    .replace(/می\u200c?با\s+شد/g, 'می‌باشد')
    .replace(/نمی\s+با\s+شد/g, 'نمی‌باشد')
    .replace(/می\s+با\s+شد/g, 'می‌باشد')
    .replace(/می\u200c?بر\s+ساند/g, 'می‌رساند')
    .replace(/بر\s+ساند/g, 'برساند')
    .replace(/آسیبی\u200c?\s*بر\s+ساند/g, 'آسیب برساند')
    .replace(/اونیست/g, 'او نیست')
    .replace(/قرارگرفته\s*اند/g, `قرار گرفته${ZWNJ}اند`)
    .replace(/قرارگرفته/g, 'قرار گرفته')
    // در + برداشتن/بردارنده (Word often inserts a space after در)
    .replace(/در\s+برداشتن/g, 'دربرداشتن')
    .replace(/در\s+برداشته/g, 'دربرداشته')
    .replace(/در\s+بردارد/g, 'دربردارد')
    .replace(/در\s+بردارنده/g, 'دربردارنده')
    .replace(/در\s+بردار/g, 'دربردار')
    .replace(/در\s+برداشت/g, 'دربرداشت')
    .replace(/در\s+بر\s+داشتن/g, 'دربرداشتن')
    .replace(/در\s+بر\s+داشته/g, 'دربرداشته')
    .replace(/در\s+بر\s+دارد/g, 'دربردارد')
    .replace(/در\s+بر\s+دارنده/g, 'دربردارنده')
    .replace(/در\s+بر\s+دار/g, 'دربردار')
    .replace(/در\s+بر\s+داشت/g, 'دربرداشت')
    .replace(/پروردگار\s*سبحان/g, 'پروردگار سبحان')
    .replace(/هم\s+اکنون/g, `هم${ZWNJ}اکنون`)
    .replace(/یک\s+جا/g, 'یکجا')
    .replace(/در\s+یافت/g, 'دریافت')
    .replace(/در\s+وغ/g, 'دروغ')
    .replace(/بر\s+ایم/g, 'برایم')
    .replace(/بر\s+ایمان/g, 'برایمان')
    .replace(/بر\s+هان/g, 'برهان')
    .replace(/با\s+ران(?=[\s،.؛:!?؟۔»"']|$)/g, 'باران')
    .replace(/در\s+خت/g, 'درخت')
    .replace(/بر\s+سانند/g, 'برسانند')
    .replace(/با\s+شید/g, 'باشید')
    .replace(/با\s+شد(?=[\s،.؛:!?؟۔»"']|$)/g, 'باشد')
    .replace(/طولانی\s+ترین/g, 'طولانی‌ترین')
    .replace(/در\s+باره/g, 'درباره')
    .replace(/در\s+برابر(?=[\u0600-\u06FF])/g, 'در برابر ')
    // Stray period mid-phrase from Word (به. معنای)
    .replace(/([بهکهازدر])\.\s+(?=[\u0600-\u06FF])/g, '$1 ');
}

/**
 * Mechanical guillemet cleanup without deleting quoted content.
 * @param {string} text
 * @returns {string}
 */
function fixGuillemets(text) {
  let out = text
    // Word artifact: … المثانی «. → … المثانی».
    .replace(/«\s*\./g, '».')
    .replace(/(\S)\s*«\./g, '$1».')
    .replace(/»\s*»/g, '»')
    .replace(/«\s*«/g, '«')
    // Space inside wrongly: « word → «word ; word » → word»
    .replace(/«\s+/g, '«')
    .replace(/\s+»/g, '»')
    // Closing quote glued to next Persian letter needs a space.
    .replace(/»(?=[\u0600-\u06FF])/g, '» ')
    // Opening quote after Persian letter needs a space.
    .replace(/([\u0600-\u06FF])«/g, '$1 «');

  let open = (out.match(/«/g) || []).length;
  let close = (out.match(/»/g) || []).length;
  // Ayah glosses often lost the opening guillemet: «ترجمه» ادامه…
  if (close > open) {
    out = `${'«'.repeat(close - open)}${out}`;
  }
  open = (out.match(/«/g) || []).length;
  close = (out.match(/»/g) || []).length;
  if (open > close) {
    out += '»'.repeat(open - close);
  }

  return out.replace(/\s{2,}/g, ' ');
}

/**
 * Add a terminal period when the paragraph looks like a finished sentence.
 * @param {string} text
 * @returns {string}
 */
function ensureTerminalPeriod(text) {
  const t = text.trim();
  if (!t) return t;
  if (t.length < 28) return t;
  if (/[.!?؟۔:…]$/.test(t)) return t;
  // Short bullet fragments stay without forced period.
  if (/^[•\-–—*]/.test(t) && t.length < 48) return t;
  return `${t}.`;
}

/**
 * @param {string} input
 * @param {{ ensurePeriod?: boolean }} [options]
 * @returns {string}
 */
function normalizeDariTafsirText(input, options = {}) {
  const ensurePeriod = options.ensurePeriod !== false;
  let text = String(input || '');

  // Closed honorific / symbol fixes from the Word export only.
  text = text
    .replace(/رسول\s*خدا\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'رسول خدا ﷺ')
    .replace(/پیامبر\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'پیامبر ﷺ')
    .replace(/رسول‌الله\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'رسول‌الله ﷺ')
    .replace(/آن\s*حضرت\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'آن حضرت ﷺ')
    .replace(/([^\s،.؛:!?»"'\(\[]{2,})\s*÷/g, '$1 علیه‌السلام')
    .replace(/خداوند\s*[ﷲﻷأ]/g, 'خداوند جل جلاله')
    .replace(/خدای\s*[ﷲﻷأ]/g, 'خدای جل جلاله')
    .replace(/(^|[^\u0600-\u06FF])أ(?=[^\u0600-\u06FF]|$)/g, '$1جل جلاله');

  // Arabic yeh/kaf in Dari prose.
  text = text.replace(/ي/g, 'ی').replace(/ك/g, 'ک');

  // Protect already-correct ZWNJ compounds that appear in the source.
  const protected = [];
  const protect = (value) => {
    const key = `\uE000${protected.length}\uE001`;
    protected.push(value);
    return key;
  };

  text = text.replace(
    new RegExp(`(ن?می|بی)${ZWNJ}(${LETTER}[\\u0600-\\u06FF]*)`, 'g'),
    (_, prefix, rest) => protect(`${prefix}${ZWNJ}${rest}`),
  );
  text = text.replace(
    new RegExp(
      `(${LETTER}{2,})${ZWNJ}(ها|های|هایی|تر|ترین|ام|ات|اش|ای|اید|ایم|اند)(?!${LETTER})`,
      'g',
    ),
    (_, stem, suffix) => protect(`${stem}${ZWNJ}${suffix}`),
  );
  text = text.replace(
    new RegExp(`هم${ZWNJ}?اکنون`, 'g'),
    () => protect(`هم${ZWNJ}اکنون`),
  );

  // Remaining ZWNJ was wrongly used instead of a normal space (سوره‌را، است‌،).
  text = text.replace(new RegExp(`${ZWNJ}([،.؛:!?؟])`, 'g'), '$1');
  text = text.replace(new RegExp(ZWNJ, 'g'), ' ');

  text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => protected[Number(index)] || '');
  text = text.replace(new RegExp(`${ZWNJ}([،.؛:!?؟])`, 'g'), '$1');

  // Common glued preposition+word from the OCR/Word export.
  text = text.replace(
    /(^|[^\u0600-\u06FF])(از|به|در|بر|با|تا|که)(?=[\u0600-\u06FF]{3,})/g,
    '$1$2 ',
  );

  // Re-join known compounds after the generic preposition split.
  text = fixSpacedCompounds(text);

  text = fixGuillemets(text);

  // Spacing around punctuation / quotes.
  text = text
    .replace(/\s+([،.؛:!?؟۔])/g, '$1')
    .replace(/([،.؛:!?؟۔])(?=[\u0600-\u06FFa-zA-Z0-9«»"'\(])/g, '$1 ')
    .replace(/([«])\s+/g, '$1')
    .replace(/\s+([»])/g, '$1')
    .replace(/([»])(?=[\u0600-\u06FF])/g, '$1 ')
    .replace(/:\s*\.\s*/g, ': ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (/^[\.،؛:\-–—]+$/.test(text)) return '';
  text = text.replace(/(^|\s)[\.،؛:](?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();

  if (ensurePeriod) {
    text = ensureTerminalPeriod(text);
  }

  return text;
}

module.exports = {
  normalizeDariTafsirText,
  fixSpacedCompounds,
  fixGuillemets,
  ensureTerminalPeriod,
};
