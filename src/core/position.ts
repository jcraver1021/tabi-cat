import {
  Chess,
  normalizeMove,
  type Position as ChessPosition,
} from 'chessops/chess';
import {makeFen, parseFen} from 'chessops/fen';
import {makeSanAndPlay} from 'chessops/san';
import {isNormal, type NormalMove} from 'chessops/types';
import {makeUci, parseUci, squareFile, squareRank} from 'chessops/util';
import type {Fen, PlayedMove, PositionKey, Side, Validated} from './types.ts';

/** Omits move counters so transpositions merge. `toSetup` keeps only legal en passant squares. */
export function positionKey(pos: ChessPosition): PositionKey {
  return makeFen(pos.toSetup(), {epd: true}) as PositionKey;
}

const FEN_PROBLEMS: Record<string, string> = {
  ERR_FEN: 'too many fields',
  ERR_BOARD: 'the piece placement is malformed',
  ERR_POCKETS: 'the piece placement is malformed',
  ERR_TURN: 'the side to move must be "w" or "b"',
  ERR_CASTLING: 'the castling rights are malformed',
  ERR_EP_SQUARE: 'the en passant square is malformed',
  ERR_REMAINING_CHECKS: 'the move counters are malformed',
  ERR_HALFMOVES: 'the halfmove counter is malformed',
  ERR_FULLMOVES: 'the move number is malformed',
  ERR_EMPTY: 'the board is empty',
  ERR_KINGS: 'each side must have exactly one king',
  ERR_OPPOSITE_CHECK: 'the side that just moved is in check',
  ERR_PAWNS_ON_BACKRANK: 'there is a pawn on the first or last rank',
};

/** Move counters are optional, so a position key is also valid. */
export function validateFen(text: string): Validated<Fen, string> {
  const fen = text.trim();
  return parseFen(fen)
    .chain(setup => Chess.fromSetup(setup))
    .unwrap<Validated<Fen, string>>(
      () =>
        fen.split(/[\s_]+/).length < 4
          ? {ok: false, error: 'only the move counters may be left out'}
          : {ok: true, value: fen as Fen},
      ({message}) => ({ok: false, error: FEN_PROBLEMS[message] ?? message})
    );
}

/** Rights without the king and rook in place are dropped. */
export function hasImpossibleCastling(fen: Fen): boolean {
  const claimed = fen.split(/[\s_]+/)[2].replace('-', '').length;
  return positionFromFen(fen).castles.castlingRights.size() < claimed;
}

export function positionFromFen(fen: Fen): Chess {
  return parseFen(fen)
    .chain(setup => Chess.fromSetup(setup))
    .unwrap();
}

export function positionKeyFromFen(fen: Fen): PositionKey {
  return positionKey(positionFromFen(fen));
}

export const INITIAL_KEY: PositionKey = positionKey(Chess.default());

export function sideToMove(key: PositionKey): Side {
  return key.split(' ')[1] === 'w' ? 'white' : 'black';
}

export const positionFromKey = (key: PositionKey): Chess =>
  positionFromFen(key as string as Fen);

export function hasLegalMove(key: PositionKey): boolean {
  return positionFromKey(key).hasDests();
}

export function isCheck(key: PositionKey): boolean {
  return positionFromKey(key).isCheck();
}

const PROMOTIONS = ['queen', 'rook', 'bishop', 'knight'] as const;

export function legalMoves(key: PositionKey): PlayedMove[] {
  const pos = positionFromKey(key);
  const moves: PlayedMove[] = [];
  for (const [from, targets] of pos.allDests()) {
    for (const to of targets) {
      const promotes =
        pos.board.pawn.has(from) &&
        (squareRank(to) === 0 || squareRank(to) === 7);
      for (const promotion of promotes ? PROMOTIONS : [undefined]) {
        moves.push(playFrom(key, pos, {from, to, promotion}));
      }
    }
  }
  return moves;
}

/** Undefined if the move is not legal. */
export function playUci(key: PositionKey, uci: string): PlayedMove | undefined {
  const pos = positionFromKey(key);
  const move = parseUci(uci);
  if (!move || !isNormal(move) || !pos.isLegal(move)) return undefined;
  return playFrom(key, pos, normalizeMove(pos, move) as NormalMove);
}

function playFrom(from: PositionKey, pos: Chess, move: NormalMove): PlayedMove {
  const uci = moveToUci(pos, move);
  const next = pos.clone();
  const san = makeSanAndPlay(next, move);
  return {from, to: positionKey(next), uci, san};
}

/** chessops castles as e1h1. Use e1g1, except in Chess960, where that may be a king move. */
export function moveToUci(pos: ChessPosition, move: NormalMove): string {
  const castles =
    pos.board.king.has(move.from) && pos.board[pos.turn].has(move.to);
  if (castles && squareFile(move.from) === 4) {
    if (squareFile(move.to) === 7)
      return makeUci({from: move.from, to: move.from + 2});
    if (squareFile(move.to) === 0)
      return makeUci({from: move.from, to: move.from - 2});
  }
  return makeUci(move);
}
