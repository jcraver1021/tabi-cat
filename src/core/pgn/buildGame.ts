import type {PgnGame, PgnIssue, PgnMove, Token} from './types.ts';

/** The main line or an open variation. */
interface Line {
  /** Where the next move goes. */
  siblings: PgnMove[];
  last?: PgnMove;
  /** Comments before the first move. */
  pending: string[];
  openedAt: number;
}

export function buildGame(
  tokens: readonly Token[],
  gameNumber: number
): PgnGame {
  const line = tokens[0]?.line ?? 1;
  const game: PgnGame = {
    game: gameNumber,
    line,
    headers: {},
    comments: [],
    moves: [],
    issues: [],
    badStart: false,
  };
  const main: Line = {siblings: game.moves, pending: [], openedAt: line};
  /** Innermost last. */
  const variations: Line[] = [];
  let number: number | undefined;
  const current = (): Line => variations.at(-1) ?? main;

  const report = (
    severity: PgnIssue['severity'],
    line: number,
    message: string
  ) => {
    game.issues.push({severity, line, message});
  };
  const addComment = (text: string) => {
    const {last, pending} = current();
    if (!text) return;
    if (last) last.comments.push(text);
    else if (variations.length) pending.push(text);
    else game.comments.push(text);
  };
  const closeVariation = () => {
    // Comments in a variation without moves go to the move before it.
    for (const comment of variations.pop()?.pending ?? []) addComment(comment);
  };

  for (const token of tokens) {
    const {line} = token;
    switch (token.type) {
      case 'header':
        if (Object.hasOwn(game.headers, token.name)) {
          report(
            'warning',
            line,
            `Header ${token.name} appears twice; the last one is used`
          );
        }
        game.headers[token.name] = token.value;
        break;
      case 'badHeader':
        report('error', line, `Unreadable header: ${token.text}`);
        if (/^\[\s*(?:FEN|SetUp|Variant)\b/i.test(token.text))
          game.badStart = true;
        break;
      case 'comment':
        if (token.problem === 'unclosed') {
          report(
            'error',
            line,
            'Comment is missing its "}"; the rest of the game was read as comment'
          );
        } else if (token.problem === 'containsBrace') {
          report(
            'warning',
            line,
            'Comment contains "{"; an earlier "}" may be missing, hiding moves'
          );
        }
        addComment(token.text);
        break;
      case 'move': {
        const parent = current();
        const {san, kind} = token;
        const move: PgnMove = {
          san,
          kind,
          line,
          comments: parent.pending,
          nags: [],
          children: [],
        };
        if (number !== undefined) move.number = number;
        number = undefined;
        parent.pending = [];
        if (parent.last) parent.siblings = parent.last.children;
        parent.siblings.push(move);
        parent.last = move;
        break;
      }
      case 'nag': {
        const {last} = current();
        if (!last)
          report(
            'warning',
            line,
            `Ignored "${token.written}" because no move precedes it`
          );
        else if (!last.nags.includes(token.nag)) last.nags.push(token.nag);
        break;
      }
      case 'open': {
        const {siblings, last} = current();
        if (!last) report('error', line, 'Variation starts before any move');
        // Shares siblings with the move it replaces.
        variations.push({siblings, pending: [], openedAt: line});
        break;
      }
      case 'close':
        if (variations.length) closeVariation();
        else report('error', line, '")" without a matching "("');
        break;
      case 'result':
        if (variations.length) {
          if (token.result !== '*')
            report(
              'warning',
              line,
              `Ignored result "${token.result}" inside a variation`
            );
          break;
        }
        game.headers.Result ??= token.result;
        if (game.headers.Result !== token.result) {
          report(
            'warning',
            line,
            `Result "${token.result}" differs from the header, "${game.headers.Result}", which is used`
          );
        }
        break;
      case 'ignored':
        report('warning', line, token.message);
        break;
      case 'number':
        number = token.number;
        break;
    }
  }

  if (variations.length) {
    const {openedAt} = variations[0];
    report(
      'error',
      openedAt,
      `${variations.length} variation(s) not closed with ")" before the game ended`
    );
    while (variations.length) closeVariation();
  }
  return game;
}
