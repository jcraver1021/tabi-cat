import type {Token} from './types.ts';

/** Headers, results and blank lines can each be missing, so games are split by several rules. */
export function* splitGames(
  tokens: Iterable<Token>
): Generator<Token[], void, undefined> {
  let game = new GameSoFar();
  for (const token of tokens) {
    if (game.tokens.length && startsNewGame(token, game)) {
      yield game.tokens;
      game = new GameSoFar();
    }
    game.add(token);
  }
  if (game.tokens.length) yield game.tokens;
}

function startsNewGame(token: Token, game: GameSoFar): boolean {
  switch (token.type) {
    case 'header':
      return (
        game.ended ||
        game.hasText ||
        (token.afterBlank && game.headers.has(token.name))
      );
    case 'badHeader':
      return (
        game.ended ||
        game.hasText ||
        (token.afterBlank && game.headers.size > 0)
      );
    case 'number': {
      // Games may be separated only by a blank line and "1.".
      const restarts =
        token.afterBlank && token.number === 1 && !token.blackToMove;
      return game.ended || (restarts && game.hasMoves && game.depth === 0);
    }
    case 'move':
    case 'open':
      return game.ended;
    default:
      // Comments may follow the result.
      return false;
  }
}

class GameSoFar {
  readonly tokens: Token[] = [];
  readonly headers = new Set<string>();
  /** Open variations. */
  depth = 0;
  hasMoves = false;
  /** Anything after the headers. */
  hasText = false;
  /** Result read. */
  ended = false;

  add(token: Token): void {
    this.tokens.push(token);
    if (token.type === 'header') this.headers.add(token.name);
    if (token.type === 'move') this.hasMoves = true;
    if (
      token.type === 'move' ||
      token.type === 'comment' ||
      token.type === 'open'
    )
      this.hasText = true;
    if (token.type === 'open') this.depth++;
    if (token.type === 'close') this.depth = Math.max(0, this.depth - 1);
    // In a variation, a result ends only the variation.
    if (token.type === 'result' && this.depth === 0) this.ended = true;
  }
}
