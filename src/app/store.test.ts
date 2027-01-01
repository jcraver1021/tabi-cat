import 'fake-indexeddb/auto';
import {expect, it} from 'vitest';
import {INITIAL_KEY, playUci, type Repertoire} from '../core/index.ts';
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
