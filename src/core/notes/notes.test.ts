import {expect, it} from 'vitest';
import {
  INITIAL_KEY,
  makeNotebook,
  matchesPattern,
  notesAt,
  patternsAt,
  pawnsAt,
  removePattern,
  type Note,
  type StructurePattern,
} from '../index.ts';
import {after} from '../testHelpers.ts';

/** White has an isolated pawn on d4. */
const IQP: StructurePattern = {
  id: 'iqp',
  name: 'Isolated queen pawn',
  whitePawns: ['d4'],
  blackPawns: ['e6'],
  absentPawns: (['c2', 'c3', 'c4', 'c5', 'e2', 'e3', 'e4', 'e5'] as const).map(
    square => ({color: 'white', square})
  ),
};
const plan: Note = {
  id: '1',
  target: {type: 'structure', patternId: 'iqp'},
  kind: 'plan',
  text: 'Push d5 or attack the king.',
};

const QGA = after(
  '1. d4 d5 2. c4 dxc4 3. Nf3 Nf6 4. e3 e6 5. Bxc4 c5 6. O-O cxd4 7. exd4'
);
const PANOV = after(
  '1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c4 Nf6 5. Nc3 e6 6. cxd5 Nxd5'
);

it('shows one structure note in positions from two openings', () => {
  const notebook = makeNotebook([IQP], [plan]);
  expect(notesAt(notebook, QGA)).toEqual([plan]);
  expect(notesAt(notebook, PANOV)).toEqual([plan]);
  expect(notesAt(notebook, after('1. d4 e6'))).toEqual([]);
});

it('ignores pawns the pattern does not list', () => {
  const withH6 = after(
    '1. d4 d5 2. c4 dxc4 3. Nf3 Nf6 4. e3 e6 5. Bxc4 c5 6. O-O cxd4 7. exd4 h6'
  );
  expect(matchesPattern(withH6, IQP)).toBe(true);
});

it('checks the color of pawns', () => {
  const pattern = {...IQP, whitePawns: [], absentPawns: []};
  expect(matchesPattern(after('1. d4 e6'), pattern)).toBe(true);
  expect(
    matchesPattern(after('1. d4 e6'), {...pattern, blackPawns: ['d4']})
  ).toBe(false);
  const noBlack = [{color: 'black', square: 'd4'}] as const;
  expect(
    matchesPattern(after('1. d4 e6'), {...pattern, absentPawns: noBlack})
  ).toBe(true);
});

it('lists pawns', () => {
  const pawns = pawnsAt(after('1. e4 d5'));
  expect(pawns.size).toBe(16);
  expect(pawns.get('e4')).toBe('white');
  expect(pawns.get('d5')).toBe('black');
  expect(pawns.get('h2')).toBe('white');
  expect(pawns.has('e2')).toBe(false);
});

it('puts notes on the position before notes on its structures', () => {
  const own: Note = {
    id: '2',
    target: {type: 'position', key: QGA},
    kind: 'fact',
    text: 'Main line.',
  };
  const notebook = makeNotebook([IQP], [plan, own]);
  expect(notesAt(notebook, QGA)).toEqual([own, plan]);
  expect(notesAt(notebook, PANOV)).toEqual([plan]);
  expect(notesAt(notebook, INITIAL_KEY)).toEqual([]);
});

it('removes a structure with its notes', () => {
  const notebook = removePattern(makeNotebook([IQP], [plan]), 'iqp');
  expect(patternsAt(notebook, QGA)).toEqual([]);
  expect(notebook.notes.size).toBe(0);
});
