import {expect, it} from 'vitest';
import {INITIAL_KEY, movesFrom, movesInto, transpositions} from '../index.ts';
import {after, BLACK, keyOf, load, sans, WHITE} from '../testHelpers.ts';

it('stores a shared move once and keeps every source', () => {
  const {graph} = load(
    ['a', '1. e4 {from a} {more} e5 *\n\n1. e4 {again} c5 *'],
    ['b', '1. e4 $1'],
    ['c', '1. e4 c5', BLACK]
  );
  expect(movesFrom(graph, INITIAL_KEY)).toHaveLength(1);
  expect(movesFrom(graph, INITIAL_KEY)[0].sources).toEqual([
    {
      repertoireId: 'w',
      fileId: 'a',
      game: 1,
      comments: ['from a', 'more'],
      nags: [],
    },
    {repertoireId: 'w', fileId: 'a', game: 2, comments: ['again'], nags: []},
    {repertoireId: 'w', fileId: 'b', game: 1, comments: [], nags: [1]},
    {repertoireId: 'b', fileId: 'c', game: 1, comments: [], nags: []},
  ]);
});

it('merges two move orders into one node', () => {
  const {graph} = load(
    ['a', '1. d4 Nf6 2. c4 e6'],
    ['b', '1. c4 e6 2. d4 Nf6']
  );
  const key = after('1. d4 Nf6 2. c4 e6');
  expect(after('1. c4 e6 2. d4 Nf6')).toBe(key);
  expect(graph.positions.size).toBe(8);
  expect(sans(movesInto(graph, key))).toEqual(['e6', 'Nf6']);
  expect(transpositions(graph).map(t => t.key)).toEqual([key]);
});

it('lists the initial position first among roots, with the repertoires starting there', () => {
  const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
  const {graph} = load(
    ['a', `[FEN "${fen}"]\n\n1. e4 *\n\n1. e4 *`],
    ['b', '1. d4', BLACK]
  );
  expect([...graph.roots]).toEqual([
    [INITIAL_KEY, new Set([WHITE.id, BLACK.id])],
    [keyOf(fen), new Set([WHITE.id])],
  ]);
});

it('indexes every edge in both directions', () => {
  const {graph} = load(['a', '1. Nf3 Nf6 2. Ng1 Ng8 3. e4 (3. d4) *']);
  expect(new Set([...graph.outgoing.values()].flat())).toEqual(
    new Set(graph.edges)
  );
  expect(new Set([...graph.incoming.values()].flat())).toEqual(
    new Set(graph.edges)
  );
});
