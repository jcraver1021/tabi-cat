import {expect, it} from 'vitest';
import {
  backEdges,
  coverage,
  INITIAL_KEY,
  leadIn,
  leaves,
  lineTo,
  movesFrom,
  movesInto,
  opponentResponses,
  reachableFrom,
  shortestLines,
  transpositions,
} from '../index.ts';
import {after, BLACK, load, sans, WHITE} from '../testHelpers.ts';

it('lists the opponent responses only when the opponent is to move', () => {
  const {graph} = load(
    ['a', '1. e4 e5 (1... c5) (1... e6)'],
    ['b', '1. e4 d5', BLACK]
  );
  expect(sans(opponentResponses(graph, after('1. e4'), WHITE))).toEqual([
    'e5',
    'c5',
    'e6',
  ]);
  expect(opponentResponses(graph, INITIAL_KEY, WHITE)).toEqual([]);
  expect(sans(opponentResponses(graph, INITIAL_KEY, BLACK))).toEqual(['e4']);
});

it('splits leaves by who moved last', () => {
  const {graph} = load(['a', '1. e4 e5 (1... c5) 2. Nf3']);
  expect(leaves(graph, WHITE)).toEqual({
    afterMyMove: [after('1. e4 e5 2. Nf3')],
    afterOpponentMove: [after('1. e4 c5')],
  });
});

it('does not count a line that another file continues as a leaf', () => {
  const {graph} = load(['a', '1. e4 e5'], ['b', '1. e4 e5 2. Nf3']);
  expect(leaves(graph, WHITE)).toEqual({
    afterMyMove: [after('1. e4 e5 2. Nf3')],
    afterOpponentMove: [],
  });
});

it('computes leaves separately for each repertoire', () => {
  const {graph} = load(['a', '1. e4 e5'], ['b', '1. e4 e5 2. Nf3 Nc6', BLACK]);
  expect(leaves(graph, WHITE)).toEqual({
    afterMyMove: [],
    afterOpponentMove: [after('1. e4 e5')],
  });
  expect(leaves(graph, BLACK)).toEqual({
    afterMyMove: [after('1. e4 e5 2. Nf3 Nc6')],
    afterOpponentMove: [],
  });
});

it('terminates on a repetition and marks the move that closes the cycle', () => {
  const {graph} = load(['a', '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. e3']);
  expect(graph.positions.size).toBe(5);
  expect(sans(backEdges(graph))).toEqual(['Ng8']);
  expect(sans(backEdges(graph, WHITE))).toEqual(['Ng8']);
  expect(backEdges(graph, BLACK).size).toBe(0);
  expect(reachableFrom(graph, INITIAL_KEY).size).toBe(5);
  expect(reachableFrom(graph, after('1. Nf3')).size).toBe(5);
  expect(leaves(graph, WHITE).afterMyMove).toEqual([after('1. Nf3 Nf6 2. e3')]);
  expect(transpositions(graph)).toEqual([]);
});

it('does not mark ordinary transpositions as back-edges', () => {
  const {graph} = load(
    ['a', '1. d4 Nf6 2. c4 e6 (2... c5)'],
    ['b', '1. c4 e6 2. d4 Nf6']
  );
  expect(backEdges(graph).size).toBe(0);
});

it.each([
  ['checkmate by the opponent', '1. f3 e5 2. g4 Qh4#', WHITE],
  ['my checkmate', '1. f3 e5 2. g4 Qh4#', BLACK],
  ['stalemate', '[FEN "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1"]\n\n1. Qf7 *', WHITE],
])('does not count %s as a leaf', (_case, pgn, repertoire) => {
  expect(leaves(load(['a', pgn, repertoire]).graph, repertoire)).toEqual({
    afterMyMove: [],
    afterOpponentMove: [],
  });
});

it('limits every query to one repertoire when asked', () => {
  const {graph} = load(
    ['a', '1. d4 Nf6 2. c4'],
    ['b', '1. c4 Nf6 2. d4', BLACK]
  );
  const shared = after('1. d4 Nf6 2. c4');
  expect(sans(movesFrom(graph, INITIAL_KEY, WHITE))).toEqual(['d4']);
  expect(sans(movesInto(graph, shared, BLACK))).toEqual(['d4']);
  expect(transpositions(graph)).toHaveLength(1);
  expect(transpositions(graph, WHITE)).toEqual([]);
  expect(reachableFrom(graph, INITIAL_KEY).size).toBe(6);
  expect(reachableFrom(graph, INITIAL_KEY, WHITE).size).toBe(4);
});

it('describes the coverage of a position', () => {
  const {graph} = load(
    ['a', '1. e4 e5 (1... c5) 2. Nf3'],
    ['b', '1. f3 e5 2. g4 Qh4#']
  );
  const at = (line: string) => coverage(graph, after(line), WHITE);
  expect(at('1. e4')).toBe('prepared');
  expect(at('1. e4 c5')).toBe('hole');
  expect(at('1. e4 e5 2. Nf3')).toBe('end');
  expect(at('1. f3 e5 2. g4 Qh4#')).toBe('over');
  expect(at('1. d4')).toBe('outside');
  expect(coverage(graph, INITIAL_KEY, BLACK)).toBe('outside');
});

it('finds the shortest line to a position', () => {
  const {graph} = load(
    [
      'a',
      '[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]\n\n1... e5 2. Nf3 *',
    ],
    ['b', '1. Nf3 Nf6 2. Ng1 Ng8 3. e4 e5']
  );
  const lines = shortestLines(graph, WHITE);
  expect(sans(lineTo(lines, after('1. e4 e5 2. Nf3')))).toEqual([
    'e4',
    'e5',
    'Nf3',
  ]);
  expect(lineTo(lines, INITIAL_KEY)).toEqual([]);
  expect(shortestLines(graph, BLACK).size).toBe(0);
});

it('finds the lead-in to the first choice', () => {
  const {graph} = load(
    ['a', '1. e4 c5 2. Nf3 (2. c3)'],
    ['b', '1. Nf3 Nf6 2. Ng1 Ng8', BLACK]
  );
  expect([...leadIn(graph, WHITE)]).toEqual([INITIAL_KEY, after('1. e4')]);
  // A loop never offers a choice.
  expect(leadIn(graph, BLACK).size).toBe(0);
});
