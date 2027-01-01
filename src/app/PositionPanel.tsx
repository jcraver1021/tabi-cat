import {useMemo} from 'react';
import {
  coverage,
  cutShort,
  examplesAt,
  missingMoves,
  movesFrom,
  movesInto,
  sideToMove,
  type Coverage,
  type MoveEdge,
  type PlayedMove,
  type PositionKey,
  type Repertoire,
  type Workspace,
} from '../core/index.ts';
import {commentTexts, nagText} from './format.ts';
import {useApp} from './store.ts';

const STATUS: Record<Coverage, string> = {
  prepared: 'Prepared',
  hole: 'Hole: no reply prepared',
  end: 'Preparation ends here',
  over: 'Game over',
  outside: 'Not in this repertoire',
};

const own = (edge: MoveEdge, {id}: Repertoire) =>
  edge.sources.filter(s => s.repertoireId === id);

interface Props {
  workspace: Workspace;
  repertoire: Repertoire;
  position: PositionKey;
}

export function PositionPanel({workspace, repertoire, position}: Props) {
  const {graph} = workspace;
  const problems = useMemo(
    () => cutShort(workspace, repertoire),
    [workspace, repertoire]
  );
  const missing = useMemo(
    () => missingMoves(workspace, position, repertoire),
    [workspace, position, repertoire]
  );
  const status = coverage(graph, position, repertoire);
  const myTurn = sideToMove(position) === repertoire.side;
  const moves = movesFrom(graph, position, repertoire);
  const comments = commentTexts([
    ...workspace.repertoireFiles
      .filter(f => f.repertoireId === repertoire.id)
      .flatMap(f =>
        f.games.filter(g => g.start === position).flatMap(g => g.comments)
      ),
    ...movesInto(graph, position, repertoire).flatMap(e =>
      own(e, repertoire).flatMap(s => s.comments)
    ),
  ]);
  const seen = missing.unaccounted.filter(m => m.games);
  const unseen = missing.unaccounted.filter(m => !m.games);

  return (
    <section>
      <h2 className={`status ${status}`}>{STATUS[status]}</h2>
      {problems.get(position)?.map((issue, i) => (
        <p key={i} className="problem">
          Import problem in {issue.fileId}, game {issue.game}: {issue.message}
        </p>
      ))}
      {comments.map(text => (
        <p key={text} className="comment">
          {text}
        </p>
      ))}

      {moves.length > 0 && (
        <>
          <h3>{myTurn ? 'My move' : 'Prepared for'}</h3>
          <ul className="moves">
            {moves.map(edge => {
              const sources = own(edge, repertoire);
              const next = coverage(graph, edge.to, repertoire);
              return (
                <li key={edge.uci}>
                  <MoveButton
                    move={edge}
                    nags={[...new Set(sources.flatMap(s => s.nags))]}
                  />
                  <Games count={examplesAt(workspace, edge.to).length} />
                  {next === 'hole' && <span className="tag hole">hole</span>}
                  {next === 'end' && <span className="tag end">ends</span>}
                  <span className="snippet">
                    {commentTexts(sources.flatMap(s => s.comments)).join(' ')}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {missing.transposing.length > 0 && (
        <>
          <h3>Prepared by transposition</h3>
          <MoveList moves={missing.transposing} />
        </>
      )}

      {missing.unaccounted.length > 0 && (
        <>
          <h3>Not prepared for</h3>
          <ul className="moves">
            {seen.map(move => (
              <li key={move.uci}>
                <MoveButton move={move} />
                <Games count={move.games} />
              </li>
            ))}
          </ul>
          {unseen.length > 0 && (
            <details>
              <summary>
                {unseen.length} legal moves not in example games
              </summary>
              <MoveList moves={unseen} />
            </details>
          )}
        </>
      )}
    </section>
  );
}

function MoveButton({move, nags = []}: {move: PlayedMove; nags?: number[]}) {
  const play = useApp(s => s.play);
  return (
    <button className="move" onClick={() => play(move)}>
      {move.san}
      {nagText(nags)}
    </button>
  );
}

function MoveList({moves}: {moves: readonly PlayedMove[]}) {
  return (
    <p>
      {moves.map(move => (
        <span key={move.uci}>
          <MoveButton move={move} />{' '}
        </span>
      ))}
    </p>
  );
}

export function Games({count}: {count: number}) {
  return (
    count > 0 && (
      <span className="count">{count === 1 ? '1 game' : `${count} games`}</span>
    )
  );
}
