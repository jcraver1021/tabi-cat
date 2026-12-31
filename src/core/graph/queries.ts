/** Without a repertoire, queries cover all repertoires. */

import type { RepertoireGraph } from './build.ts'
import { hasLegalMove, sideToMove } from '../position.ts'
import type { MoveEdge, PositionKey, Repertoire } from '../types.ts'

const inRepertoire = (edge: MoveEdge, repertoire?: Repertoire): boolean =>
  !repertoire || edge.sources.some((s) => s.repertoireId === repertoire.id)

export function movesFrom(graph: RepertoireGraph, key: PositionKey, repertoire?: Repertoire): MoveEdge[] {
  return (graph.outgoing.get(key) ?? []).filter((e) => inRepertoire(e, repertoire))
}

export function movesInto(graph: RepertoireGraph, key: PositionKey, repertoire?: Repertoire): MoveEdge[] {
  return (graph.incoming.get(key) ?? []).filter((e) => inRepertoire(e, repertoire))
}

/** Empty on the player's own turn. */
export function opponentResponses(graph: RepertoireGraph, key: PositionKey, repertoire: Repertoire): MoveEdge[] {
  return sideToMove(key) === repertoire.side ? [] : movesFrom(graph, key, repertoire)
}

export interface Transposition {
  key: PositionKey
  incoming: MoveEdge[]
}

/** Includes positions reached again by repetition. */
export function transpositions(graph: RepertoireGraph, repertoire?: Repertoire): Transposition[] {
  const found: Transposition[] = []
  for (const key of graph.incoming.keys()) {
    const incoming = movesInto(graph, key, repertoire)
    if (incoming.length > 1) found.push({ key, incoming })
  }
  return found
}

export interface Leaves {
  afterMyMove: PositionKey[]
  afterOpponentMove: PositionKey[]
}

/** Omits checkmates and stalemates. */
export function leaves(graph: RepertoireGraph, repertoire: Repertoire): Leaves {
  const found: Leaves = { afterMyMove: [], afterOpponentMove: [] }
  for (const key of graph.incoming.keys()) {
    if (!movesInto(graph, key, repertoire).length || movesFrom(graph, key, repertoire).length) continue
    if (!hasLegalMove(key)) continue
    found[sideToMove(key) === repertoire.side ? 'afterOpponentMove' : 'afterMyMove'].push(key)
  }
  return found
}

/** Moves that close a cycle. Which one is marked depends on root order. */
export function backEdges(graph: RepertoireGraph, repertoire?: Repertoire): Set<MoveEdge> {
  const found = new Set<MoveEdge>()
  const state = new Map<PositionKey, 'on path' | 'done'>()
  for (const [root, repertoires] of graph.roots) {
    if (state.has(root) || (repertoire && !repertoires.has(repertoire.id))) continue
    state.set(root, 'on path')
    const path = [{ key: root, moves: movesFrom(graph, root, repertoire).values() }]
    while (path.length) {
      const { key, moves } = path[path.length - 1]
      const { value: edge, done } = moves.next()
      if (done) {
        state.set(key, 'done')
        path.pop()
      } else if (state.get(edge.to) === 'on path') {
        found.add(edge)
      } else if (!state.has(edge.to)) {
        state.set(edge.to, 'on path')
        path.push({ key: edge.to, moves: movesFrom(graph, edge.to, repertoire).values() })
      }
    }
  }
  return found
}

/** Includes `start`. */
export function reachableFrom(graph: RepertoireGraph, start: PositionKey, repertoire?: Repertoire): Set<PositionKey> {
  // Sets iterate over entries added during the loop.
  const seen = new Set<PositionKey>([start])
  for (const key of seen) {
    for (const edge of movesFrom(graph, key, repertoire)) seen.add(edge.to)
  }
  return seen
}
