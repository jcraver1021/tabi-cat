import {expect, it} from 'vitest';
import {splitGames} from './splitGames.ts';
import {tokenize} from './tokenize.ts';

const games = (text: string) =>
  [...splitGames(tokenize(text))].map(tokens =>
    tokens
      .flatMap(t =>
        t.type === 'header' ? [`[${t.name}]`] : t.type === 'move' ? [t.san] : []
      )
      .join(' ')
  );

it.each<[string, string, string[]]>([
  ['nothing in blank text', ' \n', []],
  [
    'headers after moves',
    '[A "1"]\n1. e4\n[A "2"]\n1. d4',
    ['[A] e4', '[A] d4'],
  ],
  ['a result, even with no blank line', '1. e4 * 1. d4 *', ['e4', 'd4']],
  ['a blank line then "1."', '1. e4 e5\n\n1. d4', ['e4 e5', 'd4']],
  [
    'a repeated header after a blank line',
    '[A "1"]\n[B "1"]\n\n[A "2"]',
    ['[A] [B]', '[A]'],
  ],
  [
    'no split at a repeated header with no blank line',
    '[A "1"]\n[A "2"]\n1. e4',
    ['[A] [A] e4'],
  ],
  [
    'no split at blank lines between headers and moves',
    '[A "1"]\n\n[B "1"]\n\n{x}\n\n1. e4',
    ['[A] [B] e4'],
  ],
  [
    'no split at a blank line then "1..."',
    '1. e4\n\n1... e5\n\n2. d4',
    ['e4 e5 d4'],
  ],
  ['no split at "1." without a blank line', '1. e4\n1. d4', ['e4 d4']],
  ['no split at "1." inside a variation', '1. e4 (\n\n1. d4)', ['e4 d4']],
  [
    'no split at a result inside a variation',
    '1. e4 (1. d4 1-0) 1... e5',
    ['e4 d4 e5'],
  ],
])('splits: %s', (_rule, text, expected) => {
  expect(games(text)).toEqual(expected);
});

it('keeps comments after the result with their game', () => {
  const [first, second] = [
    ...splitGames(tokenize('1. e4 1-0 {after}\n\n1. d4')),
  ];
  expect(first.at(-1)).toMatchObject({type: 'comment', text: 'after'});
  expect(second[0].type).toBe('number');
});

it('hands over a game before reading the next one', () => {
  let read = 0;
  function* counted() {
    for (const token of tokenize('1. e4 *\n\n1. d4 *\n\n1. c4 *')) {
      read++;
      yield token;
    }
  }
  splitGames(counted()).next();
  // The first game's three tokens, plus the next one.
  expect(read).toBe(4);
});
