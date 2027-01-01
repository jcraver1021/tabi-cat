import {useState} from 'react';
import type {PositionKey, Repertoire, Workspace} from '../core/index.ts';
import {KINDS, useEntries, type Kind} from './entries.ts';
import {lineText} from './format.ts';
import {Games} from './PositionPanel.tsx';
import {useApp} from './store.ts';

const PAGE = 100;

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

  const all = useEntries(workspace, repertoire, below ? position : undefined);
  const entries = all[kind];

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
            {KINDS[k].label} {all[k].length}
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
