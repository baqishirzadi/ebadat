/**
 * Presentation helpers for tafsir commentary paragraphs.
 */

/**
 * Structural Anwar labels that should render bold before the colon.
 * Optional «آن» covers forms like «وجه تسمیه آن:» / «فضیلت آن:».
 */
const STRUCTURAL_LABEL_RE = new RegExp(
  [
    '^(',
    [
      'وجه\\s+تسمیه(?:\\s*آن)?',
      'فضیلت(?:\\s*آن)?',
      'حکم(?:\\s*آن)?',
      'سبب\\s+نزول',
      'نکته',
      'فایده',
      'فائده',
      'تنبیه',
      'مسئله',
      'مناسبت',
      'ارتباط',
    ].join('|'),
    ')\\s*:\\s*',
  ].join(''),
);

export type TafsirParagraphParts = {
  label?: string;
  body: string;
  bullet: boolean;
};

/** Split a leading structural label (e.g. «وجه تسمیه:») from the rest of the paragraph. */
export function splitTafsirParagraph(text: string): TafsirParagraphParts {
  const raw = String(text ?? '');
  const trimmed = raw.trimStart();
  const bullet = trimmed.startsWith('•');
  const withoutBullet = bullet ? trimmed.replace(/^•\s*/, '') : trimmed;
  const match = withoutBullet.match(STRUCTURAL_LABEL_RE);
  if (!match) {
    return { body: raw, bullet };
  }
  return {
    label: `${match[1]}:`,
    body: withoutBullet.slice(match[0].length),
    bullet,
  };
}

/** True when attribution already repeats the author name (Anwar header cleanup). */
export function attributionRepeatsAuthor(author: string | undefined, attribution: string | undefined): boolean {
  const a = (author || '').trim();
  const attr = (attribution || '').trim();
  if (!a || !attr) return false;
  return attr.includes(a);
}
