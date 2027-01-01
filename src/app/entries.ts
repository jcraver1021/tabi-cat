import {useMemo} from 'react';
import {
  cutShort,
  examplesAt,
  INITIAL_KEY,
  leaves,
  lineTo,
  reachableFrom,
  shortestLines,
  unaccountedInGames,
  type PlayedMove,
  type PositionKey,
  type Repertoire,
  type Workspace,
} from '../core/index.ts';

export const KINDS = {
  holes: {label: 'Holes', help: 'The opponent moved and no reply is prepared.'},
  ends: {label: 'Ends', help: 'Preparation stops after my move.'},
  missing: {
    label: 'Missing',
    help: 'Opponent moves from the example games with no reply prepared.',
  },
};
export type Kind = keyof typeof KINDS;

export interface Entry {
  position: PositionKey;
  /** In the repertoire; for a missing move, where it is played. */
  from: PositionKey;
  start: PositionKey;
  line: PlayedMove[];
  games: number;
  cutShort: boolean;
}

function findEntries(
  workspace: Workspace,
  repertoire: Repertoire
): Record<Kind, Entry[]> {
  const {graph} = workspace;
  const lines = shortestLines(graph, repertoire);
  const problems = cutShort(workspace, repertoire);
  const entry = (
    from: PositionKey,
    games: number,
    extra: PlayedMove[] = []
  ): Entry => {
    const line = [...lineTo(lines, from), ...extra];
    return {
      position: line.at(-1)?.to ?? from,
      from,
      start: line[0]?.from ?? INITIAL_KEY,
      line,
      games,
      cutShort: !extra.length && problems.has(from),
    };
  };
  const leaf = (keys: PositionKey[]) =>
    keys
      .map(key => entry(key, examplesAt(workspace, key).length))
      .sort((a, b) => b.games - a.games);
  const {afterMyMove, afterOpponentMove} = leaves(graph, repertoire);
  return {
    holes: leaf(afterOpponentMove),
    ends: leaf(afterMyMove),
    missing: unaccountedInGames(workspace, repertoire).map(m =>
      entry(m.from, m.games, [m])
    ),
  };
}

/** With `below`, only entries in that part of the repertoire. */
export function useEntries(
  workspace: Workspace,
  repertoire: Repertoire,
  below?: PositionKey
): Record<Kind, Entry[]> {
  const all = useMemo(
    () => findEntries(workspace, repertoire),
    [workspace, repertoire]
  );
  return useMemo(() => {
    if (below === undefined) return all;
    const reachable = reachableFrom(workspace.graph, below, repertoire);
    const inScope = (entries: Entry[]) =>
      entries.filter(e => reachable.has(e.from));
    return {
      holes: inScope(all.holes),
      ends: inScope(all.ends),
      missing: inScope(all.missing),
    };
  }, [all, below, workspace, repertoire]);
}
