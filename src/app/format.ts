import {
  sideToMove,
  type ExampleGame,
  type PlayedMove,
  type PositionKey,
  type Square,
} from '../core/index.ts';

// prettier-ignore
const NAGS: Record<number, string> = {
  1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!',
  7: '□', 10: '=', 13: '∞', 14: '⩲', 15: '⩱', 16: '±', 17: '∓', 18: '+−', 19: '−+',
  22: '⨀', 23: '⨀', 36: '↑', 40: '→', 132: '⇆', 138: '⊕', 140: '∆', 146: 'N',
};

export const nagText = (nags: readonly number[]): string =>
  nags.map(n => NAGS[n] ?? ` $${n}`).join('');

/** Hides commands such as [%clk 0:03:00]. */
export const commentText = (comment: string): string =>
  comment
    .replace(/\[%[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const commentTexts = (comments: readonly string[]): string[] => [
  ...new Set(comments.map(commentText).filter(Boolean)),
];

/** "3. " or "3... "; empty for Black's moves unless `first`. Counts from 1, since keys omit move numbers. */
export function moveNumber(
  start: PositionKey,
  index: number,
  first = false
): string {
  const half = index + (sideToMove(start) === 'black' ? 1 : 0);
  const number = Math.floor(half / 2) + 1;
  return half % 2 === 0 ? `${number}. ` : first ? `${number}... ` : '';
}

/** `last` keeps only the final moves. */
export function lineText(
  start: PositionKey,
  line: readonly PlayedMove[],
  last = Infinity
): string {
  const skip = Math.max(0, line.length - last);
  const text = line
    .slice(skip)
    .map((m, i) => moveNumber(start, skip + i, i === 0) + m.san)
    .join(' ');
  return skip ? `… ${text}` : text || 'Starting position';
}

const known = (value?: string) =>
  value && !/^\?/.test(value) ? value : undefined;

export function gameTitle({headers, game}: ExampleGame): string {
  const [white, black] = [known(headers.White), known(headers.Black)];
  return white || black
    ? `${white ?? '?'} – ${black ?? '?'}`
    : (known(headers.Event) ?? `Game ${game}`);
}

export function gameDetails({headers}: ExampleGame): string {
  return [
    known(headers.Date)?.slice(0, 4),
    known(headers.Result)?.replace('1/2-1/2', '½–½'),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Older PGN files are often Windows-1252. */
export function decodePgn(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** From and to. */
export const moveSquares = (uci: string) =>
  [uci.slice(0, 2), uci.slice(2, 4)] as [Square, Square];
