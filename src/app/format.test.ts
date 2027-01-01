import {expect, it} from 'vitest';
import {
  INITIAL_KEY,
  playUci,
  type PlayedMove,
  type PositionKey,
} from '../core/index.ts';
import {commentTexts, decodePgn, lineText, nagText} from './format.ts';

function line(start: PositionKey, ...ucis: string[]): PlayedMove[] {
  let key = start;
  return ucis.map(uci => {
    const move = playUci(key, uci)!;
    key = move.to;
    return move;
  });
}

it('numbers moves', () => {
  const moves = line(INITIAL_KEY, 'e2e4', 'e7e5', 'g1f3');
  expect(lineText(INITIAL_KEY, moves)).toBe('1. e4 e5 2. Nf3');
  expect(lineText(INITIAL_KEY, moves, 2)).toBe('… 1... e5 2. Nf3');
  expect(lineText(moves[0].to, moves.slice(1))).toBe('1... e5 2. Nf3');
  expect(lineText(INITIAL_KEY, [])).toBe('Starting position');
});

it('shows symbols and hides commands in comments', () => {
  expect(nagText([1, 14, 99])).toBe('!⩲ $99');
  expect(
    commentTexts(['good [%clk 0:01:00] move', '[%cal Ge2e4]', 'good move'])
  ).toEqual(['good move']);
});

it('reads UTF-8 and Windows-1252', () => {
  expect(decodePgn(new TextEncoder().encode('Grünfeld').buffer)).toBe(
    'Grünfeld'
  );
  expect(decodePgn(new Uint8Array([0x47, 0x72, 0xfc]).buffer)).toBe('Grü');
});
