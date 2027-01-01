import {describe, expect, it} from 'vitest';
import {
  commentsAt,
  emptyWorkspace,
  examplesAt,
  importExampleFile,
  importRepertoireFile,
  INITIAL_KEY,
  leaves,
  looksBlack,
  movesFrom,
  positionKeyFromFen,
  removeExampleFile,
  removeRepertoire,
  removeRepertoireFile,
  restoreWorkspace,
  saveRepertoire,
  validateFen,
  type ImportIssue,
  type PositionKey,
  type Workspace,
} from './index.ts';
import {after, BLACK, keyOf, load, sans, WHITE} from './testHelpers.ts';

function importWithIssues(pgn: string): {
  workspace: Workspace;
  issues: ImportIssue[];
} {
  return importRepertoireFile(saveRepertoire(emptyWorkspace(), WHITE), {
    pgn,
    fileId: 'f',
    repertoireId: WHITE.id,
  });
}

/** Ignores order. */
const edgeSummary = ({graph}: Workspace) =>
  graph.edges
    .map(
      e =>
        `${e.from} ${e.uci} ${e.sources.map(s => `${s.repertoireId}/${s.fileId}`)}`
    )
    .sort();

describe('position keys', () => {
  it('drops move counters and keeps the other four fields', () => {
    expect(INITIAL_KEY).toBe(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
    );
    expect(keyOf('4k3/8/8/8/8/8/8/4K2R b K - 12 40')).toBe(
      '4k3/8/8/8/8/8/8/4K2R b K -'
    );
  });

  it('is a type of its own, so a plain string or FEN cannot be used as a key', () => {
    const {graph} = load(['a', '1. e4']);
    const fen = validateFen(`${INITIAL_KEY} 0 1`);
    if (!fen.ok) throw new Error(fen.error);
    // @ts-expect-error a plain string
    expect(movesFrom(graph, `${INITIAL_KEY} 0 1`)).toEqual([]);
    // @ts-expect-error a valid FEN, but not a key
    expect(movesFrom(graph, fen.value)).toEqual([]);
    // @ts-expect-error an unchecked string
    const key = positionKeyFromFen(`${INITIAL_KEY} 0 1`);
    expect(movesFrom(graph, key)).toHaveLength(1);
  });

  it.each([
    ['nonsense', 'the piece placement is malformed'],
    ['4k3/8/8/8/8/8/8/4K3', 'only the move counters may be left out'],
    ['4k3/8/8/8/8/8/8/4K3 w -', 'only the move counters may be left out'],
    ['4k3/8/8/8/8/8/8/4K3 x - - 0 1', 'the side to move must be "w" or "b"'],
    ['4k3/8/8/8/8/8/8/4K3 w Z - 0 1', 'the castling rights are malformed'],
    ['4k3/8/8/8/8/8/8/4K3 w - e9 0 1', 'the en passant square is malformed'],
    ['4k3/8/8/8/8/8/8/4K3 w - - x 1', 'the halfmove counter is malformed'],
    ['4k3/8/8/8/8/8/8/4K3 w - - 0 x', 'the move number is malformed'],
    ['8/8/8/8/8/8/8/8 w - - 0 1', 'the board is empty'],
    ['8/8/8/8/8/8/8/4K3 w - - 0 1', 'each side must have exactly one king'],
    ['4k3/8/8/8/8/8/8/4RK2 w - - 0 1', 'the side that just moved is in check'],
    [
      'P3k3/8/8/8/8/8/8/4K3 w - - 0 1',
      'there is a pawn on the first or last rank',
    ],
  ])('rejects the FEN %s', (fen, error) => {
    expect(validateFen(fen)).toEqual({ok: false, error});
  });

  it('accepts a key as a FEN and gives the same key back', () => {
    expect(keyOf(INITIAL_KEY)).toBe(INITIAL_KEY);
  });

  it('merges despite an en passant square when no pawn can capture', () => {
    // Different en passant squares: d3 and e3.
    expect(after('1. e4 e5 2. d4')).toBe(after('1. d4 e5 2. e4'));
  });

  // Black plays d7-d5 in one game, d6-d5 in the other.
  const twoWaysToD5 = (whiteKing: string) =>
    load([
      'ep',
      `[FEN "4r1k1/3p4/8/4P3/8/8/8/${whiteKing} b - - 0 1"]\n\n1... d5 *\n\n` +
        `[FEN "4r1k1/8/3p4/4P3/8/8/8/${whiteKing} b - - 0 1"]\n\n1... d5 *`,
    ]).graph;

  it('merges when the en passant capture is illegal because of a pin', () => {
    expect(twoWaysToD5('4K3').positions.size).toBe(3);
  });

  it('does not merge when the en passant capture is legal', () => {
    const {positions} = twoWaysToD5('7K');
    expect(positions.size).toBe(4);
    expect([...positions].filter(k => k.endsWith(' d6'))).toHaveLength(1);
  });
});

describe('repertoire import', () => {
  it('imports deeply nested variations with comments on the right moves', () => {
    const {graph} = load([
      'nested',
      `1. e4 e5 (1... c5 {Sicilian} 2. Nf3 d6 (2... Nc6 {Old} 3. d4 (3. Bb5 {Rossolimo} g6 (3... e6 $6 {Solid}))
       3... cxd4) 3. d4 {Open}) 2. Nf3 {Main}`,
    ]);
    const sourceOf = (line: string, san: string) =>
      movesFrom(graph, after(line)).find(e => e.san === san)?.sources[0];
    expect(graph.edges).toHaveLength(13);
    expect(sourceOf('1. e4', 'c5')?.comments).toEqual(['Sicilian']);
    expect(sourceOf('1. e4 e5', 'Nf3')?.comments).toEqual(['Main']);
    expect(sourceOf('1. e4 c5 2. Nf3', 'Nc6')?.comments).toEqual(['Old']);
    expect(sourceOf('1. e4 c5 2. Nf3 d6', 'd4')?.comments).toEqual(['Open']);
    expect(sourceOf('1. e4 c5 2. Nf3 Nc6', 'Bb5')?.comments).toEqual([
      'Rossolimo',
    ]);
    expect(sourceOf('1. e4 c5 2. Nf3 Nc6 3. Bb5', 'e6')).toMatchObject({
      comments: ['Solid'],
      nags: [6],
    });
    expect(graph.edges.filter(e => e.sources[0].comments.length)).toHaveLength(
      6
    );
  });

  it('survives nesting far deeper than the call stack', () => {
    const depth = 20_000;
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
    let pgn = '';
    for (let i = 0; i < depth; i++)
      pgn += `${i % 2 ? 'a6' : 'a3'} (${shuffle[i % 4]} `;
    pgn += ')'.repeat(depth);
    const {issues, workspace} = importWithIssues(pgn);
    expect(issues).toEqual([]);
    expect(workspace.repertoireFiles[0].moves).toHaveLength(2 * depth);
    expect(workspace.graph.positions.size).toBe(8);
  });

  it('keeps headers, opening comments and custom starting positions', () => {
    const start = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 7';
    const {repertoireFiles, graph} = load([
      'f',
      `[Event "One"]\n\n{Hello} {two\nlines} 1. e4 *\n\n[SetUp "1"]\n[FEN "${start}"]\n\n7... Kd7 8. e4 *`,
    ]);
    expect(repertoireFiles[0].games).toMatchObject([
      {
        game: 1,
        headers: {Event: 'One'},
        start: INITIAL_KEY,
        comments: ['Hello', 'two\nlines'],
      },
      {game: 2, start: keyOf(start)},
    ]);
    expect(sans(movesFrom(graph, keyOf(start)))).toEqual(['Kd7']);
    expect([...graph.roots.keys()]).toEqual([INITIAL_KEY, keyOf(start)]);
  });

  it('writes castling as a king move', () => {
    const {graph} = load(['f', '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. O-O']);
    expect(graph.edges.at(-1)).toMatchObject({uci: 'e1g1', san: 'O-O'});
  });
});

describe('merging', () => {
  it('replaces only the re-imported file', () => {
    const before = load(['a', '1. e4 e5 2. Nf3'], ['b', '1. e4 c5']);
    const {workspace} = importRepertoireFile(before, {
      fileId: 'a',
      pgn: '1. e4 e6',
      repertoireId: WHITE.id,
    });
    expect(edgeSummary(workspace)).toEqual(
      edgeSummary(load(['a', '1. e4 e6'], ['b', '1. e4 c5']))
    );
    expect(workspace.graph.positions.has(after('1. e4 e5'))).toBe(false);
    expect(sans(movesFrom(workspace.graph, after('1. e4')))).toEqual([
      'e6',
      'c5',
    ]);
    expect(before.graph.positions.has(after('1. e4 e5'))).toBe(true);
  });

  it('treats the same file ID in another repertoire as a different file', () => {
    const {graph} = load(['a', '1. e4'], ['a', '1. d4', BLACK]);
    expect(sans(movesFrom(graph, INITIAL_KEY))).toEqual(['e4', 'd4']);
  });
});

describe('repertoires', () => {
  it('changes a side only through saveRepertoire', () => {
    const before = load(['a', '1. e4 e5']);
    const after = saveRepertoire(before, {...WHITE, side: 'black'});
    expect(after.repertoires.get(WHITE.id)?.side).toBe('black');
    expect(before.repertoires.get(WHITE.id)?.side).toBe('white');
    expect(after.graph).toBe(before.graph);
  });

  it('rejects imports into an unknown repertoire', () => {
    const input = {pgn: '1. e4', fileId: 'a', repertoireId: 'x'};
    expect(() => importRepertoireFile(emptyWorkspace(), input)).toThrow(
      'Unknown repertoire "x"'
    );
  });
});

describe('re-importing a file with nothing playable', () => {
  it.each(['', 'oops', '[FEN "bad"]\n\n1. e4', '[Event "A"]\n\n*'])(
    'keeps the earlier import: %j',
    pgn => {
      const before = importExampleFile(load(['a', '1. e4']), {
        pgn: '1. e4',
        fileId: 'g',
      }).workspace;
      const repertoire = importRepertoireFile(before, {
        pgn,
        fileId: 'a',
        repertoireId: WHITE.id,
      });
      const examples = importExampleFile(before, {pgn, fileId: 'g'});
      for (const {workspace, issues} of [repertoire, examples]) {
        expect(workspace).toBe(before);
        expect(issues.length).toBeGreaterThan(0);
      }
    }
  );
});

it('keeps the text and issues with each file, issues in file order', () => {
  const pgn = '1. e4 e5 (1... c5\n2. Ke3)\n2. Ke3 *';
  const {workspace, issues} = importWithIssues(pgn);
  expect(issues.map(i => i.line)).toEqual([2, 3]);
  expect(workspace.repertoireFiles[0]).toMatchObject({pgn, issues});
});

describe('example games', () => {
  const games =
    '[White "A"]\n\n1. e4 c5 2. Nf3 1-0\n\n[White "B"]\n\n1. Nf3 Nf6 2. Ng1 Ng8 3. e4 *';

  it('leaves the repertoire graph unchanged', () => {
    const before = load(['a', '1. e4 e5']);
    const copy = structuredClone(before.graph);
    const {workspace, issues} = importExampleFile(before, {
      pgn: games,
      fileId: 'g',
    });
    expect(issues).toEqual([]);
    expect(workspace.exampleFiles[0].games).toHaveLength(2);
    expect(workspace.graph).toEqual(copy);
    expect(leaves(workspace.graph, WHITE).afterOpponentMove).toEqual([
      after('1. e4 e5'),
    ]);
  });

  it('finds games by position, including repeated positions', () => {
    const {workspace} = importExampleFile(emptyWorkspace(), {
      pgn: games,
      fileId: 'g',
    });
    const at = (key: PositionKey) =>
      examplesAt(workspace, key).map(m => [m.game.headers.White, m.plies]);
    expect(at(INITIAL_KEY)).toEqual([
      ['A', [0]],
      ['B', [0, 4]],
    ]);
    expect(at(after('1. e4'))).toEqual([
      ['A', [1]],
      ['B', [5]],
    ]);
    expect(at(after('1. d4'))).toEqual([]);
    expect(workspace.exampleFiles[0].games[0]).toMatchObject({
      id: 'g#1',
      moves: [{uci: 'e2e4'}, {uci: 'c7c5'}, {uci: 'g1f3'}],
    });
  });

  it('replaces games when a file is imported again', () => {
    const first = importExampleFile(emptyWorkspace(), {
      pgn: games,
      fileId: 'g',
    }).workspace;
    const {workspace} = importExampleFile(first, {pgn: '1. d4 *', fileId: 'g'});
    expect(workspace.exampleFiles).toHaveLength(1);
    expect(examplesAt(workspace, after('1. e4'))).toEqual([]);
  });

  it('does not find games by positions in their variations', () => {
    const input = {pgn: '1. e4 e5 (1... c5) *', fileId: 'g'};
    const {workspace} = importExampleFile(emptyWorkspace(), input);
    expect(examplesAt(workspace, after('1. e4 e5'))).toHaveLength(1);
    expect(examplesAt(workspace, after('1. e4 c5'))).toEqual([]);
  });
});

describe('import problems', () => {
  it('reports file, game and move, and keeps everything else', () => {
    const {workspace, issues} = importWithIssues(
      '[Event "A"]\n\n1. e4 e5 2. Ke3 (2. Nf3 Nc6) 2... d6 3. d4 *\n\n[Event "B"]\n\n1. d4 d5 *'
    );
    expect(issues).toEqual([
      {
        severity: 'error',
        kind: 'illegal-move',
        fileId: 'f',
        game: 1,
        line: 3,
        move: '2.Ke3',
        position: after('1. e4 e5'),
        message:
          '2.Ke3 is not a legal move here; skipped it and the 2 move(s) after it',
      },
    ]);
    expect(sans(workspace.graph.edges)).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
      'd4',
      'd5',
    ]);
  });

  it('counts the comments and symbols lost with a bad move', () => {
    const {issues} = importWithIssues(
      '1. e4 e5 2. Ke3 $2 {a} d6 {b} (2... d5 {c}) *'
    );
    expect(issues[0].message).toBe(
      '2.Ke3 is not a legal move here; skipped it and the 2 move(s) after it, with 4 comment(s) or symbol(s)'
    );
  });

  it('stops a line at a word it cannot read instead of guessing', () => {
    const {workspace, issues} = importWithIssues('1. e4 Nx9 2. d4 d5');
    expect(sans(workspace.graph.edges)).toEqual(['e4']);
    expect(issues).toMatchObject([{kind: 'unreadable-move', move: '1...Nx9'}]);
  });

  it('rejects ambiguous and null moves', () => {
    const fen = '[FEN "4k3/8/8/8/8/8/4K3/R6R w - - 0 1"]\n\n';
    expect(importWithIssues(`${fen}1. Rd1 *`).issues).toMatchObject([
      {kind: 'ambiguous-move', move: '1.Rd1'},
    ]);
    expect(importWithIssues('1. e4 -- 2. d4').issues).toMatchObject([
      {kind: 'null-move', move: '1...--'},
    ]);
  });

  it('skips games with an unusable start and imports the rest', () => {
    const {workspace, issues} = importWithIssues(
      [
        '[FEN "nonsense"]\n\n1. e4 *',
        '[FEN "4k3/8/8 w]\n\n1. e4 *',
        '[SetUp "1"]\n\n1. e4 *',
        '[Variant "Atomic"]\n\n1. e4 *',
        '[Variant "Chess960"]\n\n1. e4 *',
        '[Event "Good"]\n\n1. c4 *',
      ].join('\n\n')
    );
    expect(
      issues.filter(i => i.kind === 'invalid-start').map(i => i.game)
    ).toEqual([1, 2, 3, 4, 5]);
    expect(sans(workspace.graph.edges)).toEqual(['c4']);
  });

  it('reports files without games and games without moves', () => {
    expect(importWithIssues(' \n').issues).toMatchObject([
      {severity: 'error', kind: 'no-games'},
    ]);
    expect(importWithIssues('[Event "A"]\n\n*').issues).toMatchObject([
      {kind: 'no-moves', game: 1},
    ]);
  });
});

describe('removing and restoring', () => {
  it('removes files and repertoires with everything derived from them', () => {
    let workspace = load(['a', '1. e4'], ['b', '1. d4'], ['a', '1. c4', BLACK]);
    workspace = removeRepertoireFile(workspace, {
      fileId: 'a',
      repertoireId: WHITE.id,
    });
    expect(sans(workspace.graph.edges)).toEqual(['d4', 'c4']);
    workspace = removeRepertoire(workspace, BLACK.id);
    expect(sans(workspace.graph.edges)).toEqual(['d4']);
    expect([...workspace.repertoires.keys()]).toEqual([WHITE.id]);

    workspace = importExampleFile(workspace, {
      pgn: '1. e4 *',
      fileId: 'g',
    }).workspace;
    expect(examplesAt(removeExampleFile(workspace, 'g'), INITIAL_KEY)).toEqual(
      []
    );
  });

  it('restores the same workspace from the saved text', () => {
    const before = importExampleFile(
      load(['a', '1. e4 e5'], ['b', '1. d4', BLACK]),
      {pgn: '1. e4 *', fileId: 'g'}
    ).workspace;
    expect(
      restoreWorkspace({...before, repertoires: before.repertoires.values()})
    ).toEqual(before);
  });

  it('keeps a saved file that has no playable moves', () => {
    const {repertoireFiles} = restoreWorkspace({
      repertoires: [WHITE],
      repertoireFiles: [{pgn: 'nonsense', fileId: 'a', repertoireId: WHITE.id}],
      exampleFiles: [],
    });
    expect(repertoireFiles[0].issues.length).toBeGreaterThan(0);
  });
});

describe('looksBlack', () => {
  const black = '[Orientation "black"]\n\n1. e4 c5 *\n\n';
  const white = '[Orientation "white"]\n\n1. e4 c5 *\n\n';
  const plain = '[Event "x"]\n\n1. e4 c5 *\n\n';

  it.each([
    ['every study chapter is for Black', black + black, WHITE, true],
    ['other games do not say', black + plain, WHITE, true],
    ['chapters differ', black + white, WHITE, false],
    ['nothing says', plain, WHITE, false],
    ['it is already Black', black, BLACK, false],
  ])('when %s', (_, pgn, repertoire, expected) => {
    expect(looksBlack(load(['a', pgn, repertoire]), repertoire)).toBe(expected);
  });
});

it('collects comments on a position from its own repertoire', () => {
  const workspace = load(
    ['a', '{intro} 1. e4 {mine} e5 *'],
    ['b', '1. e4 {also mine} c5 *'],
    ['c', '1. e4 {theirs} *', BLACK]
  );
  expect(commentsAt(workspace, INITIAL_KEY, WHITE)).toEqual(['intro']);
  expect(commentsAt(workspace, after('1. e4'), WHITE)).toEqual([
    'mine',
    'also mine',
  ]);
});
