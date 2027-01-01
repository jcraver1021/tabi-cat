import {useMemo, useState} from 'react';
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
import {lineText} from './format.ts';
import {Games} from './PositionPanel.tsx';
import {useApp} from './store.ts';

const PAGE = 100;

const KINDS = {
  holes: {label: 'Holes', help: 'The opponent moved and no reply is prepared.'},
  ends: {label: 'Ends', help: 'Preparation stops after my move.'},
  missing: {
    label: 'Missing',
    help: 'Opponent moves from the example games with no reply prepared.',
  },
};
type Kind = keyof typeof KINDS;

interface Entry {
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

interface Props {
  workspace: Workspace;
  repertoire: Repertoire;
  position: PositionKey;
}

export function Frontier({workspace, repertoire, position}: Props) {
  const openLine = useApp(s => s.openLine);
  const [kind, setKind] = useState<Kind>('holes');
  const [below, setBelow] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const all = useMemo(
    () => findEntries(workspace, repertoire),
    [workspace, repertoire]
  );
  const reachable = useMemo(
    () =>
      below ? reachableFrom(workspace.graph, position, repertoire) : undefined,
    [below, workspace, position, repertoire]
  );
  const inScope = (k: Kind) =>
    reachable ? all[k].filter(e => reachable.has(e.from)) : all[k];
  const entries = inScope(kind);

  return (
    <section>
      <h2>Frontier</h2>
      <div className="toolbar">
        {(Object.keys(KINDS) as Kind[]).map(k => (
          <button
            key={k}
            aria-pressed={k === kind}
            onClick={() => {
              setKind(k);
              setShown(PAGE);
            }}
          >
            {KINDS[k].label} {inScope(k).length}
          </button>
        ))}
      </div>
      <p className="help">{KINDS[kind].help}</p>
      <label>
        <input
          type="checkbox"
          checked={below}
          onChange={e => setBelow(e.target.checked)}
        />{' '}
        Only from this position
      </label>
      <ul className="entries">
        {entries.slice(0, shown).map(e => (
          <li key={`${e.from} ${e.line.at(-1)?.uci}`}>
            <button
              title={lineText(e.start, e.line)}
              onClick={() => openLine(e.start, e.line)}
            >
              {lineText(e.start, e.line, 8)}
            </button>
            <Games count={e.games} />
            {e.cutShort && <span className="tag problem">import problem</span>}
          </li>
        ))}
      </ul>
      {entries.length > shown && (
        <button onClick={() => setShown(shown + PAGE)}>
          Show more ({entries.length - shown})
        </button>
      )}
    </section>
  );
}
