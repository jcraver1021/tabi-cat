/** Where a repertoire stops, compared with the example games. */

import {coverage, leadIn, movesFrom} from './graph/queries.ts';
import {legalMoves, playUci, sideToMove} from './position.ts';
import type {
  ImportIssue,
  PlayedMove,
  PositionKey,
  Repertoire,
} from './types.ts';
import {examplesAt, type Workspace} from './workspace.ts';

export interface UnaccountedMove extends PlayedMove {
  /** Example games that reach the resulting position, by any move order. */
  games: number;
}

export interface MissingMoves {
  /** Most common in example games first. */
  unaccounted: UnaccountedMove[];
  /** Not in the repertoire here, but the resulting position is. */
  transposing: PlayedMove[];
  /** Before the repertoire's subject begins, so nothing counts as unaccounted. */
  leadIn: boolean;
}

/** Legal opponent moves with no edge. Empty on the player's own turn and outside the repertoire. */
export function missingMoves(
  workspace: Workspace,
  key: PositionKey,
  repertoire: Repertoire
): MissingMoves {
  const {graph} = workspace;
  const found: MissingMoves = {
    unaccounted: [],
    transposing: [],
    leadIn: leadIn(graph, repertoire).has(key),
  };
  if (
    sideToMove(key) === repertoire.side ||
    coverage(graph, key, repertoire) === 'outside'
  )
    return found;
  const prepared = new Set(movesFrom(graph, key, repertoire).map(e => e.uci));
  for (const move of legalMoves(key)) {
    if (prepared.has(move.uci)) continue;
    if (coverage(graph, move.to, repertoire) !== 'outside')
      found.transposing.push(move);
    else if (!found.leadIn)
      found.unaccounted.push({
        ...move,
        games: examplesAt(workspace, move.to).length,
      });
  }
  found.unaccounted.sort((a, b) => b.games - a.games);
  return found;
}

/** Unaccounted moves played in example games, from positions with other replies prepared. Leaves out the lead-in. Most common first. */
export function unaccountedInGames(
  workspace: Workspace,
  repertoire: Repertoire
): UnaccountedMove[] {
  const {graph, exampleFiles} = workspace;
  const skipped = leadIn(graph, repertoire);
  const found = new Map<string, UnaccountedMove>();
  for (const {moves, positions} of exampleFiles.flatMap(f => f.games)) {
    moves.forEach(({uci}, ply) => {
      const from = positions[ply];
      const to = positions[ply + 1];
      const id = `${from} ${uci}`;
      if (found.has(id) || skipped.has(from)) return;
      if (sideToMove(from) === repertoire.side) return;
      if (
        coverage(graph, from, repertoire) !== 'prepared' ||
        coverage(graph, to, repertoire) !== 'outside'
      )
        return;
      found.set(id, {
        ...playUci(from, uci)!,
        games: examplesAt(workspace, to).length,
      });
    });
  }
  return [...found.values()].sort((a, b) => b.games - a.games);
}

/** Import errors by the position where a line was cut short. */
export function cutShort(
  workspace: Workspace,
  repertoire: Repertoire
): Map<PositionKey, ImportIssue[]> {
  const found = new Map<PositionKey, ImportIssue[]>();
  for (const file of workspace.repertoireFiles) {
    if (file.repertoireId !== repertoire.id) continue;
    for (const issue of file.issues) {
      if (issue.severity !== 'error' || !issue.position) continue;
      const issues = found.get(issue.position);
      if (issues) issues.push(issue);
      else found.set(issue.position, [issue]);
    }
  }
  return found;
}
