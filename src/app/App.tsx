import {useEffect, useState} from 'react';
import {looksBlack, movesFrom, type Repertoire} from '../core/index.ts';
import {Board} from './Board.tsx';
import {CurrentLine} from './CurrentLine.tsx';
import {ExampleGames} from './ExampleGames.tsx';
import {Files} from './Files.tsx';
import {Frontier} from './Frontier.tsx';
import {PositionPanel} from './PositionPanel.tsx';
import {currentKey, currentRepertoire, useApp} from './store.ts';
import './app.css';

export function App() {
  const {loading, error, workspace, selectRepertoire, saveRepertoire, load} =
    useApp();
  const repertoire = useApp(currentRepertoire);
  const [showFiles, setShowFiles] = useState(false);

  useEffect(() => {
    load().then(() =>
      setShowFiles(!useApp.getState().workspace.repertoireFiles.length)
    );
  }, [load]);

  if (loading) return <p className="help">Loading…</p>;
  const files = showFiles || !repertoire;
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
            <button aria-pressed={!files} onClick={() => setShowFiles(false)}>
              Explore
            </button>
            <button aria-pressed={files} onClick={() => setShowFiles(true)}>
              Files
            </button>
          </>
        )}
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
      {files ? (
        <Files />
      ) : (
        <Explorer key={repertoire.id} repertoire={repertoire} />
      )}
    </>
  );
}

function Explorer({repertoire}: {repertoire: Repertoire}) {
  const workspace = useApp(s => s.workspace);
  const position = useApp(currentKey);
  const lastMove = useApp(s => s.line[s.ply - 1]);
  const play = useApp(s => s.play);
  const [flipped, setFlipped] = useState(false);
  const other = repertoire.side === 'white' ? 'black' : 'white';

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
        <ExampleGames
          key={repertoire.id}
          workspace={workspace}
          position={position}
        />
      </div>
    </main>
  );
}
