import {expect, it} from 'vitest';
import {
  cutShort,
  importExampleFile,
  importRepertoireFile,
  INITIAL_KEY,
  missingMoves,
  unaccountedInGames,
  type Workspace,
} from './index.ts';
import {after, BLACK, load, sans, WHITE} from './testHelpers.ts';

const withGames = (workspace: Workspace, pgn: string) =>
  importExampleFile(workspace, {pgn, fileId: 'g'}).workspace;

it('ranks unaccounted moves by example games', () => {
  const workspace = withGames(
    load(['a', '1. e4 e5 2. Nf3']),
    '1. e4 d5 *\n\n1. e4 c5 *\n\n1. e4 c5 2. Nf3 *'
  );
  const {unaccounted, transposing} = missingMoves(
    workspace,
    after('1. e4'),
    WHITE
  );
  expect(unaccounted).toHaveLength(19);
  expect(unaccounted.slice(0, 3)).toMatchObject([
    {san: 'c5', games: 2},
    {san: 'd5', games: 1},
    {games: 0},
  ]);
  expect(transposing).toEqual([]);
});

it('separates moves that transpose into the repertoire', () => {
  const workspace = load(
    ['a', '1. d4 Nf6 2. c4 e6 3. Nc3'],
    ['b', '1. d4 e6 2. c4 c5']
  );
  const {unaccounted, transposing} = missingMoves(
    workspace,
    after('1. d4 e6 2. c4'),
    WHITE
  );
  expect(sans(transposing)).toEqual(['Nf6']);
  expect(sans(unaccounted)).not.toContain('Nf6');
  expect(missingMoves(workspace, INITIAL_KEY, WHITE)).toMatchObject({
    unaccounted: [],
    transposing: [],
  });
  expect(missingMoves(workspace, after('1. e4'), WHITE)).toMatchObject({
    unaccounted: [],
    transposing: [],
  });
});

it('finds unaccounted moves across the example games', () => {
  const workspace = withGames(
    load(['a', '1. e4 e5 2. Nf3'], ['b', '1. d4 d5', BLACK]),
    '1. e4 c5 2. Nf3 d6 *\n\n1. e4 c5 *\n\n1. e4 d5 *\n\n1. e4 e5 2. Nf3 Nc6 *\n\n1. c4 e5 *'
  );
  // 2...Nc6 is left out: preparation ends at 2. Nf3.
  expect(unaccountedInGames(workspace, WHITE)).toMatchObject([
    {san: 'c5', games: 2},
    {san: 'd5', games: 1},
  ]);
  expect(unaccountedInGames(workspace, BLACK)).toMatchObject([
    {san: 'e4', games: 4},
    {san: 'c4', games: 1},
  ]);
});

it('marks where import errors cut a line short', () => {
  const {workspace} = importRepertoireFile(load(['a', '1. d4 d5']), {
    pgn: '1. e4 e5 2. Ke3 *',
    fileId: 'b',
    repertoireId: WHITE.id,
  });
  expect([...cutShort(workspace, WHITE)]).toMatchObject([
    [after('1. e4 e5'), [{move: '2.Ke3'}]],
  ]);
  expect(cutShort(workspace, BLACK).size).toBe(0);
});

it('does not count moves before the repertoire’s subject as gaps', () => {
  const workspace = withGames(
    load(['a', '1. e4 c5 2. Nf3 (2. c3 d5) 2... Nc6', BLACK]),
    '1. d4 d5 *\n\n1. e4 c5 2. Nc3 *'
  );
  const start = missingMoves(workspace, INITIAL_KEY, BLACK);
  expect(start).toEqual({unaccounted: [], transposing: [], leadIn: true});
  const sicilian = missingMoves(workspace, after('1. e4 c5'), BLACK);
  expect(sicilian.leadIn).toBe(false);
  expect(sicilian.unaccounted[0]).toMatchObject({san: 'Nc3', games: 1});
  expect(sans(unaccountedInGames(workspace, BLACK))).toEqual(['Nc3']);
});

it('counts first moves as gaps once the repertoire answers more than one', () => {
  const black = load(['a', '1. e4 c5', BLACK], ['b', '1. d4 d5', BLACK]);
  expect(missingMoves(black, INITIAL_KEY, BLACK).unaccounted).toHaveLength(18);
});
