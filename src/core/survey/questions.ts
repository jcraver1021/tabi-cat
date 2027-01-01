import {
  attacks,
  between,
  bishopAttacks,
  pawnAttacks,
  rookAttacks,
} from 'chessops/attacks';
import type {Board} from 'chessops/board';
import {SquareSet} from 'chessops/squareSet';
import {FILE_NAMES, type Color, type Square} from 'chessops/types';
import {makeSquare, opposite, squareFile, squareRank} from 'chessops/util';
import {positionFromKey} from '../position.ts';
import type {PositionKey} from '../types.ts';
import type {BoardMode, Question, QuestionKind} from './types.ts';

/** The definitions used for grading. */
export const RULES: Record<QuestionKind, {title: string; rule?: string}> = {
  'piece-sees': {
    title: 'Squares a piece sees',
    rule: 'A piece sees every square it attacks or defends, up to and including the first piece in its way. Pins are ignored.',
  },
  'square-color': {title: 'Square colors'},
  undefended: {
    title: 'Undefended pieces',
    rule: 'No piece or pawn of the same color guards it directly. Pinned defenders count. Kings are left out.',
  },
  'isolated-pawns': {
    title: 'Isolated pawns',
    rule: 'No pawn of the same color on a neighboring file.',
  },
  'passed-pawns': {
    title: 'Passed pawns',
    rule: 'No enemy pawn ahead of it on its own file or a neighboring one.',
  },
  'open-files': {title: 'Open files', rule: 'No pawns of either color.'},
  'half-open-files': {
    title: 'Half-open files',
    rule: 'No pawns of that side, but at least one enemy pawn.',
  },
  'pawn-majority': {
    title: 'Pawn majorities',
    rule: 'More pawns than the opponent on files a–d (queenside) or e–h (kingside).',
  },
  'active-pieces': {
    title: 'Active pieces',
    rule: 'Your judgment. The evidence counts squares each piece sees, except those held by its own side or guarded by enemy pawns, out of the most that piece can ever see.',
  },
  plan: {title: 'Plans', rule: 'Compare with your notes, then grade yourself.'},
};

const COLORS = ['white', 'black'] as const;
const NAMES = {white: 'White', black: 'Black'};

/** Questions with nothing to find are left out. */
export function questionsFor(key: PositionKey, mode: BoardMode): Question[] {
  const {board} = positionFromKey(key);
  const all = [
    ...pieceSees(board),
    // The answer is in plain sight on a colored board.
    ...(mode === 'visible' ? [] : squareColor(board)),
    ...COLORS.flatMap(color => [
      squares(
        'undefended',
        `Which of ${NAMES[color]}’s pieces and pawns are undefended?`,
        undefended(board, color)
      ),
      squares(
        'isolated-pawns',
        `Which of ${NAMES[color]}’s pawns are isolated?`,
        isolatedPawns(board, color)
      ),
      squares(
        'passed-pawns',
        `Which of ${NAMES[color]}’s pawns are passed?`,
        passedPawns(board, color)
      ),
      halfOpenFiles(board, color),
      pawnMajority(board, color),
    ]),
    openFiles(board),
  ];
  return all.filter(q => q.answer.length);
}

const ROLES = ['queen', 'rook', 'bishop', 'knight'] as const;

/** On an empty board, from the best square. */
const MOST_SEEN = {queen: 27, rook: 14, bishop: 13, knight: 8};

function pawnGuards(board: Board, color: Color): SquareSet {
  let guarded = SquareSet.empty();
  for (const pawn of board.pieces(color, 'pawn'))
    guarded = guarded.union(pawnAttacks(color, pawn));
  return guarded;
}

/** Pinned to their own king. */
function pinnedPieces(board: Board, color: Color): SquareSet {
  const king = board.kingOf(color);
  let pinned = SquareSet.empty();
  if (king === undefined) return pinned;
  const none = SquareSet.empty();
  const {rook, bishop, queen} = board;
  const snipers = rookAttacks(king, none)
    .intersect(rook.union(queen))
    .union(bishopAttacks(king, none).intersect(bishop.union(queen)))
    .intersect(board[opposite(color)]);
  for (const sniper of snipers) {
    const blockers = between(king, sniper).intersect(board.occupied);
    if (!blockers.moreThanOne())
      pinned = pinned.union(blockers.intersect(board[color]));
  }
  return pinned;
}

/** Questions the user grades. */
export function planQuestion(): Question {
  return {
    kind: 'plan',
    text: 'What are the plans for each side?',
    input: 'self',
    answer: [],
    evidence: [],
  };
}

export function activePieces(key: PositionKey): Question {
  const {board} = positionFromKey(key);
  const evidence = COLORS.map(color => {
    const unusable = board[color].union(pawnGuards(board, opposite(color)));
    const pinned = pinnedPieces(board, color);
    const pieces = ROLES.flatMap(role =>
      Array.from(board.pieces(color, role), square => {
        const usable = attacks({color, role}, square, board.occupied)
          .diff(unusable)
          .size();
        const pin = pinned.has(square) ? ', pinned' : '';
        return {
          share: usable / MOST_SEEN[role],
          text: `${role} ${makeSquare(square)} (${usable} of ${MOST_SEEN[role]}${pin})`,
        };
      })
    );
    const ranked = pieces.sort((a, b) => b.share - a.share).map(p => p.text);
    return `${NAMES[color]}: ${ranked.join(', ') || 'no pieces'}`;
  });
  return {
    kind: 'active-pieces',
    text: 'Which pieces are the most active on each side?',
    input: 'self',
    answer: [],
    evidence,
  };
}

function squares(
  kind: QuestionKind,
  text: string,
  found: Iterable<Square>
): Question {
  return {kind, text, input: 'squares', answer: Array.from(found, makeSquare)};
}

function pieceSees(board: Board): Question[] {
  return [...board.occupied.diff(board.pawn).diff(board.king)].map(square => {
    const piece = board.get(square)!;
    return squares(
      'piece-sees',
      `Which squares does ${NAMES[piece.color]}’s ${piece.role} on ${makeSquare(square)} see?`,
      attacks(piece, square, board.occupied)
    );
  });
}

function squareColor(board: Board): Question[] {
  return COLORS.flatMap(color =>
    (['queen', 'king'] as const).flatMap(role => {
      const square = board.pieces(color, role).singleSquare();
      if (square === undefined) return [];
      return {
        kind: 'square-color',
        text: `What color is the square ${NAMES[color]}’s ${role} is on?`,
        input: 'one',
        options: ['Light', 'Dark'],
        answer: [SquareSet.lightSquares().has(square) ? 'Light' : 'Dark'],
      };
    })
  );
}

function undefended(board: Board, color: Color): SquareSet {
  let guarded = SquareSet.empty();
  for (const square of board[color]) {
    guarded = guarded.union(
      attacks(board.get(square)!, square, board.occupied)
    );
  }
  return board[color].diff(board.king).diff(guarded);
}

const pawnFiles = (board: Board, color: Color) =>
  new Set(Array.from(board.pieces(color, 'pawn'), squareFile));

function isolatedPawns(board: Board, color: Color): Square[] {
  const files = pawnFiles(board, color);
  return [...board.pieces(color, 'pawn')].filter(pawn => {
    const file = squareFile(pawn);
    return !files.has(file - 1) && !files.has(file + 1);
  });
}

function passedPawns(board: Board, color: Color): Square[] {
  const enemies = [...board.pieces(opposite(color), 'pawn')];
  const forward = color === 'white' ? 1 : -1;
  return [...board.pieces(color, 'pawn')].filter(
    pawn =>
      !enemies.some(
        enemy =>
          Math.abs(squareFile(enemy) - squareFile(pawn)) <= 1 &&
          (squareRank(enemy) - squareRank(pawn)) * forward > 0
      )
  );
}

function openFiles(board: Board): Question {
  const white = pawnFiles(board, 'white');
  const black = pawnFiles(board, 'black');
  return {
    kind: 'open-files',
    text: 'Which files are open?',
    input: 'many',
    options: FILE_NAMES,
    answer: FILE_NAMES.filter((_, f) => !white.has(f) && !black.has(f)),
  };
}

function halfOpenFiles(board: Board, color: Color): Question {
  const own = pawnFiles(board, color);
  const enemy = pawnFiles(board, opposite(color));
  return {
    kind: 'half-open-files',
    text: `Which files are half-open for ${NAMES[color]}?`,
    input: 'many',
    options: FILE_NAMES,
    answer: FILE_NAMES.filter((_, f) => !own.has(f) && enemy.has(f)),
  };
}

function pawnMajority(board: Board, color: Color): Question {
  const count = (side: Color, first: number) =>
    [...board.pieces(side, 'pawn')].filter(
      p => squareFile(p) >= first && squareFile(p) < first + 4
    ).length;
  const wings = [
    ['Queenside', 0],
    ['Kingside', 4],
  ] as const;
  return {
    kind: 'pawn-majority',
    text: `Where does ${NAMES[color]} have a pawn majority?`,
    input: 'many',
    options: wings.map(([name]) => name),
    answer: wings
      .filter(([, f]) => count(color, f) > count(opposite(color), f))
      .map(([name]) => name),
  };
}
