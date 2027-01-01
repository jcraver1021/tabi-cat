import {useMemo, useState} from 'react';
import {
  INITIAL_KEY,
  lineTo,
  matchesPattern,
  notesOn,
  readBackup,
  shortestLines,
  writeBackup,
  type PositionKey,
  type Repertoire,
  type ShortestLines,
  type StructurePattern,
  type Workspace,
} from '../core/index.ts';
import {lineText} from './format.ts';
import {NoteList} from './PositionNotes.tsx';
import {useApp} from './store.ts';

const SHOWN = 8;

interface Props {
  workspace: Workspace;
  repertoire?: Repertoire;
  onExplore: () => void;
}

/** Every structure and note. */
export function NotesPage({workspace, repertoire, onExplore}: Props) {
  const {notebook, openLine} = useApp();
  const lines = useMemo(
    (): ShortestLines =>
      repertoire ? shortestLines(workspace.graph, repertoire) : new Map(),
    [workspace, repertoire]
  );
  const positions = new Set(
    [...notebook.notes.values()].flatMap(({target}) =>
      target.type === 'position' ? target.key : []
    )
  );

  const position = (key: PositionKey) => {
    const line = lineTo(lines, key);
    return (
      <button
        disabled={!repertoire}
        onClick={() => {
          openLine(line[0]?.from ?? key, line);
          onExplore();
        }}
      >
        {line.length || key === INITIAL_KEY
          ? lineText(line[0]?.from ?? key, line, 10)
          : 'Position outside this repertoire'}
      </button>
    );
  };

  return (
    <main className="page">
      <Backup />
      <section>
        <h2>Pawn structures</h2>
        {!notebook.patterns.size && (
          <p className="help">
            To add one, find a position with it in Explore and choose New
            structure.
          </p>
        )}
        {[...notebook.patterns.values()].map(pattern => (
          <Structure
            key={pattern.id}
            pattern={pattern}
            lines={lines}
            position={position}
          />
        ))}
      </section>
      <section>
        <h2>Notes on positions</h2>
        {!positions.size && <p className="help">None yet.</p>}
        {[...positions].map(key => (
          <div key={key}>
            {position(key)}
            <NoteList
              notes={[...notebook.notes.values()].filter(
                ({target}) => target.type === 'position' && target.key === key
              )}
            />
          </div>
        ))}
      </section>
    </main>
  );
}

interface StructureProps {
  pattern: StructurePattern;
  lines: ShortestLines;
  position: (key: PositionKey) => React.ReactNode;
}

function Structure({pattern, lines, position}: StructureProps) {
  const notebook = useApp(s => s.notebook);
  const {found, first} = useMemo(() => {
    const found = [...lines.keys()].filter(k => matchesPattern(k, pattern));
    const all = new Set(found);
    // Where the structure arises, not every position after it.
    const first = found.filter(k => {
      const last = lines.get(k);
      return !last || !all.has(last.from);
    });
    return {found, first};
  }, [pattern, lines]);

  return (
    <div>
      <h3>
        {pattern.name}{' '}
        <span className="count">
          positions in this repertoire: {found.length}
        </span>
      </h3>
      <ul>
        {first.slice(0, SHOWN).map(key => (
          <li key={key}>after {position(key)}</li>
        ))}
      </ul>
      {first.length > SHOWN && (
        <p className="help">and {first.length - SHOWN} other lines</p>
      )}
      <NoteList notes={notesOn(notebook, pattern.id)} />
    </div>
  );
}

function Backup() {
  const {workspace, notebook, restoreBackup} = useApp();
  const [message, setMessage] = useState<string>();

  return (
    <section>
      <h2>Backup</h2>
      <p className="help">
        Notes exist only in this browser. A backup holds your notes, structures,
        repertoires and games.
      </p>
      <div className="toolbar">
        <button
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob([writeBackup(workspace, notebook)], {
                type: 'application/json',
              })
            );
            const link = document.createElement('a');
            link.href = url;
            link.download = `tabi-cat-${new Date().toLocaleDateString('sv')}.json`;
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          Save a backup
        </button>
        <label className="button">
          Restore a backup
          <input
            type="file"
            accept=".json"
            onChange={async e => {
              const input = e.target;
              const file = input.files?.[0];
              if (!file) return;
              const backup = readBackup(await file.text());
              input.value = '';
              if (!backup.ok) {
                setMessage(`Not restored: ${backup.error}.`);
                return;
              }
              if (
                !confirm(
                  'Restore this backup? Nothing is removed, but older versions of the same notes and files are replaced.'
                )
              )
                return;
              await restoreBackup(backup.value);
              setMessage(
                useApp.getState().error
                  ? undefined
                  : `Restored. Notes in the backup: ${backup.value.notes.length}`
              );
            }}
          />
        </label>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
