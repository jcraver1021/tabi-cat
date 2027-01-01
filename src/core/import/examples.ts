import type {Position as ChessPosition} from 'chessops/chess';
import type {PgnMove} from '../pgn/index.ts';
import {positionKey} from '../position.ts';
import type {
  ExampleFile,
  ExampleGame,
  ExampleMove,
  PositionKey,
} from '../types.ts';
import {
  byLine,
  moveAttempt,
  openGames,
  play,
  skippedVariations,
} from './replay.ts';

interface Line {
  next: PgnMove[];
  pos: ChessPosition;
  from: PositionKey;
  moves: ExampleMove[];
  /** Unset for the main line. */
  replaces?: ExampleMove;
}

export function parseExampleFile({
  pgn,
  fileId,
}: {
  pgn: string;
  fileId: string;
}): ExampleFile {
  const {opened, issues} = openGames(pgn, fileId);
  const games: ExampleGame[] = [];

  for (const {game, start} of opened) {
    const example: ExampleGame = {
      id: `${fileId}#${game.game}`,
      fileId,
      game: game.game,
      headers: game.headers,
      comments: game.comments,
      moves: [],
      positions: [positionKey(start)],
    };
    games.push(example);

    const lines: Line[] = [
      {
        next: game.moves,
        pos: start,
        from: example.positions[0],
        moves: example.moves,
      },
    ];
    // Variations join `lines` during the loop.
    for (const line of lines) {
      let {next, pos, from} = line;
      while (next.length) {
        const [move, ...replacements] = next;
        const result = play(moveAttempt({pos, from, move, game, fileId}));
        if (!result.ok) {
          issues.push(result.error);
          if (replacements.length)
            issues.push(skippedVariations(result.error, replacements));
          break;
        }
        const {played} = result.value;
        const kept: ExampleMove = {
          uci: played.uci,
          comments: move.comments,
          nags: move.nags,
          variations: [],
        };
        if (!line.replaces) example.positions.push(played.to);
        else if (!line.moves.length) line.replaces.variations.push(line.moves);
        line.moves.push(kept);
        for (const first of replacements)
          lines.push({next: [first], pos, from, moves: [], replaces: kept});
        pos = result.value.pos;
        from = played.to;
        next = move.children;
      }
    }
  }
  return {fileId, pgn, games, issues: issues.toSorted(byLine)};
}
