import {
  parsePgn as chessopsParse,
  type Node,
  type PgnNodeData,
} from 'chessops/pgn';
import {describe, expect, it} from 'vitest';
import {parsePgn, type PgnMove} from './index.ts';

const shape = (moves: PgnMove[]): unknown =>
  moves.map(m => [m.san, shape(m.children)]);
const chessopsShape = (node: Node<PgnNodeData>): unknown =>
  node.children.map(c => [c.data.san, chessopsShape(c)]);

const messages = (pgn: string) =>
  parsePgn(pgn).flatMap(g =>
    g.issues.map(i => `${g.game}:${i.line} ${i.message}`)
  );

describe('parsePgn', () => {
  it('builds the same tree as chessops for well-formed PGN', () => {
    const pgn = `[Event "A \\"quoted\\" name"]
[Result "1-0"]

{Intro} 1. e4 $1 e5 (1... c5 2. Nf3 (2. c3 d5 (2... Nf6 3. e5)) 2... d6) (1... e6)
2. Nf3! Nc6 3. Bb5 $18 a6 4. O-O 1-0

[Event "B"]

1. d4 d5 2. c4 *
`;
    const ours = parsePgn(pgn);
    const theirs = chessopsParse(pgn);
    expect(ours.map(g => shape(g.moves))).toEqual(
      theirs.map(g => chessopsShape(g.moves))
    );
    expect(ours[0].headers.Event).toBe('A "quoted" name');
    expect(ours.flatMap(g => g.issues)).toEqual([]);
  });

  it('puts comments and symbols on the right moves', () => {
    const [game] = parsePgn(
      '{Intro} 1. e4 {a} {b} e5 ({c} 1... c5 $5 {d}) 2. Nf3!? ; to the end\n2... Nc6 ({only text})'
    );
    const [e4] = game.moves;
    expect(game.comments).toEqual(['Intro']);
    expect(e4.comments).toEqual(['a', 'b']);
    const [e5, c5] = e4.children;
    expect(e5.comments).toEqual([]);
    expect(c5).toMatchObject({comments: ['c', 'd'], nags: [5]});
    const [nf3] = e5.children;
    expect(nf3).toMatchObject({comments: ['to the end'], nags: [5]});
    expect(nf3.children[0].comments).toEqual(['only text']);
  });

  it('accepts common spelling variants', () => {
    const [game] = parsePgn(
      '1.e4 d5 2.e5 f5 3.exf6e.p. Kf7 4.Ng1-f3 Nc6 5.Bb5 Bg4 6.0-0 Bxf3++ 7.Qxf3+-'
    );
    const sans: string[] = [];
    for (let m = game.moves[0]; m; m = m.children[0]) sans.push(m.san);
    expect(sans.slice(4)).toEqual([
      'exf6',
      'Kf7',
      'Ng1-f3',
      'Nc6',
      'Bb5',
      'Bg4',
      'O-O',
      'Bxf3+',
      'Qxf3',
    ]);
    expect(game.issues).toEqual([]);
  });

  it('keeps blank lines inside a game but splits games that have no headers', () => {
    expect(
      parsePgn('1. e4 e5\n\n2. Nf3 Nc6\n\n1. d4 d5\n').map(g => shape(g.moves))
    ).toEqual([
      [['e4', [['e5', [['Nf3', [['Nc6', []]]]]]]]],
      [['d4', [['d5', []]]]],
    ]);
  });

  it.each(['1... e5', '1...e5', '1. ... e5', '1… e5'])(
    'continues the game when a blank line comes before "%s"',
    reply => {
      expect(
        parsePgn(`1. e4 {note}\n\n${reply} *`).map(g => shape(g.moves))
      ).toEqual([[['e4', [['e5', []]]]]]);
    }
  );

  it('cleans up the spelling of a move that has an evaluation attached', () => {
    const [game] = parsePgn('1. 0-0+- e:d5+=');
    expect(game.moves[0]).toMatchObject({san: 'O-O', nags: [18]});
    expect(game.moves[0].children[0]).toMatchObject({san: 'exd5', nags: [14]});
  });

  it('keeps a comment after the result with its own game', () => {
    const games = parsePgn('1. e4 1-0 {after}\n\n[Event "B"]\n\n1. d4 *');
    expect(games).toHaveLength(2);
    expect(games[0].moves[0].comments).toEqual(['after']);
  });

  it('separates games that have headers but no moves or result', () => {
    expect(
      parsePgn('[Event "A"]\n\n[Event "B"]\n\n1. e4 *').map(
        g => g.headers.Event
      )
    ).toEqual(['A', 'B']);
  });

  it('confines a missing "}" to its own game', () => {
    const pgn =
      '[Event "A"]\n\n1. e4 {oops e5\n\n[Event "B"]\n\n1. d4 {fine} *';
    expect(parsePgn(pgn).map(g => g.headers.Event)).toEqual(['A', 'B']);
    expect(messages(pgn)).toEqual([
      '1:3 Comment is missing its "}"; the rest of the game was read as comment',
    ]);
  });

  it('reports everything it cannot place', () => {
    expect(messages('1. e4 (1. d4\n\n[Event "B"]\n\n1. e4 )')).toEqual([
      '1:1 1 variation(s) not closed with ")" before the game ended',
      '2:5 ")" without a matching "("',
    ]);
    expect(messages('$1 1. e4 ~ $ !!! {a {b} e5')).toEqual([
      '1:1 Ignored "$1" because no move precedes it',
      '1:1 Ignored unknown symbol "~"',
      '1:1 "$" without a number',
      '1:1 Ignored unknown symbol "!!!"',
      '1:1 Comment contains "{"; an earlier "}" may be missing, hiding moves',
    ]);
    expect(messages('[Event "A]\n% note\n1. e4')).toEqual([
      '1:1 Unreadable header: [Event "A]',
      '1:2 Skipped an escaped line (starting with %)',
    ]);
  });
});
