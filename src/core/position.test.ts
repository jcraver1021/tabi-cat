import {expect, it} from 'vitest';
import {INITIAL_KEY, isCheck, legalMoves, playUci} from './index.ts';
import {after, keyOf, sans} from './testHelpers.ts';

it('lists legal moves', () => {
  expect(legalMoves(INITIAL_KEY)).toHaveLength(20);
  expect(legalMoves(INITIAL_KEY).find(m => m.san === 'e4')).toEqual({
    from: INITIAL_KEY,
    to: after('1. e4'),
    uci: 'e2e4',
    san: 'e4',
  });
  expect(legalMoves(after('1. f3 e5 2. g4 Qh4#'))).toEqual([]);
});

it('lists each promotion', () => {
  const key = keyOf('8/P6k/8/8/8/8/8/K7 w - -');
  expect(sans(legalMoves(key).filter(m => m.uci.startsWith('a7')))).toEqual([
    'a8=Q',
    'a8=R',
    'a8=B',
    'a8=N',
  ]);
});

it('lists castling once, as the king move', () => {
  const key = after('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5');
  expect(legalMoves(key).filter(m => m.san === 'O-O')).toMatchObject([
    {uci: 'e1g1'},
  ]);
});

it('plays UCI moves', () => {
  const key = after('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5');
  expect(playUci(key, 'e1g1')).toMatchObject({
    san: 'O-O',
    to: after('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O'),
  });
  expect(playUci(key, 'e1e3')).toBeUndefined();
  expect(playUci(key, 'nonsense')).toBeUndefined();
});

it('detects check', () => {
  expect(isCheck(after('1. e4 e5 2. Qh5 Nc6 3. Qxf7+'))).toBe(true);
  expect(isCheck(INITIAL_KEY)).toBe(false);
});
