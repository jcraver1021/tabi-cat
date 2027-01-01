import type {Position as ChessPosition} from 'chessops/chess';
import type {PgnMove} from '../pgn/index.ts';
import {positionKey} from '../position.ts';
import type {
  PositionKey,
  RepertoireFile,
  RepertoireGame,
  RepertoireMove,
} from '../types.ts';
import {byLine, moveAttempt, openGames, play} from './replay.ts';

export function parseRepertoireFile(input: {
  pgn: string;
  fileId: string;
  repertoireId: string;
}): RepertoireFile {
  const {pgn, fileId, repertoireId} = input;
  const {opened, issues} = openGames(pgn, fileId);
  const games: RepertoireGame[] = [];
  const moves: RepertoireMove[] = [];

  for (const {game, start} of opened) {
    const startKey = positionKey(start);
    games.push({
      game: game.game,
      headers: game.headers,
      start: startKey,
      comments: game.comments,
    });

    // Main line first.
    const stack: {move: PgnMove; pos: ChessPosition; from: PositionKey}[] = [];
    const pushAll = (
      next: PgnMove[],
      pos: ChessPosition,
      from: PositionKey
    ) => {
      for (const move of next.toReversed()) stack.push({move, pos, from});
    };
    pushAll(game.moves, start, startKey);
    for (let next = stack.pop(); next; next = stack.pop()) {
      const {move} = next;
      const result = play(moveAttempt({...next, game, fileId}));
      if (!result.ok) {
        issues.push(result.error);
        continue;
      }
      const {played, pos} = result.value;
      moves.push({
        ...played,
        game: game.game,
        comments: move.comments,
        nags: move.nags,
      });
      pushAll(move.children, pos, played.to);
    }
  }
  return {
    repertoireId,
    fileId,
    pgn,
    games,
    moves,
    issues: issues.toSorted(byLine),
  };
}
