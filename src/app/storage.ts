import Dexie, {type Table} from 'dexie';
import type {ExampleInput, Repertoire, RepertoireInput} from '../core/index.ts';

/** Keeps the order in which rows were first added. */
type Ordered<T> = T & {order: number};

/** Only what the user supplied is stored; everything else is derived on load. */
export function openStorage(name = 'tabi-cat') {
  const db = new Dexie(name) as Dexie & {
    repertoires: Table<Ordered<Repertoire>, string>;
    repertoireFiles: Table<Ordered<RepertoireInput>, [string, string]>;
    exampleFiles: Table<Ordered<ExampleInput>, string>;
  };
  db.version(1).stores({
    repertoires: 'id, order',
    repertoireFiles: '[repertoireId+fileId], repertoireId, order',
    exampleFiles: 'fileId, order',
  });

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

  return {
    load: async () => ({
      repertoires: (await db.repertoires.orderBy('order').toArray()).map(
        ({id, name, side}) => ({id, name, side})
      ),
      repertoireFiles: await db.repertoireFiles.orderBy('order').toArray(),
      exampleFiles: await db.exampleFiles.orderBy('order').toArray(),
    }),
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
}

type Opened = ReturnType<typeof openStorage>;
export type Storage = {
  [K in keyof Opened]: (
    ...args: Parameters<Opened[K]>
  ) => Promise<Awaited<ReturnType<Opened[K]>>>;
};
