/** Prints import counts for local/ or a given folder. --issues lists problems, quoting the PGNs. */
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {
  backEdges,
  emptyWorkspace,
  importExampleFile,
  importRepertoireFile,
  leaves,
  saveRepertoire,
  transpositions,
  type ImportIssue,
} from '../src/core/index.ts';

const args = process.argv.slice(2);
const root = args.find(a => !a.startsWith('--')) ?? 'local';
const issues: ImportIssue[] = [];
let workspace = emptyWorkspace();

function pgnFiles(folder: string): {fileId: string; pgn: string}[] {
  const path = join(root, folder);
  if (!existsSync(path)) return [];
  return readdirSync(path, {recursive: true, encoding: 'utf8'})
    .filter(name => name.toLowerCase().endsWith('.pgn'))
    .sort()
    .map(name => ({
      fileId: `${folder}/${name}`,
      pgn: readFileSync(join(path, name), 'utf8'),
    }));
}

let fileCount = 0;
for (const side of ['white', 'black'] as const) {
  const files = pgnFiles(`repertoire-${side}`);
  if (files.length)
    workspace = saveRepertoire(workspace, {id: side, name: side, side});
  for (const file of files) {
    const result = importRepertoireFile(workspace, {
      ...file,
      repertoireId: side,
    });
    workspace = result.workspace;
    issues.push(...result.issues);
    fileCount++;
  }
}
for (const file of pgnFiles('games')) {
  const result = importExampleFile(workspace, file);
  workspace = result.workspace;
  issues.push(...result.issues);
  fileCount++;
}

const {graph} = workspace;
console.log(`files: ${fileCount}`);
console.log(`nodes: ${graph.positions.size}`);
console.log(`edges: ${graph.edges.length}`);
console.log(`transpositions: ${transpositions(graph).length}`);
console.log(`back-edges: ${backEdges(graph).size}`);
for (const repertoire of workspace.repertoires.values()) {
  const {afterMyMove, afterOpponentMove} = leaves(graph, repertoire);
  console.log(
    `${repertoire.name} leaves: ${afterMyMove.length} after my move, ${afterOpponentMove.length} after the opponent's`
  );
}
console.log(
  `example games: ${workspace.exampleFiles.flatMap(f => f.games).length}`
);
for (const severity of ['error', 'warning'] as const) {
  const kinds = new Map<string, number>();
  for (const i of issues)
    if (i.severity === severity)
      kinds.set(i.kind, (kinds.get(i.kind) ?? 0) + 1);
  const total = kinds.values().reduce((sum, n) => sum + n, 0);
  const detail = [...kinds].map(([kind, n]) => `${kind} ${n}`).join(', ');
  console.log(`${severity}s: ${total}${detail && ` (${detail})`}`);
}
if (args.includes('--issues')) {
  for (const i of issues)
    console.log(
      `${i.severity} ${i.fileId}:${i.line} game ${i.game ?? '-'}: ${i.message}`
    );
}
