import {describe, expect, it} from 'vitest';
import {
  INITIAL_KEY,
  importExampleFile,
  makeNotebook,
  readBackup,
  restoreWorkspace,
  writeBackup,
} from './index.ts';
import {load} from './testHelpers.ts';

const {workspace} = importExampleFile(load(['a', '1. e4 e5']), {
  pgn: '1. e4 *',
  fileId: 'g',
});
const notebook = makeNotebook(
  [
    {
      id: 'p',
      name: 'P',
      whitePawns: ['e4'],
      blackPawns: [],
      absentPawns: [{color: 'black', square: 'e5'}],
    },
  ],
  [
    {
      id: '1',
      target: {type: 'position', key: INITIAL_KEY},
      kind: 'fact',
      text: 'x',
    },
    {
      id: '2',
      target: {type: 'structure', patternId: 'p'},
      kind: 'plan',
      text: 'y',
    },
  ]
);
const text = writeBackup(workspace, notebook);

it('restores everything it wrote', () => {
  const result = readBackup(text);
  if (!result.ok) throw new Error(result.error);
  expect(restoreWorkspace(result.value)).toEqual(workspace);
  expect(makeNotebook(result.value.patterns, result.value.notes)).toEqual(
    notebook
  );
});

describe('rejects', () => {
  // oxlint-disable-next-line typescript/no-explicit-any
  const broken = (change: (data: any) => void) => {
    const data = JSON.parse(text);
    change(data);
    return readBackup(JSON.stringify(data));
  };

  it.each([
    ['text that is not JSON', readBackup('1. e4'), 'not a JSON file'],
    ['other JSON', readBackup('{}'), 'not a tabi-cat backup'],
    ['null', readBackup('null'), 'not a tabi-cat backup'],
    ['newer versions', broken(d => (d.version = 2)), 'unsupported version 2'],
    ['missing lists', broken(d => delete d.notes), '"notes" is missing'],
    [
      'unknown squares',
      broken(d => (d.patterns[0].whitePawns = ['z9'])),
      'item 1 of "patterns" is malformed',
    ],
    [
      'notes on missing structures',
      broken(d => (d.patterns = [])),
      'item 2 of "notes" is malformed',
    ],
    [
      'impossible positions',
      broken(d => (d.notes[0].target.key = '8/8/8/8/8/8/8/8 w - -')),
      'item 1 of "notes" is malformed',
    ],
    [
      'files without a repertoire',
      broken(d => (d.repertoires = [])),
      'item 1 of "repertoireFiles" is malformed',
    ],
    [
      'empty entries',
      broken(d => (d.notes = [null])),
      'item 1 of "notes" is malformed',
    ],
  ])('%s', (_, result, error) => {
    expect(result).toEqual({ok: false, error});
  });
});
