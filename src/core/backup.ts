import type {Note, Notebook, StructurePattern} from './notes/notes.ts';
import {positionKeyFromFen, validateFen} from './position.ts';
import type {Repertoire, Validated} from './types.ts';
import type {ExampleInput, RepertoireInput, Workspace} from './workspace.ts';

/** Everything the user supplied; the rest can be rebuilt. */
export interface Backup {
  repertoires: Repertoire[];
  repertoireFiles: RepertoireInput[];
  exampleFiles: ExampleInput[];
  patterns: StructurePattern[];
  notes: Note[];
}

const FORMAT = {app: 'tabi-cat', version: 1};

export function writeBackup(
  {repertoires, repertoireFiles, exampleFiles}: Workspace,
  {patterns, notes}: Notebook
): string {
  const backup: Backup = {
    repertoires: [...repertoires.values()],
    repertoireFiles: repertoireFiles.map(({fileId, repertoireId, pgn}) => ({
      fileId,
      repertoireId,
      pgn,
    })),
    exampleFiles: exampleFiles.map(({fileId, pgn}) => ({fileId, pgn})),
    patterns: [...patterns.values()],
    notes: [...notes.values()],
  };
  return JSON.stringify({...FORMAT, ...backup}, null, 2);
}

/** Rejects the whole file if any part is malformed. */
export function readBackup(text: string): Validated<Backup, string> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {ok: false, error: 'not a JSON file'};
  }
  if (!isRecord(data) || data.app !== FORMAT.app)
    return {ok: false, error: 'not a tabi-cat backup'};
  if (data.version !== FORMAT.version)
    return {ok: false, error: `unsupported version ${String(data.version)}`};

  const ids = (list: unknown) =>
    new Set(Array.isArray(list) ? list.map(item => item?.id) : []);
  const repertoireIds = ids(data.repertoires);
  const patternIds = ids(data.patterns);
  const checks: Record<keyof Backup, (item: Item) => boolean> = {
    repertoires: r => isText(r.id) && isText(r.name) && isSide(r.side),
    repertoireFiles: f =>
      isText(f.fileId) && isText(f.pgn) && repertoireIds.has(f.repertoireId),
    exampleFiles: f => isText(f.fileId) && isText(f.pgn),
    patterns: p =>
      isText(p.id) &&
      isText(p.name) &&
      isListOf(p.whitePawns, isSquare) &&
      isListOf(p.blackPawns, isSquare) &&
      isListOf(
        p.absentPawns,
        a => isRecord(a) && isSide(a.color) && isSquare(a.square)
      ),
    notes: n =>
      isText(n.id) &&
      isText(n.text) &&
      ['plan', 'fact', 'warning'].includes(n.kind as string) &&
      isRecord(n.target) &&
      (n.target.type === 'position'
        ? isKey(n.target.key)
        : n.target.type === 'structure' && patternIds.has(n.target.patternId)),
  };
  for (const [name, check] of Object.entries(checks)) {
    const list = data[name];
    if (!Array.isArray(list)) return {ok: false, error: `"${name}" is missing`};
    const bad = list.findIndex(item => !isRecord(item) || !check(item));
    if (bad !== -1)
      return {ok: false, error: `item ${bad + 1} of "${name}" is malformed`};
  }
  return {ok: true, value: data as unknown as Backup};
}

type Item = Record<string, unknown>;

const isRecord = (value: unknown): value is Item =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isSide = (value: unknown) => value === 'white' || value === 'black';
const isSquare = (value: unknown) =>
  isText(value) && /^[a-h][1-8]$/.test(value);
const isListOf = (value: unknown, check: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every(check);

function isKey(value: unknown): boolean {
  if (!isText(value)) return false;
  const fen = validateFen(value);
  return fen.ok && positionKeyFromFen(fen.value) === value;
}
