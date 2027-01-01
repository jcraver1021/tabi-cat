/**
 * Reports whatever it cannot read; the chessops parser skips it silently.
 * Generators keep only one game's tokens in memory.
 */
import {buildGame} from './buildGame.ts';
import {splitGames} from './splitGames.ts';
import {tokenize} from './tokenize.ts';
import type {PgnGame} from './types.ts';

export type {
  Annotations,
  GameInfo,
  PgnGame,
  PgnIssue,
  PgnMove,
} from './types.ts';

export function parsePgn(text: string): PgnGame[] {
  const games: PgnGame[] = [];
  for (const tokens of splitGames(tokenize(text)))
    games.push(buildGame(tokens, games.length + 1));
  return games;
}
