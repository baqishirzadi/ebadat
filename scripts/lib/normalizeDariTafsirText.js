/**
 * Build-time Dari prose cleanup for tafsir JSON.
 * Keeps meaningful existing ZWNJ (می‌ / نمی‌ / بی‌ / …) and fixes Word-export glitches.
 * Does not invent new ZWNJ inside ordinary words.
 */

const ZWNJ = '\u200c';

/**
 * @param {string} input
 * @returns {string}
 */
function normalizeDariTafsirText(input) {
  let text = String(input || '');

  // Closed honorific / symbol fixes from the Word export only.
  text = text
    .replace(/رسول\s*خدا\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'رسول خدا ﷺ')
    .replace(/پیامبر\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'پیامبر ﷺ')
    .replace(/رسول‌الله\s*ص(?=[\s\.\,،؛:!؟»"'\)\]\}]|$)/g, 'رسول‌الله ﷺ')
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

  // Only protect verbal/prefix ZWNJ when the next character is a real letter,
  // never punctuation (otherwise «گرامی + ZWNJ + ،» matches the trailing «می»).
  const letter = '[\\u0621-\\u063A\\u0641-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC]';
  text = text.replace(
    new RegExp(`(ن?می|بی)${ZWNJ}(${letter}[\\u0600-\\u06FF]*)`, 'g'),
    (_, prefix, rest) => protect(`${prefix}${ZWNJ}${rest}`),
  );
  text = text.replace(
    new RegExp(
      `(${letter}{2,})${ZWNJ}(ها|های|هایی|تر|ترین|ام|ات|اش|ای|اید|ایم|اند)(?!${letter})`,
      'g',
    ),
    (_, stem, suffix) => protect(`${stem}${ZWNJ}${suffix}`),
  );
  text = text.replace(
    new RegExp(`هم${ZWNJ}?اکنون`, 'g'),
    () => protect(`هم${ZWNJ}اکنون`),
  );

  // Remaining ZWNJ was wrongly used instead of a normal space (سوره‌را، است‌،).
  text = text.replace(new RegExp(`${ZWNJ}([،.؛:!?])`, 'g'), '$1');
  text = text.replace(new RegExp(ZWNJ, 'g'), ' ');

  text = text.replace(/\uE000(\d+)\uE001/g, (_, index) => protected[Number(index)] || '');
  // Safety: restored tokens must not keep ZWNJ immediately before punctuation.
  text = text.replace(new RegExp(`${ZWNJ}([،.؛:!?])`, 'g'), '$1');

  // Common glued preposition+word from the OCR/Word export.
  text = text.replace(
    /(^|[^\u0600-\u06FF])(از|به|در|بر|با|تا|که)(?=[\u0600-\u06FF]{3,})/g,
    '$1$2 ',
  );

  // Spacing around punctuation / quotes.
  text = text
    .replace(/\s+([،.؛:!?])/g, '$1')
    .replace(/([،.؛:!?])(?=[\u0600-\u06FFa-zA-Z0-9«»"'\(])/g, '$1 ')
    .replace(/([«])\s+/g, '$1')
    .replace(/\s+([»])/g, '$1')
    .replace(/([»])(?=[\u0600-\u06FF])/g, '$1 ')
    .replace(/:\s*\.\s*/g, ': ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (/^[\.،؛:\-–—]+$/.test(text)) return '';
  text = text.replace(/(^|\s)[\.،؛:](?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();

  return text;
}

module.exports = {
  normalizeDariTafsirText,
};
