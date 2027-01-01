import {Chessground} from 'chessground';
import type {Api} from 'chessground/api';
import type {Key} from 'chessground/types';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  isCheck,
  legalMoves,
  sideToMove,
  type PlayedMove,
  type PositionKey,
  type Side,
} from '../core/index.ts';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';

const squares = (uci: string) =>
  [uci.slice(0, 2), uci.slice(2, 4)] as [Key, Key];

interface Props {
  position: PositionKey;
  orientation: Side;
  lastMove?: PlayedMove;
  arrows: readonly PlayedMove[];
  onMove: (move: PlayedMove) => void;
}

export function Board({
  position,
  orientation,
  lastMove,
  arrows,
  onMove,
}: Props) {
  const element = useRef<HTMLDivElement>(null);
  const api = useRef<Api>(null);
  const [promotions, setPromotions] = useState<PlayedMove[]>([]);
  const moves = useMemo(() => legalMoves(position), [position]);

  useEffect(() => {
    const board = Chessground(element.current!);
    api.current = board;
    return () => board.destroy();
  }, []);

  // Runs on every render, which also takes back an unfinished promotion.
  useEffect(() => {
    const dests = new Map<Key, Key[]>();
    for (const {uci} of moves) {
      const [from, to] = squares(uci);
      dests.set(from, [...(dests.get(from) ?? []), to]);
    }
    const turn = sideToMove(position);
    api.current!.set({
      fen: position,
      orientation,
      turnColor: turn,
      check: isCheck(position),
      lastMove: lastMove && squares(lastMove.uci),
      movable: {
        free: false,
        color: turn,
        dests,
        rookCastle: false,
        events: {
          after(from, to) {
            const played = moves.filter(m => m.uci.startsWith(from + to));
            if (played.length === 1) onMove(played[0]);
            else setPromotions(played);
          },
        },
      },
      premovable: {enabled: false},
      drawable: {
        autoShapes: arrows.map(({uci}) => {
          const [orig, dest] = squares(uci);
          return {orig, dest, brush: 'green'};
        }),
      },
    });
  });

  const pending = promotions[0]?.from === position ? promotions : [];
  return (
    <div className="board">
      <div ref={element} />
      {pending.length > 0 && (
        <div className="promotion" role="group" aria-label="Promote to">
          {pending.map(move => (
            <button
              key={move.uci}
              onClick={() => {
                setPromotions([]);
                onMove(move);
              }}
            >
              {move.san}
            </button>
          ))}
          <button onClick={() => setPromotions([])}>Cancel</button>
        </div>
      )}
    </div>
  );
}
