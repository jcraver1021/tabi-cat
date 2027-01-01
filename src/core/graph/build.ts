import {INITIAL_KEY} from '../position.ts';
import type {MoveEdge, PositionKey, RepertoireFile} from '../types.ts';

/** May contain cycles. Rebuilt on import, never edited. */
export interface RepertoireGraph {
  positions: ReadonlySet<PositionKey>;
  edges: readonly MoveEdge[];
  outgoing: ReadonlyMap<PositionKey, readonly MoveEdge[]>;
  incoming: ReadonlyMap<PositionKey, readonly MoveEdge[]>;
  /** Start positions and the repertoires using them, initial position first. */
  roots: ReadonlyMap<PositionKey, ReadonlySet<string>>;
}

export function buildGraph(files: Iterable<RepertoireFile>): RepertoireGraph {
  const positions = new Set<PositionKey>();
  const edges = new Map<string, MoveEdge>();
  const outgoing = new Map<PositionKey, MoveEdge[]>();
  const incoming = new Map<PositionKey, MoveEdge[]>();
  const roots = new Map<PositionKey, Set<string>>();

  for (const {repertoireId, fileId, games, moves} of files) {
    for (const {start} of games) {
      positions.add(start);
      getOrCreate(roots, start, () => new Set<string>()).add(repertoireId);
    }
    for (const {from, to, uci, san, game, comments, nags} of moves) {
      const id = `${from} ${uci}`;
      let edge = edges.get(id);
      if (!edge) {
        edge = {from, to, uci, san, sources: []};
        edges.set(id, edge);
        positions.add(to);
        getOrCreate(outgoing, from, () => []).push(edge);
        getOrCreate(incoming, to, () => []).push(edge);
      }
      edge.sources.push({repertoireId, fileId, game, comments, nags});
    }
  }

  const initial = roots.get(INITIAL_KEY);
  return {
    positions,
    edges: [...edges.values()],
    outgoing,
    incoming,
    roots: initial ? new Map([[INITIAL_KEY, initial], ...roots]) : roots,
  };
}

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}
