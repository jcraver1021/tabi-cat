import {useState} from 'react';
import type {
  ImportedFile,
  ImportIssue,
  Repertoire,
  Side,
} from '../core/index.ts';
import {decodePgn} from './format.ts';
import {useApp} from './store.ts';

export function Files() {
  const {
    workspace,
    reports,
    switchedToBlack,
    saveRepertoire,
    removeRepertoire,
  } = useApp();
  const repertoires = [...workspace.repertoires.values()];

  return (
    <main className="files">
      {reports.length > 0 && (
        <section role="status">
          <h2>Last import</h2>
          {switchedToBlack && (
            <p>Side set to Black, as in the Lichess study.</p>
          )}
          <ul>
            {reports.map((r, i) => (
              <li key={i}>
                {r.fileId}:{' '}
                {r.outcome === 'rejected'
                  ? 'not imported; nothing playable'
                  : r.outcome}
                <Issues issues={r.issues} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {repertoires.map(repertoire => (
        <section key={repertoire.id}>
          <div className="toolbar">
            <input
              aria-label="Repertoire name"
              defaultValue={repertoire.name}
              onBlur={e => {
                const name = e.target.value.trim();
                if (!name) e.target.value = repertoire.name;
                else if (name !== repertoire.name)
                  saveRepertoire({...repertoire, name});
              }}
            />
            <SideSelect
              value={repertoire.side}
              onChange={side => saveRepertoire({...repertoire, side})}
            />
            <AddFiles repertoire={repertoire} />
            <button
              onClick={() => {
                if (
                  confirm(`Remove "${repertoire.name}" and its imported files?`)
                )
                  removeRepertoire(repertoire.id);
              }}
            >
              Remove
            </button>
          </div>
          <FileList
            files={workspace.repertoireFiles.filter(
              f => f.repertoireId === repertoire.id
            )}
            repertoireId={repertoire.id}
          />
        </section>
      ))}

      <NewRepertoire />

      <section>
        <div className="toolbar">
          <h2>Example games</h2>
          <AddFiles />
        </div>
        <FileList files={workspace.exampleFiles} />
      </section>
    </main>
  );
}

function NewRepertoire() {
  const saveRepertoire = useApp(s => s.saveRepertoire);
  const [name, setName] = useState('');
  const [side, setSide] = useState<Side>('white');
  return (
    <form
      className="toolbar"
      onSubmit={e => {
        e.preventDefault();
        saveRepertoire({id: crypto.randomUUID(), name: name.trim(), side});
        setName('');
      }}
    >
      <h2>New repertoire</h2>
      <input
        aria-label="Name"
        placeholder="Name"
        required
        pattern=".*\S.*"
        value={name}
        onChange={e => setName(e.target.value)}
      />
      <SideSelect value={side} onChange={setSide} />
      <button>Create</button>
    </form>
  );
}

function SideSelect({
  value,
  onChange,
}: {
  value: Side;
  onChange: (side: Side) => void;
}) {
  return (
    <select
      aria-label="Side"
      value={value}
      onChange={e => onChange(e.target.value as Side)}
    >
      <option value="white">White</option>
      <option value="black">Black</option>
    </select>
  );
}

function AddFiles({repertoire}: {repertoire?: Repertoire}) {
  const importFiles = useApp(s => s.importFiles);
  return (
    <label className="button">
      Add PGN files
      <input
        type="file"
        accept=".pgn"
        multiple
        onChange={async e => {
          const input = e.target;
          const files = await Promise.all(
            Array.from(input.files ?? [], async f => ({
              fileId: f.name,
              pgn: decodePgn(await f.arrayBuffer()),
            }))
          );
          // Lets the same file be chosen again.
          input.value = '';
          await importFiles(files, repertoire?.id);
        }}
      />
    </label>
  );
}

function FileList({
  files,
  repertoireId,
}: {
  files: readonly (ImportedFile & {games: unknown[]})[];
  repertoireId?: string;
}) {
  const removeFile = useApp(s => s.removeFile);
  if (!files.length) return <p className="help">No files yet.</p>;
  return (
    <ul>
      {files.map(file => (
        <li key={file.fileId}>
          {file.fileId}{' '}
          <span className="count">
            {file.games.length === 1 ? '1 game' : `${file.games.length} games`}
          </span>{' '}
          <button
            onClick={() => removeFile(file.fileId, repertoireId)}
            aria-label={`Remove ${file.fileId}`}
          >
            Remove
          </button>
          <Issues issues={file.issues} />
        </li>
      ))}
    </ul>
  );
}

function Issues({issues}: {issues: readonly ImportIssue[]}) {
  if (!issues.length) return null;
  return (
    <details>
      <summary>
        {issues.length === 1 ? '1 problem' : `${issues.length} problems`}
      </summary>
      <ul>
        {issues.map((issue, i) => (
          <li
            key={i}
            className={issue.severity === 'error' ? 'problem' : undefined}
          >
            {issue.game !== undefined && `Game ${issue.game}, `}line{' '}
            {issue.line}: {issue.message}
          </li>
        ))}
      </ul>
    </details>
  );
}
