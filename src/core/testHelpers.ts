import {
  emptyWorkspace,
  importExampleFile,
  importRepertoireFile,
  positionKeyFromFen,
  saveRepertoire,
  validateFen,
  type PositionKey,
  type Repertoire,
  type Workspace,
} from './index.ts';

export const WHITE: Repertoire = {id: 'w', name: 'White', side: 'white'};
export const BLACK: Repertoire = {id: 'b', name: 'Black', side: 'black'};

/** Throws on any import issue. */
export function load(
  ...files: [fileId: string, pgn: string, repertoire?: Repertoire][]
): Workspace {
  let workspace = emptyWorkspace();
  for (const [fileId, pgn, repertoire = WHITE] of files) {
    const result = importRepertoireFile(saveRepertoire(workspace, repertoire), {
      fileId,
      pgn,
      repertoireId: repertoire.id,
    });
    if (result.issues.length) throw new Error(result.issues[0].message);
    workspace = result.workspace;
  }
  return workspace;
}

/** Position after a line of moves. */
export function after(line: string): PositionKey {
  const {workspace, issues} = importExampleFile(emptyWorkspace(), {
    pgn: line,
    fileId: 'x',
  });
  if (issues.length) throw new Error(issues[0].message);
  return workspace.exampleFiles[0].games[0].positions.at(-1)!;
}

export function keyOf(fen: string): PositionKey {
  const result = validateFen(fen);
  if (!result.ok) throw new Error(result.error);
  return positionKeyFromFen(result.value);
}

export const sans = (edges: Iterable<{san: string}>) =>
  [...edges].map(e => e.san);
