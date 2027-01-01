import {Chess, type Position as ChessPosition} from 'chessops/chess';
import {parseVariant} from 'chessops/pgn';
import {makeSanAndPlay, parseSan} from 'chessops/san';
import {isNormal, type NormalMove} from 'chessops/types';
import {parseSquare} from 'chessops/util';
import {parsePgn, type PgnGame, type PgnMove} from '../pgn/index.ts';
import {
  hasImpossibleCastling,
  moveToUci,
  positionFromFen,
  positionKey,
  validateFen,
} from '../position.ts';
import type {
  Fen,
  ImportIssue,
  IssueKind,
  PlayedMove,
  PositionKey,
  Validated,
} from '../types.ts';

export interface OpenedGame {
  game: PgnGame;
  start: ChessPosition;
}

export const byLine = (a: ImportIssue, b: ImportIssue): number =>
  a.line - b.line;

/** Leaves out games without a usable start. */
export function openGames(
  pgn: string,
  fileId: string
): {opened: OpenedGame[]; issues: ImportIssue[]} {
  const opened: OpenedGame[] = [];
  const issues: ImportIssue[] = [];
  const games = parsePgn(pgn);
  if (!games.length) {
    issues.push({
      severity: 'error',
      kind: 'no-games',
      fileId,
      line: 1,
      message: 'No games found in the file',
    });
  }

  for (const game of games) {
    const report = (
      severity: ImportIssue['severity'],
      kind: IssueKind,
      message: string,
      line = game.line
    ) => {
      issues.push({severity, kind, fileId, game: game.game, line, message});
    };
    for (const {severity, message, line} of game.issues)
      report(severity, 'syntax', message, line);

    const found = findStart(game);
    if (!found.ok) {
      report('error', 'invalid-start', `Game skipped: ${found.error}`);
      continue;
    }
    const fen = found.value;
    const start = fen ? positionFromFen(fen) : Chess.default();
    if (fen && hasImpossibleCastling(fen)) {
      report(
        'warning',
        'castling-rights',
        'Ignored castling rights in the FEN that the position does not allow'
      );
    }
    if (!game.moves.length) report('warning', 'no-moves', 'Game has no moves');
    const wrong = findWrongNumber(game, start, !fen);
    if (wrong) {
      const message = `Move number ${wrong.move.number} should be ${wrong.expected}; moves may be missing`;
      report('warning', 'move-number', message, wrong.move.line);
    }
    opened.push({game, start});
  }
  return {opened, issues};
}

/** Undefined for the standard start. Strict: a wrong start can make moves legal in the wrong place. */
function findStart(game: PgnGame): Validated<Fen | undefined, string> {
  const fail = (error: string): {ok: false; error: string} => ({
    ok: false,
    error,
  });
  if (game.badStart) return fail('its starting position header is unreadable');

  const variant = header(game, 'Variant');
  if (parseVariant(variant) !== 'chess')
    return fail(`unsupported variant "${variant}"`);

  const fen = header(game, 'FEN');
  if (fen) {
    const checked = validateFen(fen);
    return checked.ok
      ? checked
      : fail(`invalid FEN "${fen}": ${checked.error}`);
  }
  if (fen === '' || header(game, 'SetUp') === '1')
    return fail('its FEN header is missing or empty');
  // chessops treats these as standard chess.
  if (variant && /960|fischer/i.test(variant))
    return fail(`"${variant}" games need a FEN header`);
  return {ok: true, value: undefined};
}

function header(game: PgnGame, name: string): string | undefined {
  const key = Object.keys(game.headers).find(
    k => k.toLowerCase() === name.toLowerCase()
  );
  return key === undefined ? undefined : game.headers[key].trim();
}

/** First mismatch only. Games from a FEN may count from any number. */
function findWrongNumber(
  game: PgnGame,
  start: ChessPosition,
  standard: boolean
): {move: PgnMove; expected: number} | undefined {
  let offset = standard ? 1 : undefined;
  const firstPly = start.turn === 'white' ? 0 : 1;
  const stack = game.moves.toReversed().map(move => ({move, ply: firstPly}));
  for (let next = stack.pop(); next; next = stack.pop()) {
    const {move, ply} = next;
    const fullMoves = Math.floor(ply / 2);
    if (move.number !== undefined) {
      offset ??= move.number - fullMoves;
      if (move.number !== fullMoves + offset)
        return {move, expected: fullMoves + offset};
    }
    for (const child of move.children.toReversed())
      stack.push({move: child, ply: ply + 1});
  }
  return undefined;
}

interface MoveContext {
  pos: ChessPosition;
  /** Key of `pos`. */
  from: PositionKey;
  move: PgnMove;
  game: PgnGame;
  fileId: string;
}

export interface MoveAttempt extends Readonly<MoveContext> {
  validate(): Validated<NormalMove, ImportIssue>;
}

export function moveAttempt(context: MoveContext): MoveAttempt {
  return {...context, validate: () => validateMove(context)};
}

/** Null moves are accepted or rejected only here. */
function validateMove({
  pos,
  from,
  move,
  game,
  fileId,
}: MoveContext): Validated<NormalMove, ImportIssue> {
  const fail = (
    kind: IssueKind,
    problem: string
  ): {ok: false; error: ImportIssue} => {
    const label = `${pos.fullmoves}${pos.turn === 'white' ? '.' : '...'}${move.san}`;
    const {moves, notes} = countContents([move]);
    const after = moves > 1 ? ` and the ${moves - 1} move(s) after it` : '';
    const message = `${label} ${problem}; skipped it${after}${notes}`;
    const place = {
      fileId,
      game: game.game,
      line: move.line,
      move: label,
      position: from,
    };
    return {ok: false, error: {severity: 'error', kind, ...place, message}};
  };

  if (move.kind === 'unreadable')
    return fail('unreadable-move', 'is not chess notation');
  if (move.kind === 'null') return fail('null-move', 'is a null move');
  const parsed = parseSan(pos, move.san);
  if (parsed && isNormal(parsed)) return {ok: true, value: parsed};
  if (isAmbiguous(pos, move.san))
    return fail('ambiguous-move', 'could be more than one piece');
  return fail('illegal-move', 'is not a legal move here');
}

/** Ambiguous if adding a file or rank makes it legal. Same square only: "Rd1" can also become "Rda1". */
function isAmbiguous(pos: ChessPosition, san: string): boolean {
  if (!/^[NBRQK]/.test(san)) return false;
  const square = parseSquare(/[a-h][1-8](?=[+#]?$)/.exec(san)?.[0] ?? '');
  return [...'abcdefgh12345678'].some(hint =>
    [1, 2].some(at => {
      const move = parseSan(pos, san.slice(0, at) + hint + san.slice(at));
      return move !== undefined && move.to === square;
    })
  );
}

/** Plays on a copy of the board. */
export function play(
  attempt: MoveAttempt
): Validated<{played: PlayedMove; pos: ChessPosition}, ImportIssue> {
  const result = attempt.validate();
  if (!result.ok) return result;
  const uci = moveToUci(attempt.pos, result.value);
  const pos = attempt.pos.clone();
  const san = makeSanAndPlay(pos, result.value);
  return {
    ok: true,
    value: {played: {from: attempt.from, to: positionKey(pos), uci, san}, pos},
  };
}

/** For variations on a move that could not be played. */
export function skippedVariations(
  bad: ImportIssue,
  variations: PgnMove[]
): ImportIssue {
  const {moves, notes} = countContents(variations);
  const message = `Skipped the variations on ${bad.move}: ${moves} move(s)${notes}`;
  return {...bad, kind: 'skipped-variations', message};
}

/** Includes all continuations. */
function countContents(variations: PgnMove[]): {moves: number; notes: string} {
  let moves = 0;
  let annotations = 0;
  const stack = [...variations];
  for (let move = stack.pop(); move; move = stack.pop()) {
    moves++;
    annotations += move.comments.length + move.nags.length;
    stack.push(...move.children);
  }
  return {
    moves,
    notes: annotations ? `, with ${annotations} comment(s) or symbol(s)` : '',
  };
}
