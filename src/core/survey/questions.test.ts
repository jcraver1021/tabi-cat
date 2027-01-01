import {expect, it} from 'vitest';
import {
  activePieces,
  INITIAL_KEY,
  questionsFor,
  type PositionKey,
} from '../index.ts';
import {after, keyOf} from '../testHelpers.ts';

/** Sorted answer to the question whose text contains `text`; undefined if it is not asked. */
function answer(key: PositionKey, text: string) {
  const found = questionsFor(key, 'hidden').filter(q => q.text.includes(text));
  expect(found.length).toBeLessThan(2);
  return found[0] && [...found[0].answer].sort();
}

it('finds the squares a piece sees, including its own first blocker', () => {
  const key = after('1. e4 e5 2. Nf3 Nc6 3. Bc4');
  expect(answer(key, 'bishop on c4')).toEqual([
    'a2',
    'a6',
    'b3',
    'b5',
    'd3',
    'd5',
    'e2',
    'e6',
    'f1',
    'f7',
  ]);
  expect(answer(INITIAL_KEY, 'White’s knight on b1')).toEqual([
    'a3',
    'c3',
    'd2',
  ]);
});

it('asks about square colors only when the board does not show them', () => {
  expect(answer(INITIAL_KEY, 'White’s queen is on')).toEqual(['Light']);
  expect(answer(INITIAL_KEY, 'Black’s queen is on')).toEqual(['Dark']);
  const kinds = questionsFor(INITIAL_KEY, 'visible').map(q => q.kind);
  expect(kinds).not.toContain('square-color');
});

it('finds undefended pieces, counting pinned defenders', () => {
  expect(answer(INITIAL_KEY, 'White’s pieces and pawns')).toEqual(['a1', 'h1']);
  // The knight on e2 is pinned but still guards d4.
  const pinned = keyOf('4r2k/8/8/8/3P4/8/4N3/4K3 w - -');
  expect(answer(pinned, 'White’s pieces and pawns')).toBeUndefined();
  expect(answer(pinned, 'Black’s pieces and pawns')).toEqual(['e8']);
});

it('finds isolated pawns, including doubled ones', () => {
  const key = keyOf('4k3/pp6/8/8/3P4/3P4/6PP/4K3 w - -');
  expect(answer(key, 'White’s pawns are isolated')).toEqual(['d3', 'd4']);
  expect(answer(key, 'Black’s pawns are isolated')).toBeUndefined();
});

it('finds passed pawns', () => {
  // e5 is stopped by d6; the a-pawns have passed each other.
  const key = keyOf('4k3/8/P2p4/4P3/8/p7/7P/4K3 w - -');
  expect(answer(key, 'White’s pawns are passed')).toEqual(['a6', 'h2']);
  expect(answer(key, 'Black’s pawns are passed')).toEqual(['a3']);
  // Level with an enemy pawn is already past it.
  const level = keyOf('4k3/8/8/3pP3/8/8/8/4K3 w - -');
  expect(answer(level, 'White’s pawns are passed')).toEqual(['e5']);
  expect(answer(level, 'Black’s pawns are passed')).toEqual(['d5']);
});

it('finds open and half-open files', () => {
  const key = after('1. e4 d5 2. exd5 Qxd5');
  expect(answer(key, 'files are open')).toBeUndefined();
  expect(answer(key, 'half-open for White')).toEqual(['e']);
  expect(answer(key, 'half-open for Black')).toEqual(['d']);
  const traded = after('1. e4 e5 2. d4 exd4 3. Qxd4 d5 4. exd5 Qxd5');
  expect(answer(traded, 'files are open')).toEqual(['d', 'e']);
});

it('finds pawn majorities', () => {
  const key = after('1. e4 d5 2. exd5 Qxd5');
  expect(answer(key, 'White have a pawn majority')).toEqual(['Queenside']);
  expect(answer(key, 'Black have a pawn majority')).toEqual(['Kingside']);
  expect(answer(INITIAL_KEY, 'pawn majority')).toBeUndefined();
});

it('never asks a question with nothing to find', () => {
  const bare = keyOf('4k3/8/8/8/8/8/8/4K3 w - -');
  expect(questionsFor(bare, 'visible').map(q => q.kind)).toEqual([
    'open-files',
  ]);
});

const evidence = (key: PositionKey) => {
  const question = activePieces(key);
  return question.input === 'self' ? question.evidence : [];
};

it('ranks pieces by their share of usable squares', () => {
  // a6 is guarded by the b7 pawn, so the bishop on f1 has four.
  expect(evidence(after('1. e4 e5'))[0]).toBe(
    'White: knight g1 (3 of 8), bishop f1 (4 of 13), knight b1 (2 of 8), ' +
      'queen d1 (4 of 27), rook a1 (0 of 14), rook h1 (0 of 14), bishop c1 (0 of 13)'
  );
});

it('marks pieces pinned to their king', () => {
  const pinned = evidence(after('1. e4 e5 2. Nf3 d6 3. d4 Nc6 4. Bb5'))[1];
  expect(pinned).toMatch(/knight c6 \(\d of 8, pinned\)/);
  expect(pinned.match(/pinned/g)).toHaveLength(1);
  // Two pieces in the way: neither is pinned.
  const shielded = evidence(after('1. e4 e5 2. Nf3 Nc6 3. Bb5'))[1];
  expect(shielded).not.toContain('pinned');
});

it('handles a side with no pieces', () => {
  expect(evidence(keyOf('4k3/8/8/8/8/8/4P3/4K3 w - -'))).toEqual([
    'White: no pieces',
    'Black: no pieces',
  ]);
});
