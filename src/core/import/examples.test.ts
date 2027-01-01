import {expect, it} from 'vitest';
import {after} from '../testHelpers.ts';
import type {ExampleMove} from '../types.ts';
import {parseExampleFile} from './examples.ts';

const read = (pgn: string) => {
  const {games, issues} = parseExampleFile({pgn, fileId: 'g'});
  return {game: games[0], issues};
};

/** Variations in brackets after the move they replace. */
const show = (line: ExampleMove[]): string => line.map(showMove).join(' ');

function showMove({uci, nags, comments, variations}: ExampleMove): string {
  const notes = [...nags.map(n => `$${n}`), ...comments.map(c => `{${c}}`)];
  return [uci, ...notes, ...variations.map(v => `(${show(v)})`)].join(' ');
}

it('keeps comments and symbols', () => {
  const {game, issues} = read('{intro} 1. e4 $1 {best} {by test} e5 *');
  expect(issues).toEqual([]);
  expect(game.comments).toEqual(['intro']);
  expect(show(game.moves)).toBe('e2e4 $1 {best} {by test} e7e5');
});

it('keeps nested variations on the move they replace', () => {
  const {game, issues} = read(
    '1. e4 e5 (1... c5 {sharp} 2. Nf3 (2. c3 $5 d5) d6) (1... e6) 2. Nf3 *'
  );
  expect(issues).toEqual([]);
  expect(show(game.moves)).toBe(
    'e2e4 e7e5 (c7c5 {sharp} g1f3 (c2c3 $5 d7d5) d7d6) (e7e6) g1f3'
  );
});

it('lists only main line positions', () => {
  const {game} = read('1. e4 e5 (1... c5 2. Nf3) 2. Nf3 *');
  expect(game.positions.slice(1)).toEqual([
    after('1. e4'),
    after('1. e4 e5'),
    after('1. e4 e5 2. Nf3'),
  ]);
});

it('ends only the variation that has a bad move', () => {
  const {game, issues} = read(
    '1. e4 e5\n(1... c5 2. Ke3 d6)\n(1... Ke5) (1... e6) 2. Nf3 *'
  );
  expect(show(game.moves)).toBe('e2e4 e7e5 (c7c5) (e7e6) g1f3');
  expect(issues.map(i => i.move)).toEqual(['2.Ke3', '1...Ke5']);
});

it('reports variations skipped because the move they replace is bad', () => {
  const {game, issues} = read('1. e4 Ke5 (1... c5 {sharp} 2. Nf3) 2. d4 *');
  expect(show(game.moves)).toBe('e2e4');
  expect(issues).toMatchObject([
    {kind: 'illegal-move', move: '1...Ke5'},
    {
      severity: 'error',
      kind: 'skipped-variations',
      move: '1...Ke5',
      message:
        'Skipped the variations on 1...Ke5: 2 move(s), with 1 comment(s) or symbol(s)',
    },
  ]);
});
