import 'fake-indexeddb/auto';
import {expect, it} from 'vitest';
import Dexie from 'dexie';
import {
  INITIAL_KEY,
  playUci,
  readBackup,
  writeBackup,
  type Note,
  type Repertoire,
  type StructurePattern,
} from '../core/index.ts';
import {openStorage} from './storage.ts';
import {createAppStore, currentKey} from './store.ts';

const WHITE: Repertoire = {id: 'w', name: 'White', side: 'white'};
const BLACK: Repertoire = {id: 'b', name: 'Black', side: 'black'};

let count = 0;
async function open(name = `test-${++count}`) {
  const store = createAppStore(openStorage(name));
  await store.getState().load();
  return {store, name, app: () => store.getState()};
}

it('reloads what was imported, in the same order', async () => {
  const {app, name} = await open();
  await app().saveRepertoire(WHITE);
  await app().saveRepertoire(BLACK);
  await app().importFiles(
    [
      {fileId: 'z', pgn: '1. e4 e5'},
      {fileId: 'a', pgn: '1. d4 d5'},
    ],
    'w'
  );
  await app().importFiles([{fileId: 'z', pgn: '1. e4 c5'}], 'w');
  await app().importFiles([{fileId: 'g', pgn: '1. e4 e5 *'}]);
  await app().saveRepertoire({...WHITE, name: 'Renamed'});
  expect(app().reports).toEqual([{fileId: 'g', outcome: 'added', issues: []}]);

  const reloaded = (await open(name)).app();
  expect(reloaded.workspace).toEqual(app().workspace);
  expect(reloaded.workspace.repertoireFiles.map(f => f.fileId)).toEqual([
    'z',
    'a',
  ]);
  expect(reloaded.repertoireId).toBe('w');
});

it('reports replaced and rejected files, and does not save rejected ones', async () => {
  const {app, name} = await open();
  await app().saveRepertoire(WHITE);
  await app().importFiles([{fileId: 'a', pgn: '1. e4'}], 'w');
  await app().importFiles(
    [
      {fileId: 'a', pgn: '1. d4'},
      {fileId: 'b', pgn: 'nonsense'},
    ],
    'w'
  );
  expect(app().reports.map(r => r.outcome)).toEqual(['replaced', 'rejected']);
  expect(app().reports[1].issues).not.toEqual([]);
  expect(
    (await open(name)).app().workspace.repertoireFiles.map(f => f.pgn)
  ).toEqual(['1. d4']);
});

it('removes files and repertoires for good', async () => {
  const {app, name} = await open();
  await app().saveRepertoire(WHITE);
  await app().saveRepertoire(BLACK);
  await app().importFiles(
    [
      {fileId: 'a', pgn: '1. e4'},
      {fileId: 'b', pgn: '1. d4'},
    ],
    'w'
  );
  await app().importFiles([{fileId: 'a', pgn: '1. c4'}], 'b');
  await app().importFiles([{fileId: 'g', pgn: '1. e4 *'}]);
  await app().removeFile('a', 'w');
  await app().removeFile('g');
  await app().removeRepertoire('b');
  expect(app().repertoireId).toBe('w');
  const {workspace} = (await open(name)).app();
  expect(workspace.repertoireFiles.map(f => f.pgn)).toEqual(['1. d4']);
  expect(workspace.exampleFiles).toEqual([]);
  expect([...workspace.repertoires.keys()]).toEqual(['w']);
});

it('keeps the rest of the line when its next move is played again', async () => {
  const {app} = await open();
  const e4 = playUci(INITIAL_KEY, 'e2e4')!;
  const e5 = playUci(e4.to, 'e7e5')!;
  const c5 = playUci(e4.to, 'c7c5')!;
  app().openLine(INITIAL_KEY, [e4, e5], 0);
  app().play(e4);
  expect(app()).toMatchObject({ply: 1, line: [e4, e5]});
  app().play(c5);
  expect(app()).toMatchObject({ply: 2, line: [e4, c5]});
  app().goTo(-1);
  expect(currentKey(app())).toBe(INITIAL_KEY);
});

it('starts where the repertoire starts', async () => {
  const {app} = await open();
  await app().saveRepertoire(WHITE);
  await app().importFiles(
    [{fileId: 'a', pgn: '[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *'}],
    'w'
  );
  expect(currentKey(app())).toBe('4k3/8/8/8/8/8/4P3/4K3 w - -');
});

it('says when a change could not be saved', async () => {
  const saveRepertoire = async () => {
    throw new Error('disk full');
  };
  const store = createAppStore({...openStorage('broken'), saveRepertoire});
  await store.getState().saveRepertoire(WHITE);
  expect(store.getState().error).toContain('disk full');
});

it('takes the side from a Lichess study on the first import only', async () => {
  const {app, name} = await open();
  const study = {fileId: 'a', pgn: '[Orientation "black"]\n\n1. e4 c5 *'};
  const side = () => app().workspace.repertoires.get('w')!.side;
  await app().saveRepertoire(WHITE);
  await app().importFiles([study], 'w');
  expect(app().switchedToBlack).toBe(true);
  expect(side()).toBe('black');
  expect((await open(name)).app().workspace).toEqual(app().workspace);

  await app().saveRepertoire(WHITE);
  await app().importFiles([study], 'w');
  expect(app().switchedToBlack).toBe(false);
  expect(side()).toBe('white');
});

const PATTERN: StructurePattern = {
  id: 'p',
  name: 'King pawn',
  whitePawns: ['e4'],
  blackPawns: [],
  absentPawns: [],
};
const NOTES: Note[] = [
  {
    id: '1',
    target: {type: 'structure', patternId: 'p'},
    kind: 'plan',
    text: 'Attack',
  },
  {
    id: '2',
    target: {type: 'position', key: INITIAL_KEY},
    kind: 'fact',
    text: 'Start',
  },
];

it('saves notes, and removes a structure with its notes', async () => {
  const {app, name} = await open();
  await app().savePattern(PATTERN);
  for (const note of NOTES) await app().saveNote(note);
  await app().saveNote({...NOTES[0], text: 'Attack!'});
  let reloaded = (await open(name)).app().notebook;
  expect(reloaded).toEqual(app().notebook);
  expect([...reloaded.notes.values()].map(n => n.text)).toEqual([
    'Attack!',
    'Start',
  ]);

  await app().removePattern('p');
  reloaded = (await open(name)).app().notebook;
  expect([...reloaded.notes.keys()]).toEqual(['2']);
  expect(reloaded).toEqual(app().notebook);
});

it('keeps notes when a PGN is imported again', async () => {
  const {app} = await open();
  await app().saveRepertoire(WHITE);
  await app().importFiles([{fileId: 'a', pgn: '1. e4'}], 'w');
  await app().saveNote(NOTES[1]);
  await app().importFiles([{fileId: 'a', pgn: '1. d4'}], 'w');
  expect(app().notebook.notes.size).toBe(1);
});

it('restores a backup on top of what is saved', async () => {
  const source = await open();
  await source.app().saveRepertoire(WHITE);
  await source.app().importFiles([{fileId: 'a', pgn: '1. e4'}], 'w');
  await source.app().savePattern(PATTERN);
  for (const note of NOTES) await source.app().saveNote(note);
  const {workspace, notebook} = source.app();
  const backup = readBackup(writeBackup(workspace, notebook));
  if (!backup.ok) throw new Error(backup.error);

  const empty = await open();
  await empty.app().restoreBackup(backup.value);
  expect(empty.app().workspace).toEqual(workspace);
  expect(empty.app().notebook).toEqual(notebook);

  const other = await open();
  await other.app().saveRepertoire(BLACK);
  await other.app().saveNote({...NOTES[1], text: 'Old'});
  await other.app().restoreBackup(backup.value);
  expect([...other.app().workspace.repertoires.keys()]).toEqual(['b', 'w']);
  expect(other.app().notebook.notes.get('2')!.text).toBe('Start');
});

it('opens data saved before notes existed', async () => {
  const old = new Dexie('old');
  old.version(1).stores({
    repertoires: 'id, order',
    repertoireFiles: '[repertoireId+fileId], repertoireId, order',
    exampleFiles: 'fileId, order',
  });
  await old.table('repertoires').put({...WHITE, order: 1});
  old.close();
  const {app} = await open('old');
  expect(app().error).toBeUndefined();
  expect(app().workspace.repertoires.get('w')).toEqual(WHITE);
});
