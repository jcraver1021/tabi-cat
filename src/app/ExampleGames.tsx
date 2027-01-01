import {useMemo, useState} from 'react';
import {
  examplesAt,
  playUci,
  type ExampleGame,
  type ExampleMove,
  type PlayedMove,
  type PositionKey,
  type Workspace,
} from '../core/index.ts';
import {
  commentTexts,
  gameDetails,
  gameTitle,
  moveNumber,
  nagText,
} from './format.ts';
import {useApp} from './store.ts';

const PAGE = 50;

export function ExampleGames({
  workspace,
  position,
}: {
  workspace: Workspace;
  position: PositionKey;
}) {
  const [openId, setOpenId] = useState<string>();
  const [shown, setShown] = useState(PAGE);
  const matches = examplesAt(workspace, position);
  // Stays open while stepping past the end of the match, such as into a variation.
  const open = useMemo(
    () =>
      workspace.exampleFiles.flatMap(f => f.games).find(g => g.id === openId),
    [workspace, openId]
  );

  return (
    <section>
      <h2>Example games {matches.length}</h2>
      {open && (
        <div className="game">
          <button onClick={() => setOpenId(undefined)}>Close</button>{' '}
          <strong>{gameTitle(open)}</strong> {gameDetails(open)}
          <GameText game={open} position={position} />
        </div>
      )}
      <ul className="entries">
        {matches.slice(0, shown).map(({game, plies}) => {
          const next = game.moves[plies[0]];
          return (
            <li key={game.id}>
              <button onClick={() => setOpenId(game.id)}>
                {gameTitle(game)}
              </button>
              <span className="count">{gameDetails(game)}</span>
              {next && (
                <span className="count">
                  next {playUci(position, next.uci)?.san}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {matches.length > shown && (
        <button onClick={() => setShown(shown + PAGE)}>
          Show more ({matches.length - shown})
        </button>
      )}
    </section>
  );
}

interface Node {
  move: PlayedMove;
  source: ExampleMove;
  variations: Node[][];
}

function readLine(from: PositionKey, moves: readonly ExampleMove[]): Node[] {
  let key = from;
  return moves.map(source => {
    const move = playUci(key, source.uci)!;
    const node = {
      move,
      source,
      variations: source.variations.map(v => readLine(key, v)),
    };
    key = move.to;
    return node;
  });
}

function GameText({
  game,
  position,
}: {
  game: ExampleGame;
  position: PositionKey;
}) {
  const start = game.positions[0];
  const nodes = useMemo(() => readLine(start, game.moves), [game, start]);
  return (
    <div className="game-text">
      {commentTexts(game.comments).map(text => (
        <p key={text} className="comment">
          {text}
        </p>
      ))}
      <Moves start={start} before={[]} nodes={nodes} position={position} />
    </div>
  );
}

interface MovesProps {
  start: PositionKey;
  /** Moves leading to this line. */
  before: readonly PlayedMove[];
  nodes: readonly Node[];
  position: PositionKey;
}

function Moves({start, before, nodes, position}: MovesProps) {
  const openLine = useApp(s => s.openLine);
  const line = [...before, ...nodes.map(n => n.move)];
  return nodes.map(({move, source, variations}, i) => {
    const ply = before.length + i;
    const previous = nodes[i - 1];
    const interrupted =
      !previous ||
      previous.source.comments.length > 0 ||
      previous.variations.length > 0;
    const comments = commentTexts(source.comments);
    return (
      <span key={i}>
        {moveNumber(start, ply, interrupted)}
        <button
          className="move"
          aria-current={move.to === position}
          onClick={() => openLine(start, line, ply + 1)}
        >
          {move.san}
          {nagText(source.nags)}
        </button>{' '}
        {comments.map(text => (
          <span key={text} className="comment">
            {text}{' '}
          </span>
        ))}
        {variations.map((variation, v) => (
          <span key={v} className="variation">
            <Moves
              start={start}
              before={line.slice(0, ply)}
              nodes={variation}
              position={position}
            />
          </span>
        ))}
      </span>
    );
  });
}
