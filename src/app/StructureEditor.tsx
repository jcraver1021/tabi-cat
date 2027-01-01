import {useMemo, useState} from 'react';
import {
  matchesPattern,
  pawnsAt,
  type PositionKey,
  type Repertoire,
  type Side,
  type Square,
  type StructurePattern,
  type Workspace,
} from '../core/index.ts';
import {QuizBoard, type Mark} from './QuizBoard.tsx';
import {useApp} from './store.ts';

/** What a pattern says about a square without a listed pawn. */
const ABSENT = {
  'no-white': ['white'],
  'no-black': ['black'],
  'no-pawn': ['white', 'black'],
} as const satisfies Partial<Record<Mark, readonly Side[]>>;
type Absent = keyof typeof ABSENT;
const CYCLE: (Absent | undefined)[] = [
  undefined,
  'no-white',
  'no-black',
  'no-pawn',
];

function readMarks({
  whitePawns,
  blackPawns,
  absentPawns,
}: StructurePattern): Map<Square, Mark> {
  const marks = new Map<Square, Mark>(
    [...whitePawns, ...blackPawns].map(s => [s, 'chosen'])
  );
  for (const {color, square} of absentPawns) {
    marks.set(
      square,
      marks.has(square)
        ? 'no-pawn'
        : color === 'white'
          ? 'no-white'
          : 'no-black'
    );
  }
  return marks;
}

interface Props {
  workspace: Workspace;
  repertoire: Repertoire;
  /** Must match `pattern`. */
  position: PositionKey;
  pattern?: StructurePattern;
  onDone: () => void;
}

export function StructureEditor({
  workspace,
  repertoire,
  position,
  pattern,
  onDone,
}: Props) {
  const {savePattern, removePattern} = useApp();
  const [name, setName] = useState(pattern?.name ?? '');
  const [marks, setMarks] = useState<ReadonlyMap<Square, Mark>>(() =>
    pattern ? readMarks(pattern) : new Map()
  );
  const pawns = useMemo(() => pawnsAt(position), [position]);

  const draft = useMemo((): StructurePattern => {
    const listed = (side: Side) =>
      [...marks.keys()].filter(
        s => marks.get(s) === 'chosen' && pawns.get(s) === side
      );
    return {
      id: pattern?.id ?? '',
      name: name.trim(),
      whitePawns: listed('white'),
      blackPawns: listed('black'),
      absentPawns: [...marks].flatMap(([square, mark]) =>
        mark in ABSENT
          ? ABSENT[mark as Absent].map(color => ({color, square}))
          : []
      ),
    };
  }, [marks, name, pattern, pawns]);
  const empty = !draft.whitePawns.length && !draft.blackPawns.length;

  const matches = useMemo(() => {
    const own = new Set<PositionKey>();
    for (const {from, to, sources} of workspace.graph.edges) {
      if (sources.some(s => s.repertoireId === repertoire.id))
        own.add(from).add(to);
    }
    return [...own].filter(key => matchesPattern(key, draft)).length;
  }, [workspace, repertoire, draft]);

  const toggle = (square: Square) => {
    const next = new Map(marks);
    const mark = marks.get(square);
    const choices: readonly (Mark | undefined)[] = pawns.has(square)
      ? [undefined, 'chosen']
      : CYCLE;
    const chosen = choices[(choices.indexOf(mark) + 1) % choices.length];
    if (chosen) next.set(square, chosen);
    else next.delete(square);
    setMarks(next);
  };

  return (
    <main className="quiz">
      <section>
        <QuizBoard
          position={position}
          orientation={repertoire.side}
          mode="visible"
          marks={marks}
          onSquare={toggle}
        />
      </section>
      <form
        onSubmit={e => {
          e.preventDefault();
          savePattern({...draft, id: pattern?.id ?? crypto.randomUUID()});
          onDone();
        }}
      >
        <h2>{pattern ? 'Edit structure' : 'New structure'}</h2>
        <p>Click the pawns that matter. The rest are ignored.</p>
        <p className="help">
          Click an empty square to rule out a white pawn there, then a black
          one, then both.
        </p>
        <label>
          Name{' '}
          <input
            required
            pattern=".*\S.*"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <p role="status">
          {empty
            ? 'No pawns chosen yet.'
            : `Positions in this repertoire: ${matches}`}
        </p>
        <div className="toolbar">
          <button disabled={empty}>Save</button>
          <button type="button" onClick={onDone}>
            Cancel
          </button>
          {pattern && (
            <button
              type="button"
              onClick={() => {
                if (!confirm(`Delete "${pattern.name}" and its notes?`)) return;
                removePattern(pattern.id);
                onDone();
              }}
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
