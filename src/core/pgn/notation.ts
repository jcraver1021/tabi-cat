import type {MoveText, Notation} from './types.ts';

const NUMBER = /^(\d+)([.…\s]*)/;
const RESULT = /^(?:\*|1[-–—]0|0[-–—]1|1\/2[-–—]1\/2|½[-–—]½)$/;
const NULL_MOVE = /^(?:--|Z0|0000|@@@@|null|pass)$/i;
const EN_PASSANT = /^e\.?p\.?$/i;
const CASTLING = /^([O0o][-–—][O0o](?:[-–—][O0o])?)([+#]*)(.*)$/;
const MOVE =
  /^P?([KQRBN]?[a-h]?[1-8]?[-x:]?[a-h][1-8](?:=?[QRBNKqrbnk])?)([+#]*)(.*)$/;

// prettier-ignore
const GLYPHS: Record<string, number> = {
  '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6,
  '=': 10, '∞': 13,
  '+=': 14, '+/=': 14, '⩲': 14, '=+': 15, '=/+': 15, '⩱': 15,
  '+/-': 16, '±': 16, '-/+': 17, '∓': 17,
  '+-': 18, '-+': 19,
  N: 146, D: 220,
};

/** "1.e4" gives two items; "e.p." gives none. */
export function readNotation(text: string): Notation[] {
  if (RESULT.test(text))
    return [
      {type: 'result', result: text.replace(/[–—]/g, '-').replace(/½/g, '1/2')},
    ];
  if (NULL_MOVE.test(text)) return [move('--', 'null')];

  const number = NUMBER.exec(text);
  if (number && (number[2] || number[0] === text)) {
    const [whole, digits, dots] = number;
    const blackToMove = /…|\.\s*\./.test(dots);
    const rest = text.slice(whole.length);
    return [
      {type: 'number', number: Number(digits), blackToMove},
      ...(rest ? readNotation(rest) : []),
    ];
  }

  if (/^[.…]+$/.test(text) || EN_PASSANT.test(text)) return [];
  if (/^\$\d+$/.test(text))
    return [{type: 'nag', nag: Number(text.slice(1)), written: text}];
  if (text === '$') return [{type: 'ignored', message: '"$" without a number'}];
  if (isGlyph(text)) return [glyph(text)];
  return readMove(text);
}

function readMove(text: string): Notation[] {
  const match = CASTLING.exec(text) ?? MOVE.exec(text);
  if (match) {
    const [, written, check, rest] = match;
    const san = cleanSan(written);
    if (rest === '' || EN_PASSANT.test(rest))
      return [move(san + check.slice(0, 1))];
    // "Qe2+-" and "Qe2+=" are evaluations, not checks.
    if (isGlyph(check + rest)) return [move(san), glyph(check + rest)];
    if (isGlyph(rest)) return [move(san + check.slice(0, 1)), glyph(rest)];
  }
  // Possibly a mistyped move: keep it, so replay reports it and stops the line.
  if (/[\p{L}\p{N}]/u.test(text)) return [move(text, 'unreadable')];
  return [{type: 'ignored', message: `Ignored unknown symbol "${text}"`}];
}

/** To chessops spelling: "O-O" for "0–0", "exd5" for "e:d5". */
function cleanSan(written: string): string {
  if (/^[O0o]/.test(written))
    return written.replace(/[0o]/g, 'O').replace(/[–—]/g, '-');
  return written.replace(':', 'x');
}

function isGlyph(text: string): boolean {
  return Object.hasOwn(GLYPHS, text);
}

function glyph(written: string): Notation {
  return {type: 'nag', nag: GLYPHS[written], written};
}

function move(san: string, kind: MoveText['kind'] = 'san'): Notation {
  return {type: 'move', san, kind};
}
