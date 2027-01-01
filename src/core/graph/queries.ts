/** Without a repertoire, queries cover all repertoires. */

import type {RepertoireGraph} from './build.ts';
import {hasLegalMove, sideToMove} from '../position.ts';
import type {MoveEdge, PositionKey, Repertoire} from '../types.ts';

const inRepertoire = (edge: MoveEdge, repertoire?: Repertoire): boolean =>
  !repertoire || edge.sources.some(s => s.repertoireId === repertoire.id);

export function movesFrom(
  graph: RepertoireGraph,
  key: PositionKey,
  repertoire?: Repertoire
): MoveEdge[] {
  return (graph.outgoing.get(key) ?? []).filter(e =>
    inRepertoire(e, repertoire)
  );
}

export function movesInto(
  graph: RepertoireGraph,
  key: PositionKey,
  repertoire?: Repertoire
): MoveEdge[] {
  return (graph.incoming.get(key) ?? []).filter(e =>
    inRepertoire(e, repertoire)
  );
}

/** Empty on the player's own turn. */
export function opponentResponses(
  graph: RepertoireGraph,
  key: PositionKey,
  repertoire: Repertoire
): MoveEdge[] {
  return sideToMove(key) === repertoire.side
    ? []
    : movesFrom(graph, key, repertoire);
}

export interface Transposition {
  key: PositionKey;
  incoming: MoveEdge[];
}

/** Includes positions reached again by repetition. */
export function transpositions(
  graph: RepertoireGraph,
  repertoire?: Repertoire
): Transposition[] {
  const found: Transposition[] = [];
  for (const key of graph.incoming.keys()) {
    const incoming = movesInto(graph, key, repertoire);
    if (incoming.length > 1) found.push({key, incoming});
  }
  return found;
}

/**
 * - `hole`: the opponent moved and no reply is prepared
 * - `end`: preparation stops after the player's move
 * - `over`: checkmate or stalemate
 */
export type Coverage = 'outside' | 'prepared' | 'hole' | 'end' | 'over';

export function coverage(
  graph: RepertoireGraph,
  key: PositionKey,
  repertoire: Repertoire
): Coverage {
  if (movesFrom(graph, key, repertoire).length) return 'prepared';
  if (
    !graph.roots.get(key)?.has(repertoire.id) &&
    !movesInto(graph, key, repertoire).length
  )
    return 'outside';
  if (!hasLegalMove(key)) return 'over';
  return sideToMove(key) === repertoire.side ? 'hole' : 'end';
}

export interface Leaves {
  afterMyMove: PositionKey[];
  afterOpponentMove: PositionKey[];
}

/** Omits checkmates and stalemates. */
export function leaves(graph: RepertoireGraph, repertoire: Repertoire): Leaves {
  const found: Leaves = {afterMyMove: [], afterOpponentMove: []};
  for (const key of graph.incoming.keys()) {
    const status = coverage(graph, key, repertoire);
    if (status === 'end') found.afterMyMove.push(key);
    if (status === 'hole') found.afterOpponentMove.push(key);
  }
  return found;
}

/**
 * Positions before the repertoire first offers a choice, such as 1. e4 in a
 * Sicilian repertoire. They only lead to its subject, so other moves there are
 * outside it. Empty if it never offers a choice, since the subject is unclear.
 */
export function leadIn(
  graph: RepertoireGraph,
  repertoire: Repertoire
): Set<PositionKey> {
  const found = new Set<PositionKey>();
  for (const [root, repertoires] of graph.roots) {
    if (!repertoires.has(repertoire.id)) continue;
    const path = new Set<PositionKey>();
    let key = root;
    let moves = movesFrom(graph, key, repertoire);
    while (moves.length === 1 && !path.has(key)) {
      path.add(key);
      key = moves[0].to;
      moves = movesFrom(graph, key, repertoire);
    }
    if (moves.length > 1) for (const k of path) found.add(k);
  }
  return found;
}

/** The last move of a shortest line to each position; undefined at starting positions. */
export type ShortestLines = ReadonlyMap<PositionKey, MoveEdge | undefined>;

/** Lines begin at the initial position where possible. */
export function shortestLines(
  graph: RepertoireGraph,
  repertoire: Repertoire
): ShortestLines {
  const last = new Map<PositionKey, MoveEdge | undefined>();
  for (const [root, repertoires] of graph.roots) {
    if (last.has(root) || !repertoires.has(repertoire.id)) continue;
    last.set(root, undefined);
    // Grows during the loop.
    const queue = [root];
    for (const key of queue) {
      for (const edge of movesFrom(graph, key, repertoire)) {
        if (last.has(edge.to)) continue;
        last.set(edge.to, edge);
        queue.push(edge.to);
      }
    }
  }
  return last;
}

export function lineTo(lines: ShortestLines, key: PositionKey): MoveEdge[] {
  const line: MoveEdge[] = [];
  for (let edge = lines.get(key); edge; edge = lines.get(edge.from))
    line.push(edge);
  return line.reverse();
}

/** Moves that close a cycle. Which one is marked depends on root order. */
export function backEdges(
  graph: RepertoireGraph,
  repertoire?: Repertoire
): Set<MoveEdge> {
  const found = new Set<MoveEdge>();
  const state = new Map<PositionKey, 'on path' | 'done'>();
  for (const [root, repertoires] of graph.roots) {
    if (state.has(root) || (repertoire && !repertoires.has(repertoire.id)))
      continue;
    state.set(root, 'on path');
    const path = [
      {key: root, moves: movesFrom(graph, root, repertoire).values()},
    ];
    while (path.length) {
      const {key, moves} = path[path.length - 1];
      const {value: edge, done} = moves.next();
      if (done) {
        state.set(key, 'done');
        path.pop();
      } else if (state.get(edge.to) === 'on path') {
        found.add(edge);
      } else if (!state.has(edge.to)) {
        state.set(edge.to, 'on path');
        path.push({
          key: edge.to,
          moves: movesFrom(graph, edge.to, repertoire).values(),
        });
      }
    }
  }
  return found;
}

/** Includes `start`. */
export function reachableFrom(
  graph: RepertoireGraph,
  start: PositionKey,
  repertoire?: Repertoire
): Set<PositionKey> {
  // Sets iterate over entries added during the loop.
  const seen = new Set<PositionKey>([start]);
  for (const key of seen) {
    for (const edge of movesFrom(graph, key, repertoire)) seen.add(edge.to);
  }
  return seen;
}
