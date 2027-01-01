import {buildGraph, type RepertoireGraph} from './graph/build.ts';
import {movesInto} from './graph/queries.ts';
import {parseExampleFile} from './import/examples.ts';
import {parseRepertoireFile} from './import/repertoire.ts';
import type {
  ExampleFile,
  ExampleGame,
  ImportIssue,
  PositionKey,
  Repertoire,
  RepertoireFile,
} from './types.ts';

/** Immutable. `graph` and `exampleIndex` are derived from the rest. */
export interface Workspace {
  repertoires: ReadonlyMap<string, Repertoire>;
  repertoireFiles: readonly RepertoireFile[];
  exampleFiles: readonly ExampleFile[];
  graph: RepertoireGraph;
  exampleIndex: ReadonlyMap<PositionKey, readonly ExampleMatch[]>;
}

export interface ExampleMatch {
  game: ExampleGame;
  /** Indexes into game.positions. */
  plies: number[];
}

export interface ImportResult {
  /** Unchanged if the file had no playable moves. */
  workspace: Workspace;
  issues: ImportIssue[];
}

export interface ExampleInput {
  pgn: string;
  fileId: string;
}

export interface RepertoireInput extends ExampleInput {
  repertoireId: string;
}

export function emptyWorkspace(): Workspace {
  return {
    repertoires: new Map(),
    repertoireFiles: [],
    exampleFiles: [],
    graph: buildGraph([]),
    exampleIndex: new Map(),
  };
}

/** Adds a repertoire, or updates the one with the same ID. */
export function saveRepertoire(
  workspace: Workspace,
  repertoire: Repertoire
): Workspace {
  return {
    ...workspace,
    repertoires: new Map(workspace.repertoires).set(repertoire.id, {
      ...repertoire,
    }),
  };
}

/**
 * Whether a White repertoire's files were all made from Black's side, going by
 * the Orientation header in Lichess studies. The reverse is not checked, since
 * studies start out oriented to White.
 */
export function looksBlack(
  {repertoireFiles}: Workspace,
  {id, side}: Repertoire
): boolean {
  const orientations = repertoireFiles
    .filter(f => f.repertoireId === id)
    .flatMap(f => f.games.map(g => g.headers.Orientation?.toLowerCase()))
    .filter(Boolean);
  return (
    side === 'white' &&
    orientations.length > 0 &&
    orientations.every(o => o === 'black')
  );
}

/** Also removes its files. */
export function removeRepertoire(
  workspace: Workspace,
  repertoireId: string
): Workspace {
  const repertoires = new Map(workspace.repertoires);
  repertoires.delete(repertoireId);
  return withRepertoireFiles(
    {...workspace, repertoires},
    workspace.repertoireFiles.filter(f => f.repertoireId !== repertoireId)
  );
}

/** Replaces any earlier import with the same file and repertoire IDs. Throws if the repertoire is not saved. */
export function importRepertoireFile(
  workspace: Workspace,
  input: RepertoireInput
): ImportResult {
  const {repertoireId} = input;
  if (!workspace.repertoires.has(repertoireId))
    throw new Error(`Unknown repertoire "${repertoireId}"`);
  const file = parseRepertoireFile(input);
  if (!file.moves.length) return {workspace, issues: file.issues};
  const repertoireFiles = replaceOrAdd(
    workspace.repertoireFiles,
    file,
    f => f.fileId === file.fileId && f.repertoireId === repertoireId
  );
  return {
    workspace: withRepertoireFiles(workspace, repertoireFiles),
    issues: file.issues,
  };
}

export function removeRepertoireFile(
  workspace: Workspace,
  {fileId, repertoireId}: {fileId: string; repertoireId: string}
): Workspace {
  return withRepertoireFiles(
    workspace,
    workspace.repertoireFiles.filter(
      f => f.fileId !== fileId || f.repertoireId !== repertoireId
    )
  );
}

/** Replaces any earlier import with the same file ID. */
export function importExampleFile(
  workspace: Workspace,
  input: ExampleInput
): ImportResult {
  const file = parseExampleFile(input);
  if (!file.games.some(g => g.moves.length))
    return {workspace, issues: file.issues};
  const exampleFiles = replaceOrAdd(
    workspace.exampleFiles,
    file,
    f => f.fileId === file.fileId
  );
  return {
    workspace: withExampleFiles(workspace, exampleFiles),
    issues: file.issues,
  };
}

export function removeExampleFile(
  workspace: Workspace,
  fileId: string
): Workspace {
  return withExampleFiles(
    workspace,
    workspace.exampleFiles.filter(f => f.fileId !== fileId)
  );
}

/** Imports saved files, keeping any that no longer have playable moves so their issues stay visible. */
export function restoreWorkspace(saved: {
  repertoires: Iterable<Repertoire>;
  repertoireFiles: readonly RepertoireInput[];
  exampleFiles: readonly ExampleInput[];
}): Workspace {
  let workspace = emptyWorkspace();
  for (const repertoire of saved.repertoires)
    workspace = saveRepertoire(workspace, repertoire);
  workspace = withRepertoireFiles(
    workspace,
    saved.repertoireFiles.map(parseRepertoireFile)
  );
  return withExampleFiles(workspace, saved.exampleFiles.map(parseExampleFile));
}

export function examplesAt(
  workspace: Workspace,
  key: PositionKey
): readonly ExampleMatch[] {
  return workspace.exampleIndex.get(key) ?? [];
}

/** The repertoire's comments on reaching a position, or on a game that starts there. */
export function commentsAt(
  {repertoireFiles, graph}: Workspace,
  key: PositionKey,
  repertoire: Repertoire
): string[] {
  const isOwn = (source: {repertoireId: string}) =>
    source.repertoireId === repertoire.id;
  return [
    ...repertoireFiles
      .filter(isOwn)
      .flatMap(f => f.games)
      .filter(g => g.start === key)
      .flatMap(g => g.comments),
    ...movesInto(graph, key, repertoire)
      .flatMap(e => e.sources.filter(isOwn))
      .flatMap(s => s.comments),
  ];
}

function withRepertoireFiles(
  workspace: Workspace,
  repertoireFiles: readonly RepertoireFile[]
): Workspace {
  return {...workspace, repertoireFiles, graph: buildGraph(repertoireFiles)};
}

function withExampleFiles(
  workspace: Workspace,
  exampleFiles: readonly ExampleFile[]
): Workspace {
  return {
    ...workspace,
    exampleFiles,
    exampleIndex: indexExamples(exampleFiles),
  };
}

function replaceOrAdd<T>(
  items: readonly T[],
  item: T,
  isSame: (other: T) => boolean
): T[] {
  const index = items.findIndex(isSame);
  return index === -1 ? [...items, item] : items.with(index, item);
}

function indexExamples(
  files: readonly ExampleFile[]
): Map<PositionKey, ExampleMatch[]> {
  const index = new Map<PositionKey, ExampleMatch[]>();
  for (const game of files.flatMap(f => f.games)) {
    game.positions.forEach((key, ply) => {
      let matches = index.get(key);
      if (!matches) index.set(key, (matches = []));
      const last = matches.at(-1);
      if (last?.game === game) last.plies.push(ply);
      else matches.push({game, plies: [ply]});
    });
  }
  return index;
}
