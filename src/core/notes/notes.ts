import type {PositionKey, Side, Square} from '../types.ts';

/** Lists only the pawns that matter; anything else may be on the board. */
export interface StructurePattern {
  id: string;
  name: string;
  whitePawns: readonly Square[];
  blackPawns: readonly Square[];
  /** Pawns that must not be there. */
  absentPawns: readonly {color: Side; square: Square}[];
}

export type NoteKind = 'plan' | 'fact' | 'warning';

export type NoteTarget =
  {type: 'position'; key: PositionKey} | {type: 'structure'; patternId: string};

export interface Note {
  id: string;
  target: NoteTarget;
  kind: NoteKind;
  text: string;
}

/** Immutable. What the user wrote, kept apart from imported files. */
export interface Notebook {
  patterns: ReadonlyMap<string, StructurePattern>;
  notes: ReadonlyMap<string, Note>;
}

export function makeNotebook(
  patterns: Iterable<StructurePattern> = [],
  notes: Iterable<Note> = []
): Notebook {
  return {
    patterns: new Map(Array.from(patterns, p => [p.id, p])),
    notes: new Map(Array.from(notes, n => [n.id, n])),
  };
}

export function savePattern(
  notebook: Notebook,
  pattern: StructurePattern
): Notebook {
  const patterns = new Map(notebook.patterns).set(pattern.id, pattern);
  return {...notebook, patterns};
}

/** Also removes its notes. */
export function removePattern({patterns, notes}: Notebook, id: string) {
  return makeNotebook(
    [...patterns.values()].filter(p => p.id !== id),
    [...notes.values()].filter(
      ({target}) => target.type !== 'structure' || target.patternId !== id
    )
  );
}

export function saveNote(notebook: Notebook, note: Note): Notebook {
  return {...notebook, notes: new Map(notebook.notes).set(note.id, note)};
}

export function removeNote(notebook: Notebook, id: string): Notebook {
  const notes = new Map(notebook.notes);
  notes.delete(id);
  return {...notebook, notes};
}

export function pawnsAt(key: PositionKey): ReadonlyMap<Square, Side> {
  const pawns = new Map<Square, Side>();
  const ranks = key.split(' ')[0].split('/');
  ranks.forEach((rank, i) => {
    let file = 0;
    for (const char of rank) {
      if (char === 'P' || char === 'p') {
        const square = `${'abcdefgh'[file]}${8 - i}` as Square;
        pawns.set(square, char === 'P' ? 'white' : 'black');
      }
      file += Number(char) || 1;
    }
  });
  return pawns;
}

export function matchesPattern(
  key: PositionKey,
  {whitePawns, blackPawns, absentPawns}: StructurePattern
): boolean {
  const pawns = pawnsAt(key);
  return (
    whitePawns.every(s => pawns.get(s) === 'white') &&
    blackPawns.every(s => pawns.get(s) === 'black') &&
    absentPawns.every(({color, square}) => pawns.get(square) !== color)
  );
}

export function patternsAt(
  {patterns}: Notebook,
  key: PositionKey
): StructurePattern[] {
  return [...patterns.values()].filter(p => matchesPattern(key, p));
}

/** Notes on the position itself, then on its structures. */
export function notesAt(notebook: Notebook, key: PositionKey): Note[] {
  const notes = [...notebook.notes.values()];
  return [
    ...notes.filter(
      ({target}) => target.type === 'position' && target.key === key
    ),
    ...patternsAt(notebook, key).flatMap(p => notesOn(notebook, p.id)),
  ];
}

export function notesOn({notes}: Notebook, patternId: string): Note[] {
  return [...notes.values()].filter(
    ({target}) => target.type === 'structure' && target.patternId === patternId
  );
}
