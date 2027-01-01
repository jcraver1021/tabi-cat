import {expect, it} from 'vitest';
import {parsePgn} from '../pgn/index.ts';
import {positionFromFen, positionKey, validateFen} from '../position.ts';
import {moveAttempt, openGames, play} from './replay.ts';

function attempt(fenText: string, san: string) {
  const fen = validateFen(fenText);
  if (!fen.ok) throw new Error(fen.error);
  const pos = positionFromFen(fen.value);
  const [game] = parsePgn(san);
  return moveAttempt({
    pos,
    from: positionKey(pos),
    move: game.moves[0],
    game,
    fileId: 'f',
  });
}

// Three knights reach d2. The bishop is pinned.
const KNIGHTS = '4r1k1/8/8/8/8/1N3N2/4B3/1N2K3 w - - 0 1';

it.each([
  ['Nbd2', 'ambiguous-move'],
  ['N3d2', 'ambiguous-move'],
  ['Nd2', 'ambiguous-move'],
  ['Bd3', 'illegal-move'],
  ['Nh8', 'illegal-move'],
  ['--', 'null-move'],
  ['Nd9', 'unreadable-move'],
])('validate says why %s cannot be played', (san, kind) => {
  expect(attempt(KNIGHTS, san).validate()).toMatchObject({
    ok: false,
    error: {kind},
  });
});

it('calls a move illegal, not ambiguous, when the hint would send it to another square', () => {
  // "Rda1" is legal, but a different move.
  const rook = '4k3/8/8/8/8/8/4K3/3R4 w - - 0 1';
  expect(attempt(rook, 'Rd1').validate()).toMatchObject({
    ok: false,
    error: {kind: 'illegal-move'},
  });
});

it('plays on a copy, so the board can be reused for variations', () => {
  const good = attempt(KNIGHTS, 'Nfd2');
  const result = play(good);
  if (!result.ok) throw new Error(result.error.message);
  expect(result.value.played).toMatchObject({
    from: good.from,
    uci: 'f3d2',
    san: 'Nfd2',
  });
  expect(positionKey(result.value.pos)).toBe(result.value.played.to);
  expect(positionKey(good.pos)).toBe(good.from);
});

it('returns the issue from validate when the move cannot be played', () => {
  const bad = attempt(KNIGHTS, 'Bd3');
  expect(play(bad)).toEqual(bad.validate());
});

const open = (pgn: string) => {
  const {opened, issues} = openGames(pgn, 'f');
  return {start: opened[0]?.start, issues};
};
const CUSTOM = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 7';

it.each([
  [
    'no headers',
    '1. e4',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',
  ],
  ['a FEN', `[FEN "${CUSTOM}"]\n\n1. e4`, '4k3/8/8/8/8/8/4P3/4K3 b - -'],
  [
    'a FEN header in another case',
    `[Fen " ${CUSTOM} "]\n\n1. e4`,
    '4k3/8/8/8/8/8/4P3/4K3 b - -',
  ],
  [
    'Chess960 with a FEN',
    `[Variant "Chess960"]\n[FEN "${CUSTOM}"]\n\n1. e4`,
    '4k3/8/8/8/8/8/4P3/4K3 b - -',
  ],
])('finds the start with %s', (_case, pgn, key) => {
  const {start, issues} = open(pgn);
  expect(issues).toEqual([]);
  expect(start && positionKey(start)).toBe(key);
});

it.each([
  ['[FEN "x]', 'its starting position header is unreadable'],
  ['[FEN ""]', 'its FEN header is missing or empty'],
  ['[SetUp "1"]', 'its FEN header is missing or empty'],
  [
    '[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]',
    'invalid FEN "8/8/8/8/8/8/8/8 w - - 0 1": the board is empty',
  ],
  ['[Variant "Atomic"]', 'unsupported variant "Atomic"'],
  ['[Variant "Chess960"]', '"Chess960" games need a FEN header'],
  ['[Variant "Fischerandom"]', '"Fischerandom" games need a FEN header'],
])('skips a game with %s', (headers, reason) => {
  const {start, issues} = open(`${headers}\n\n1. e4`);
  expect(start).toBeUndefined();
  expect(issues.at(-1)).toMatchObject({
    severity: 'error',
    kind: 'invalid-start',
    game: 1,
    message: `Game skipped: ${reason}`,
  });
});

it.each<[string, string, string[]]>([
  [
    'a jump',
    '1. e4 e5 3. Nf3',
    ['Move number 3 should be 2; moves may be missing'],
  ],
  [
    'a missing reply',
    '1. e4 2. Nf3',
    ['Move number 2 should be 1; moves may be missing'],
  ],
  [
    'only the first of several',
    '1. e4 e5 3. Nf3 Nc6 4. Bb5',
    ['Move number 3 should be 2; moves may be missing'],
  ],
  [
    'a start that is not move 1',
    '5. e4',
    ['Move number 5 should be 1; moves may be missing'],
  ],
  ['nothing in variations', '1. e4 e5 (1... c5 2. Nf3) 2. Nf3', []],
  [
    'nothing when a FEN game counts from 1',
    `[FEN "${CUSTOM}"]\n\n1... Kd7 2. e4`,
    [],
  ],
  [
    'a jump in a FEN game',
    `[FEN "${CUSTOM}"]\n\n1... Kd7 3. e4`,
    ['Move number 3 should be 2; moves may be missing'],
  ],
])('checks move numbers: %s', (_case, pgn, expected) => {
  const {issues} = open(pgn);
  expect(issues.map(i => i.message)).toEqual(expected);
  expect(
    issues.every(i => i.kind === 'move-number' && i.severity === 'warning')
  ).toBe(true);
});

it.each([
  ['4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1', true],
  ['4k3/8/8/8/8/8/8/4K2R w KQ - 0 1', true],
  ['4k3/8/8/8/8/8/8/4K2R w K - 0 1', false],
  ['4k3/8/8/8/8/8/8/4K2R w - - 0 1', false],
])('warns about impossible castling rights in %s', (fen, warns) => {
  expect(open(`[FEN "${fen}"]\n\n1. Kd2`).issues.map(i => i.kind)).toEqual(
    warns ? ['castling-rights'] : []
  );
});

it('says where a move could not be played', () => {
  const bad = attempt(KNIGHTS, 'Bd3');
  expect(bad.validate()).toMatchObject({error: {position: bad.from}});
});
