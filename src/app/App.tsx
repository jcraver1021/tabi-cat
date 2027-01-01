import {useEffect, useState} from 'react';
import {
  looksBlack,
  movesFrom,
  type Repertoire,
  type StructurePattern,
} from '../core/index.ts';
import {Board} from './Board.tsx';
import {CurrentLine} from './CurrentLine.tsx';
import {ExampleGames} from './ExampleGames.tsx';
import {Files} from './Files.tsx';
import {Frontier} from './Frontier.tsx';
import {NotesPage} from './NotesPage.tsx';
import {PositionNotes} from './PositionNotes.tsx';
import {PositionPanel} from './PositionPanel.tsx';
import {currentKey, currentRepertoire, useApp} from './store.ts';
import {StructureEditor} from './StructureEditor.tsx';
import {Survey} from './Survey.tsx';
import './app.css';

const VIEWS = {
  explore: 'Explore',
  survey: 'Survey',
  notes: 'Notes',
  files: 'Files',
};
type View = keyof typeof VIEWS;

export function App() {
  const {loading, error, workspace, selectRepertoire, saveRepertoire, load} =
    useApp();
  const repertoire = useApp(currentRepertoire);
  const [view, setView] = useState<View>('explore');

  useEffect(() => {
    load().then(() => {
      if (!useApp.getState().workspace.repertoireFiles.length) setView('files');
    });
  }, [load]);

  if (loading) return <p className="help">Loading…</p>;
  // Notes stay reachable, so a backup can be restored into an empty browser.
  const shown = repertoire || view === 'notes' ? view : 'files';
  return (
    <>
      <header className="toolbar">
        <h1>tabi-cat</h1>
        {repertoire && (
          <>
            <select
              aria-label="Repertoire"
              value={repertoire.id}
              onChange={e => selectRepertoire(e.target.value)}
            >
              {[...workspace.repertoires.values()].map(r => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.side})
                </option>
              ))}
            </select>
          </>
        )}
        {(Object.keys(VIEWS) as View[]).map(v => (
          <button
            key={v}
            aria-pressed={v === shown}
            disabled={!repertoire && (v === 'explore' || v === 'survey')}
            onClick={() => setView(v)}
          >
            {VIEWS[v]}
          </button>
        ))}
      </header>
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      {repertoire && looksBlack(workspace, repertoire) && (
        <p role="status" className="toolbar hint">
          This Lichess study was made from Black’s side, but the repertoire is
          set to White.
          <button
            onClick={() => saveRepertoire({...repertoire, side: 'black'})}
          >
            Switch to Black
          </button>
        </p>
      )}
      {repertoire && shown === 'explore' && (
        <Explorer key={repertoire.id} repertoire={repertoire} />
      )}
      {repertoire && shown === 'survey' && (
        <Survey
          key={repertoire.id}
          workspace={workspace}
          repertoire={repertoire}
          onExplore={() => setView('explore')}
        />
      )}
      {shown === 'notes' && (
        <NotesPage
          workspace={workspace}
          repertoire={repertoire}
          onExplore={() => setView('explore')}
        />
      )}
      {shown === 'files' && <Files />}
    </>
  );
}

function Explorer({repertoire}: {repertoire: Repertoire}) {
  const workspace = useApp(s => s.workspace);
  const position = useApp(currentKey);
  const lastMove = useApp(s => s.line[s.ply - 1]);
  const play = useApp(s => s.play);
  const [flipped, setFlipped] = useState(false);
  const [editing, setEditing] = useState<{pattern?: StructurePattern}>();
  const other = repertoire.side === 'white' ? 'black' : 'white';

  if (editing)
    return (
      <StructureEditor
        workspace={workspace}
        repertoire={repertoire}
        position={position}
        pattern={editing.pattern}
        onDone={() => setEditing(undefined)}
      />
    );
  return (
    <main className="explorer">
      <Frontier
        workspace={workspace}
        repertoire={repertoire}
        position={position}
      />
      <section>
        <Board
          position={position}
          orientation={flipped ? other : repertoire.side}
          lastMove={lastMove}
          arrows={movesFrom(workspace.graph, position, repertoire)}
          onMove={play}
        />
        <CurrentLine onFlip={() => setFlipped(!flipped)} />
      </section>
      <div>
        <PositionPanel
          workspace={workspace}
          repertoire={repertoire}
          position={position}
        />
        <PositionNotes
          position={position}
          onEditStructure={pattern => setEditing({pattern})}
        />
        <ExampleGames
          key={repertoire.id}
          workspace={workspace}
          position={position}
        />
      </div>
    </main>
  );
}
