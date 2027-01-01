import {useState} from 'react';
import {
  notesAt,
  patternsAt,
  type Note,
  type NoteKind,
  type NoteTarget,
  type PositionKey,
  type StructurePattern,
} from '../core/index.ts';
import {useApp} from './store.ts';

const KINDS: Record<NoteKind, string> = {
  plan: 'Plan',
  fact: 'Fact',
  warning: 'Warning',
};

interface Props {
  position: PositionKey;
  /** Opens the structure editor; a new structure if none is given. */
  onEditStructure?: (pattern?: StructurePattern) => void;
}

/** Notes on a position and its pawn structures, with a form to add more. */
export function PositionNotes({position, onEditStructure}: Props) {
  const notebook = useApp(s => s.notebook);
  const structures = patternsAt(notebook, position);

  return (
    <section>
      <h2>Notes</h2>
      <NoteList notes={notesAt(notebook, position)} structures={structures} />
      <NoteForm
        key={position}
        targets={[
          {label: 'This position', target: {type: 'position', key: position}},
          ...structures.map(({id, name}) => ({
            label: name,
            target: {type: 'structure', patternId: id} as const,
          })),
        ]}
      />
      {onEditStructure && (
        <>
          <h3>Pawn structures here</h3>
          <div className="toolbar">
            {structures.map(pattern => (
              <button
                key={pattern.id}
                title="Edit this structure"
                onClick={() => onEditStructure(pattern)}
              >
                {pattern.name}
              </button>
            ))}
            <button onClick={() => onEditStructure()}>New structure…</button>
          </div>
        </>
      )}
    </section>
  );
}

interface NoteListProps {
  notes: readonly Note[];
  /** Names the structure each note belongs to. */
  structures?: readonly StructurePattern[];
}

export function NoteList({notes, structures = []}: NoteListProps) {
  const removeNote = useApp(s => s.removeNote);
  const [editing, setEditing] = useState<string>();

  return (
    <ul className="notes">
      {notes.map(note => {
        const {id, kind, text, target} = note;
        const structure =
          target.type === 'structure' &&
          structures.find(s => s.id === target.patternId);
        if (id === editing)
          return (
            <li key={id}>
              <NoteForm note={note} onDone={() => setEditing(undefined)} />
            </li>
          );
        return (
          <li key={id}>
            <span className={`tag ${kind}`}>{KINDS[kind]}</span>{' '}
            {structure && <span className="count">{structure.name}</span>}
            <p className="note-text">{text}</p>
            <button onClick={() => setEditing(id)}>Edit</button>{' '}
            <button
              onClick={() => {
                if (confirm('Delete this note?')) removeNote(id);
              }}
            >
              Delete
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface NoteFormProps {
  /** Edits this note instead of adding one. */
  note?: Note;
  /** What a new note can be attached to; the first is the default. */
  targets?: readonly {label: string; target: NoteTarget}[];
  onDone?: () => void;
}

export function NoteForm({note, targets = [], onDone}: NoteFormProps) {
  const saveNote = useApp(s => s.saveNote);
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? 'plan');
  const [text, setText] = useState(note?.text ?? '');
  const [index, setIndex] = useState(0);
  const target = note?.target ?? (targets[index] ?? targets[0]).target;

  return (
    <form
      className="note-form"
      onSubmit={e => {
        e.preventDefault();
        if (!text.trim()) return;
        saveNote({
          id: note?.id ?? crypto.randomUUID(),
          target,
          kind,
          text: text.trim(),
        });
        if (!note) setText('');
        onDone?.();
      }}
    >
      <textarea
        aria-label="Note"
        placeholder="Add a plan, fact or warning"
        rows={3}
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <div className="toolbar">
        <select
          aria-label="Kind of note"
          value={kind}
          onChange={e => setKind(e.target.value as NoteKind)}
        >
          {(Object.keys(KINDS) as NoteKind[]).map(k => (
            <option key={k} value={k}>
              {KINDS[k]}
            </option>
          ))}
        </select>
        {targets.length > 1 && (
          <select
            aria-label="Applies to"
            value={index}
            onChange={e => setIndex(Number(e.target.value))}
          >
            {targets.map(({label}, i) => (
              <option key={i} value={i}>
                {label}
              </option>
            ))}
          </select>
        )}
        <button disabled={!text.trim()}>{note ? 'Save' : 'Add note'}</button>
        {onDone && (
          <button type="button" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
