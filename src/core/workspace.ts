import { buildGraph, type RepertoireGraph } from './graph/build.ts'
import { parseExampleFile } from './import/examples.ts'
import { parseRepertoireFile } from './import/repertoire.ts'
import type { ExampleFile, ExampleGame, ImportIssue, PositionKey, Repertoire, RepertoireFile } from './types.ts'

/** Immutable. `graph` and `exampleIndex` are derived from the rest. */
export interface Workspace {
  repertoires: ReadonlyMap<string, Repertoire>
  repertoireFiles: readonly RepertoireFile[]
  exampleFiles: readonly ExampleFile[]
  graph: RepertoireGraph
  exampleIndex: ReadonlyMap<PositionKey, readonly ExampleMatch[]>
}

export interface ExampleMatch {
  game: ExampleGame
  /** Indexes into game.positions. */
  plies: number[]
}

export interface ImportResult {
  /** Unchanged if the file had no playable moves. */
  workspace: Workspace
  issues: ImportIssue[]
}

export function emptyWorkspace(): Workspace {
  return {
    repertoires: new Map(),
    repertoireFiles: [],
    exampleFiles: [],
    graph: buildGraph([]),
    exampleIndex: new Map(),
  }
}

/** Adds a repertoire, or updates the one with the same ID. */
export function saveRepertoire(workspace: Workspace, repertoire: Repertoire): Workspace {
  return { ...workspace, repertoires: new Map(workspace.repertoires).set(repertoire.id, { ...repertoire }) }
}

/** Replaces any earlier import with the same file and repertoire IDs. Throws if the repertoire is not saved. */
export function importRepertoireFile(
  workspace: Workspace,
  input: { pgn: string; fileId: string; repertoireId: string },
): ImportResult {
  const { repertoireId } = input
  if (!workspace.repertoires.has(repertoireId)) throw new Error(`Unknown repertoire "${repertoireId}"`)
  const file = parseRepertoireFile(input)
  if (!file.moves.length) return { workspace, issues: file.issues }
  const repertoireFiles = replaceOrAdd(
    workspace.repertoireFiles,
    file,
    (f) => f.fileId === file.fileId && f.repertoireId === repertoireId,
  )
  return { workspace: { ...workspace, repertoireFiles, graph: buildGraph(repertoireFiles) }, issues: file.issues }
}

/** Replaces any earlier import with the same file ID. */
export function importExampleFile(workspace: Workspace, input: { pgn: string; fileId: string }): ImportResult {
  const file = parseExampleFile(input)
  if (!file.games.some((g) => g.moves.length)) return { workspace, issues: file.issues }
  const exampleFiles = replaceOrAdd(workspace.exampleFiles, file, (f) => f.fileId === file.fileId)
  return { workspace: { ...workspace, exampleFiles, exampleIndex: indexExamples(exampleFiles) }, issues: file.issues }
}

export function examplesAt(workspace: Workspace, key: PositionKey): readonly ExampleMatch[] {
  return workspace.exampleIndex.get(key) ?? []
}

function replaceOrAdd<T>(items: readonly T[], item: T, isSame: (other: T) => boolean): T[] {
  const index = items.findIndex(isSame)
  return index === -1 ? [...items, item] : items.with(index, item)
}

function indexExamples(files: readonly ExampleFile[]): Map<PositionKey, ExampleMatch[]> {
  const index = new Map<PositionKey, ExampleMatch[]>()
  for (const game of files.flatMap((f) => f.games)) {
    game.positions.forEach((key, ply) => {
      let matches = index.get(key)
      if (!matches) index.set(key, (matches = []))
      const last = matches.at(-1)
      if (last?.game === game) last.plies.push(ply)
      else matches.push({ game, plies: [ply] })
    })
  }
  return index
}
