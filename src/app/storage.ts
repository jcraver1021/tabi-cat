import Dexie, {type Table} from 'dexie';
import type {
  Backup,
  ExampleInput,
  Note,
  Repertoire,
  RepertoireInput,
  StructurePattern,
} from '../core/index.ts';

/** Keeps the order in which rows were first added. */
type Ordered<T> = T & {order: number};

/** Only what the user supplied is stored; everything else is derived on load. */
export function openStorage(name = 'tabi-cat') {
  const db = new Dexie(name) as Dexie & {
    repertoires: Table<Ordered<Repertoire>, string>;
    repertoireFiles: Table<Ordered<RepertoireInput>, [string, string]>;
    exampleFiles: Table<Ordered<ExampleInput>, string>;
    patterns: Table<Ordered<StructurePattern>, string>;
    notes: Table<Ordered<Note>, string>;
  };
  db.version(1).stores({
    repertoires: 'id, order',
    repertoireFiles: '[repertoireId+fileId], repertoireId, order',
    exampleFiles: 'fileId, order',
  });
  db.version(2).stores({patterns: 'id, order', notes: 'id, order'});

  const put = <T, K>(
    table: Table<Ordered<T>, K>,
    key: NoInfer<K>,
    row: NoInfer<T>
  ) =>
    db.transaction('rw', table, async () => {
      const order =
        (await table.get(key))?.order ??
        ((await table.orderBy('order').last())?.order ?? 0) + 1;
      await table.put({...row, order});
    });

  const all = async <T, K>(table: Table<Ordered<T>, K>): Promise<T[]> =>
    (await table.orderBy('order').toArray()).map(row => {
      const {order: _, ...rest} = row;
      return rest as T;
    });

  const api = {
    load: async (): Promise<Backup> => ({
      repertoires: await all(db.repertoires),
      repertoireFiles: await all(db.repertoireFiles),
      exampleFiles: await all(db.exampleFiles),
      patterns: await all(db.patterns),
      notes: await all(db.notes),
    }),
    /** Adds to what is saved, replacing entries with the same ID. All or nothing. */
    restore: (backup: Backup) =>
      db.transaction('rw', db.tables, async () => {
        for (const r of backup.repertoires) await api.saveRepertoire(r);
        for (const f of backup.repertoireFiles) await api.saveRepertoireFile(f);
        for (const f of backup.exampleFiles) await api.saveExampleFile(f);
        for (const p of backup.patterns) await api.savePattern(p);
        for (const n of backup.notes) await api.saveNote(n);
      }),
    savePattern: (pattern: StructurePattern) =>
      put(db.patterns, pattern.id, pattern),
    /** Also removes its notes. */
    removePattern: (id: string) =>
      db.transaction('rw', db.patterns, db.notes, async () => {
        await db.patterns.delete(id);
        await db.notes
          .filter(
            ({target}) => target.type === 'structure' && target.patternId === id
          )
          .delete();
      }),
    saveNote: (note: Note) => put(db.notes, note.id, note),
    removeNote: (id: string) => db.notes.delete(id),
    saveRepertoire: (repertoire: Repertoire) =>
      put(db.repertoires, repertoire.id, repertoire),
    saveRepertoireFile: ({repertoireId, fileId, pgn}: RepertoireInput) =>
      put(db.repertoireFiles, [repertoireId, fileId], {
        repertoireId,
        fileId,
        pgn,
      }),
    saveExampleFile: ({fileId, pgn}: ExampleInput) =>
      put(db.exampleFiles, fileId, {fileId, pgn}),
    removeRepertoire: (id: string) =>
      db.transaction('rw', db.repertoires, db.repertoireFiles, async () => {
        await db.repertoires.delete(id);
        await db.repertoireFiles.where({repertoireId: id}).delete();
      }),
    removeRepertoireFile: (repertoireId: string, fileId: string) =>
      db.repertoireFiles.delete([repertoireId, fileId]),
    removeExampleFile: (fileId: string) => db.exampleFiles.delete(fileId),
  };
  return api;
}

type Opened = ReturnType<typeof openStorage>;
export type Storage = {
  [K in keyof Opened]: (
    ...args: Parameters<Opened[K]>
  ) => Promise<Awaited<ReturnType<Opened[K]>>>;
};
