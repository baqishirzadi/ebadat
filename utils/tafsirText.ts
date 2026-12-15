/**
 * Presentation helpers for tafsir commentary paragraphs.
 */

/** ﷺ ﷻ and Unicode 14 honorific ligatures (FD40–FD4F); legacy ticks kept for safety. */
const HONORIFIC_CHAR_RE = /[\uFDFA\uFDFB\uFD40-\uFD4F\u0610-\u0613]/u;

const LEGACY_HONORIFIC_TO_LIGATURE: Record<string, string> = {
  '\u0610': '\uFDFA', // sallallah annotation → ﷺ
  '\u0611': '\uFD47', // alayhis annotation → FD47
  '\u0612': '\uFD40', // rahimah annotation → FD40
  '\u0613': '\uFD41', // radi annotation → FD41
};

export type TafsirHonorificPiece = {
  kind: 'text' | 'honorific';
  value: string;
};

/** Split commentary into plain text and honorific ligature runs. */
export function splitTafsirHonorifics(text: string): TafsirHonorificPiece[] {
  const raw = String(text ?? '');
  if (!raw) return [{ kind: 'text', value: '' }];

  const pieces: TafsirHonorificPiece[] = [];
  let last = 0;
  HONORIFIC_CHAR_RE.lastIndex = 0;
  for (const match of raw.matchAll(new RegExp(HONORIFIC_CHAR_RE.source, 'gu'))) {
    const index = match.index ?? 0;
    if (index > last) {
      pieces.push({ kind: 'text', value: raw.slice(last, index) });
    }
    const glyph = match[0];
    pieces.push({
      kind: 'honorific',
      value: LEGACY_HONORIFIC_TO_LIGATURE[glyph] ?? glyph,
    });
    last = index + glyph.length;
  }
  if (last < raw.length) {
    pieces.push({ kind: 'text', value: raw.slice(last) });
  }
  return pieces.length > 0 ? pieces : [{ kind: 'text', value: raw }];
}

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
    // Strip the leading bullet from body — the UI re-adds «• » when bullet is true.
    return { body: withoutBullet, bullet };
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
