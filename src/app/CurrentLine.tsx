import {useEffect} from 'react';
import {moveNumber} from './format.ts';
import {useApp} from './store.ts';

export function CurrentLine({onFlip}: {onFlip: () => void}) {
  const {start, line, ply, goTo} = useApp();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if ((event.target as Element).closest('input, select, textarea')) return;
      const target = {
        ArrowLeft: ply - 1,
        ArrowRight: ply + 1,
        Home: 0,
        End: line.length,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      goTo(target);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [line, ply, goTo]);

  return (
    <>
      <div className="toolbar">
        <button
          onClick={() => goTo(0)}
          disabled={!ply}
          aria-label="First position"
        >
          ⏮
        </button>
        <button
          onClick={() => goTo(ply - 1)}
          disabled={!ply}
          aria-label="Previous move"
        >
          ◀
        </button>
        <button
          onClick={() => goTo(ply + 1)}
          disabled={ply === line.length}
          aria-label="Next move"
        >
          ▶
        </button>
        <button
          onClick={() => goTo(line.length)}
          disabled={ply === line.length}
          aria-label="Last position"
        >
          ⏭
        </button>
        <button onClick={onFlip}>Flip</button>
      </div>
      <p className="line">
        {line.map((move, i) => (
          <span key={i}>
            {moveNumber(start, i, i === 0)}
            <button
              className="move"
              aria-current={i + 1 === ply}
              onClick={() => goTo(i + 1)}
            >
              {move.san}
            </button>{' '}
          </span>
        ))}
      </p>
    </>
  );
}
