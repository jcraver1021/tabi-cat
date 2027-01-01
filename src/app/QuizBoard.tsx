import {Chessground} from 'chessground';
import type {Api} from 'chessground/api';
import {useEffect, useRef} from 'react';
import type {
  BoardMode,
  PlayedMove,
  PositionKey,
  Side,
  Square,
} from '../core/index.ts';
import {moveSquares} from './format.ts';

const FILES = [...'abcdefgh'];
const RANKS = [...'12345678'];

export type Mark =
  'chosen' | 'right' | 'missed' | 'wrong' | 'no-white' | 'no-black' | 'no-pawn';

interface Props {
  position: PositionKey;
  orientation: Side;
  lastMove?: PlayedMove;
  mode: BoardMode;
  marks: ReadonlyMap<string, Mark>;
  /** Without it, squares cannot be clicked. */
  onSquare?: (square: Square) => void;
}

export function QuizBoard({
  position,
  orientation,
  lastMove,
  mode,
  marks,
  onSquare,
}: Props) {
  const element = useRef<HTMLDivElement>(null);
  const api = useRef<Api>(null);

  useEffect(() => {
    const board = Chessground(element.current!, {
      viewOnly: true,
      animation: {enabled: false},
    });
    api.current = board;
    return () => board.destroy();
  }, []);

  useEffect(() => {
    const hidden = mode === 'hidden';
    api.current!.set({
      fen: hidden ? '8/8/8/8/8/8/8/8' : position,
      orientation,
      lastMove: hidden || !lastMove ? undefined : moveSquares(lastMove.uci),
    });
  }, [position, orientation, lastMove, mode]);

  const ranks = orientation === 'white' ? RANKS.toReversed() : RANKS;
  const files = orientation === 'white' ? FILES : FILES.toReversed();
  return (
    <div className={mode === 'visible' ? 'board' : 'board uncolored'}>
      <div ref={element} />
      <div className="squares">
        {ranks.flatMap(rank =>
          files.map(file => {
            const square = (file + rank) as Square;
            const mark = marks.get(square);
            return (
              <button
                key={square}
                type="button"
                className={mark}
                disabled={!onSquare}
                aria-label={mark ? `${square}, ${mark}` : square}
                aria-pressed={mark === 'chosen'}
                onClick={() => onSquare?.(square)}
              />
            );
          })
        )}
      </div>
    </div>
  );
}
