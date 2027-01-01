import {expect, it} from 'vitest';
import {buildGame} from './buildGame.ts';
import {tokenize} from './tokenize.ts';
import type {PgnMove} from './types.ts';

const build = (text: string) => buildGame([...tokenize(text)], 1);

/** Variations in brackets. */
const show = ([main, ...variations]: PgnMove[]): string => {
  if (!main) return '';
  const one = (m: PgnMove) =>
    [m.san, ...m.nags.map(n => `$${n}`), ...m.comments.map(c => `{${c}}`)].join(
      ' '
    );
  const alternatives = variations
    .map(v => ` (${one(v)}${show(v.children)})`)
    .join('');
  return ` ${one(main)}${alternatives}${show(main.children)}`;
};

it.each([
  ['e4 (d4 d5 (Nf6 c4)) (c4) e5'],
  ['e4 $1 {a} {b} (d4 {c}) e5 {d}'],
  ['e4 e5 (c5 Nf3 (c3) d6) Nf3 Nc6'],
])('keeps the structure of %s', text => {
  expect(show(build(text).moves).trim()).toBe(text);
});

it('puts comments that come before a move in the right place', () => {
  const game = build('{intro} e4 ({before} d4) ({alone}) e5');
  expect(game.comments).toEqual(['intro']);
  expect(show(game.moves).trim()).toBe('e4 {alone} (d4 {before}) e5');
});

it('uses the result as a header unless there is one', () => {
  expect(build('e4 1-0').headers).toEqual({Result: '1-0'});
  expect(build('[Result "*"]\ne4 1-0').headers).toEqual({Result: '*'});
});

it('warns when the result differs from the header', () => {
  const warning = 'Result "1-0" differs from the header, "0-1", which is used';
  expect(build('[Result "0-1"]\ne4 1-0').issues.map(i => i.message)).toEqual([
    warning,
  ]);
  expect(build('[Result "1-0"]\ne4 1–0').issues).toEqual([]);
});

it('keeps a repeated symbol once', () => {
  expect(build('e4! $1 $14').moves[0].nags).toEqual([1, 14]);
});

it('distrusts the start only when a header that sets it is unreadable', () => {
  expect(build('[FEN "x]\ne4').badStart).toBe(true);
  expect(build('[Event "x]\ne4').badStart).toBe(false);
});

it('reports an unclosed variation where it opens, and keeps its moves', () => {
  const game = build('e4\n(d4\nd5 (Nf6');
  expect(game.issues).toEqual([
    {
      severity: 'error',
      line: 2,
      message: '2 variation(s) not closed with ")" before the game ended',
    },
  ]);
  expect(show(game.moves).trim()).toBe('e4 (d4 d5 (Nf6))');
});
