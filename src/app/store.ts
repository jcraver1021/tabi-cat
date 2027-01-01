import {create} from 'zustand';
import {
  coverage,
  emptyWorkspace,
  importExampleFile,
  importRepertoireFile,
  INITIAL_KEY,
  looksBlack,
  removeExampleFile,
  removeRepertoire,
  removeRepertoireFile,
  restoreWorkspace,
  saveRepertoire,
  type ExampleInput,
  type ImportIssue,
  type PlayedMove,
  type PositionKey,
  type Repertoire,
  type Workspace,
} from '../core/index.ts';
import {openStorage, type Storage} from './storage.ts';

export interface ImportReport {
  fileId: string;
  outcome: 'added' | 'replaced' | 'rejected';
  issues: ImportIssue[];
}

export interface AppState {
  loading: boolean;
  /** Storage problem to show the user. */
  error?: string;
  workspace: Workspace;
  repertoireId?: string;
  start: PositionKey;
  line: readonly PlayedMove[];
  /** Moves of `line` played so far. */
  ply: number;
  /** From the latest import. */
  reports: ImportReport[];
  /** The latest import set the repertoire's side. */
  switchedToBlack: boolean;

  load(): Promise<void>;
  selectRepertoire(id: string): void;
  saveRepertoire(repertoire: Repertoire): Promise<void>;
  removeRepertoire(id: string): Promise<void>;
  /** Without a repertoire ID, imports example games. */
  importFiles(
    files: readonly ExampleInput[],
    repertoireId?: string
  ): Promise<void>;
  removeFile(fileId: string, repertoireId?: string): Promise<void>;
  play(move: PlayedMove): void;
  goTo(ply: number): void;
  openLine(start: PositionKey, line: readonly PlayedMove[], ply?: number): void;
}

export const currentKey = ({
  start,
  line,
  ply,
}: Pick<AppState, 'start' | 'line' | 'ply'>): PositionKey =>
  ply ? line[ply - 1].to : start;

export const currentRepertoire = ({
  workspace,
  repertoireId,
}: AppState): Repertoire | undefined =>
  repertoireId === undefined
    ? undefined
    : workspace.repertoires.get(repertoireId);

/** The repertoire's first position, before any move. */
function opening({repertoires, graph}: Workspace, repertoireId?: string) {
  const repertoire =
    repertoireId === undefined ? undefined : repertoires.get(repertoireId);
  const roots = [...graph.roots].filter(
    ([, ids]) => repertoire && ids.has(repertoire.id)
  );
  const start =
    !repertoire || coverage(graph, INITIAL_KEY, repertoire) !== 'outside'
      ? INITIAL_KEY
      : (roots[0]?.[0] ?? INITIAL_KEY);
  return {repertoireId, start, line: [], ply: 0};
}

export function createAppStore(storage: Storage) {
  return create<AppState>()((set, get) => {
    const saved = async (work: Promise<unknown>) => {
      try {
        await work;
      } catch (error) {
        set({error: `This change will be lost on reload: ${String(error)}`});
      }
    };

    return {
      loading: true,
      workspace: emptyWorkspace(),
      ...opening(emptyWorkspace()),
      reports: [],
      switchedToBlack: false,

      async load() {
        try {
          const workspace = restoreWorkspace(await storage.load());
          set({
            workspace,
            ...opening(workspace, workspace.repertoires.keys().next().value),
          });
        } catch (error) {
          set({error: `Saved files could not be loaded: ${String(error)}`});
        }
        set({loading: false});
      },

      selectRepertoire: id => set(s => opening(s.workspace, id)),

      async saveRepertoire(repertoire) {
        const isNew = !get().workspace.repertoires.has(repertoire.id);
        set(s => {
          const workspace = saveRepertoire(s.workspace, repertoire);
          return {workspace, ...(isNew && opening(workspace, repertoire.id))};
        });
        await saved(storage.saveRepertoire(repertoire));
      },

      async removeRepertoire(id) {
        set(s => {
          const workspace = removeRepertoire(s.workspace, id);
          if (s.repertoireId !== id) return {workspace};
          return {
            workspace,
            ...opening(workspace, workspace.repertoires.keys().next().value),
          };
        });
        await saved(storage.removeRepertoire(id));
      },

      async importFiles(files, repertoireId) {
        let {workspace} = get();
        const reports: ImportReport[] = [];
        const kept: ExampleInput[] = [];
        for (const file of files) {
          const known =
            repertoireId === undefined
              ? workspace.exampleFiles
              : workspace.repertoireFiles;
          const replaces = known.some(
            f =>
              f.fileId === file.fileId &&
              (!('repertoireId' in f) || f.repertoireId === repertoireId)
          );
          const result =
            repertoireId === undefined
              ? importExampleFile(workspace, file)
              : importRepertoireFile(workspace, {...file, repertoireId});
          const rejected = result.workspace === workspace;
          if (!rejected) kept.push(file);
          reports.push({
            fileId: file.fileId,
            outcome: rejected ? 'rejected' : replaces ? 'replaced' : 'added',
            issues: result.issues,
          });
          workspace = result.workspace;
        }
        // Later imports leave the side alone, in case the user chose it.
        const repertoire =
          repertoireId === undefined
            ? undefined
            : workspace.repertoires.get(repertoireId);
        const switchedToBlack =
          !!repertoire &&
          !get().workspace.repertoireFiles.some(
            f => f.repertoireId === repertoireId
          ) &&
          looksBlack(workspace, repertoire);
        if (switchedToBlack)
          workspace = saveRepertoire(workspace, {...repertoire, side: 'black'});
        set(s => ({
          workspace,
          reports,
          switchedToBlack,
          ...(!s.line.length && opening(workspace, s.repertoireId)),
        }));
        if (switchedToBlack)
          await saved(storage.saveRepertoire({...repertoire, side: 'black'}));
        for (const file of kept) {
          await saved(
            repertoireId === undefined
              ? storage.saveExampleFile(file)
              : storage.saveRepertoireFile({...file, repertoireId})
          );
        }
      },

      async removeFile(fileId, repertoireId) {
        if (repertoireId === undefined) {
          set(s => ({workspace: removeExampleFile(s.workspace, fileId)}));
          await saved(storage.removeExampleFile(fileId));
        } else {
          set(s => ({
            workspace: removeRepertoireFile(s.workspace, {
              fileId,
              repertoireId,
            }),
          }));
          await saved(storage.removeRepertoireFile(repertoireId, fileId));
        }
      },

      play: move =>
        set(({line, ply}) =>
          line[ply]?.uci === move.uci
            ? {ply: ply + 1}
            : {line: [...line.slice(0, ply), move], ply: ply + 1}
        ),
      goTo: ply =>
        set(({line}) => ({ply: Math.max(0, Math.min(ply, line.length))})),
      openLine: (start, line, ply = line.length) => set({start, line, ply}),
    };
  });
}

export const useApp = createAppStore(openStorage());
