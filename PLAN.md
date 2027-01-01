# Opening repertoire survey tool: plan

## Purpose

Import an opening repertoire from one or more PGN files, merge it into a graph of positions, and use
that graph to choose positions to study. The tool should help answer:

- What opponent responses am I preparing for?
- What is true about this position?
- What plans should I have from here?

**Surveying positions (reviewing and self-quizzing) is the main feature.** The graph is how
positions are found. Memorizing moves is a stretch goal.

## Design decisions

1. **The graph is not strictly a DAG.** Merging transpositions means ignoring move counters, so
   repetitions can create cycles. Store a general directed graph, keep every traversal cycle-safe,
   and mark back-edges so layout can treat the rest as a DAG.
2. **Position key = the first four FEN fields:** pieces, side to move, castling, en passant. Include
   the en passant square only when a capture is legal, or some transpositions will not merge.
3. **Each repertoire has a side.** PGN does not record whose repertoire it is, so ask for White or
   Black on import. A Lichess study made from Black's side sets Black on the first import.
4. **Example games are a separate type.** They overlay the graph and never add repertoire edges.
5. **Imported and authored data stay separate.** Re-importing a PGN replaces that file's moves
   without touching notes.
6. **Facts are computed; plans are authored.** Plans come from PGN comments and the user's notes.
7. **Notes attach to a position or a pawn structure pattern.** Patterns list only the pawns that
   matter, so an irrelevant move such as ...h6 does not break a match.

## Data model

```ts
// Checked strings
type Fen = Tagged<'Fen'>; // validateFen
type PositionKey = Tagged<'PositionKey'>; // positionKey; 4-field FEN

interface Repertoire {
  id: string;
  name: string;
  side: 'white' | 'black';
}

interface Annotations {
  comments: string[];
  nags: number[];
}

interface PlayedMove {
  from: PositionKey;
  to: PositionKey;
  uci: string;
  san: string;
}

interface GameInfo {
  game: number; // 1-based within the file
  headers: Record<string, string>;
  comments: string[]; // before the first move
}

interface ImportedFile {
  fileId: string;
  pgn: string;
  issues: ImportIssue[];
}

// Read from the stored PGN; the graph is built from these
interface RepertoireFile extends ImportedFile {
  repertoireId: string;
  games: (GameInfo & {start: PositionKey})[];
  moves: (PlayedMove & Annotations & {game: number})[];
}

// Derived. Unique by from + uci
interface MoveEdge extends PlayedMove {
  sources: (Annotations & {repertoireId: string; fileId: string; game: number})[];
}

interface ExampleFile extends ImportedFile {
  games: ExampleGame[];
}

interface ExampleGame extends GameInfo {
  id: string;
  fileId: string;
  moves: ExampleMove[]; // main line
  positions: PositionKey[]; // main line; indexed, to find games by position
}

interface ExampleMove extends Annotations {
  uci: string;
  variations: ExampleMove[][]; // lines that replace this move
}

interface StructurePattern {
  id: string;
  name: string;
  whitePawns: Square[]; // must be present
  blackPawns: Square[]; // must be present
  absentPawns: {color: Color; square: Square}[];
}

interface Note {
  id: string;
  target: {type: 'position'; key: PositionKey} | {type: 'structure'; patternId: string};
  kind: 'fact' | 'plan' | 'warning';
  text: string;
}
```

Import rules:

- Re-importing replaces the file with the same repertoire and file ID, unless nothing in the new one
  is playable.
- A move that cannot be played ends its line and is reported. Everything else is kept.
- Example games keep comments and variations, but are found by main line positions only.
- Castling is stored as `e1g1`, or the chessops form in Chess960.
- Chess960 games without a FEN, and other variants, are skipped.
- Wrong move numbers, impossible castling rights, and a result that differs from the header are
  warnings; the board, the position, and the header win.
- Null moves (`--`) are not kept yet. `validateMove` decides, and stored PGN can be imported again
  if that changes.

## Survey mode

| Type       | Examples                                                                   | Grading                              |
| ---------- | -------------------------------------------------------------------------- | ------------------------------------ |
| Mechanical | Squares the c4 bishop sees, color of the queen's square, undefended pieces | Automatic, often by clicking squares |
| Structural | Isolated or passed pawns, open files, pawn majorities                      | Automatic, using fixed definitions   |
| Judgment   | Most active pieces, plans for each side                                    | Self-graded against notes            |

- Boards can be visible, uncolored, or hidden. Some questions are trivial otherwise.
- Each question generator decides whether it applies, so questions change in character as the game
  goes on.
- Mobility counts are evidence about piece activity, not the answer.
- When a position has no recorded plan, the quiz prompts the user to write one.

## Choosing positions

The user can survey a subtree, a pawn structure, or a frontier set:

- **Leaf after my move:** preparation ends here; ask about plans.
- **Leaf after the opponent's move:** no reply is prepared; this is a hole.
- **Unaccounted opponent moves:** legal moves with no edge. Remove those that transpose into a
  covered position, then rank the rest by appearance in example games, and later by engine or
  database. The frontier list shows only those found in example games, and only where other replies
  are prepared.

Leaves are computed after merging all files, since one file may continue where another stops. Each
repertoire has its own. Checkmates and stalemates are not leaves.

## Stack

- React, TypeScript, Vite; no backend
- `chessops` for rules; `chessground` for the board
- PGN reader in `src/core/pgn/`; the chessops one skips bad text silently
- React Flow with `elkjs` for the graph
- IndexedDB via Dexie, storing only repertoires and PGN text; the rest is derived on load. JSON
  export comes with notes (Phase 4), the first data not in the PGNs
- Zustand for state, Vitest for tests
- Prettier, oxlint and markdownlint, checked in CI with the tests and build
- License: GPL-3.0-or-later

Chess and graph logic lives in `src/core/`, in plain TypeScript with no React imports. `pgn/` reads
text, `import/` plays it, `graph/` merges and queries it. Lint keeps `pgn/` and `graph/` independent
of the others. The interface is in `src/app/`.

## Phases

1. **Core.** Repertoire and example game import, merged graph, transpositions, leaf detection. _Done
   when_ two move orders reaching the same position produce one node, nested variations import
   fully, and a repetition does not hang traversal.
2. **Explorer.** Board, responses, frontier list, matching example games. _Done when_ a real
   repertoire loads and shows the prepared-for responses in any position.
3. **Survey, automatic questions.** Mechanical and structural generators, visibility modes. _Done
   when_ a survey of all leaves can be completed and graded.
4. **Notes, patterns, judgment questions.** _Done when_ one structure note appears in positions from
   two different openings.
5. **Graph view.** The path taken plus the next 2-3 plies, unbranched sequences collapsed,
   transpositions, leaves, and holes marked. _Done when_ it stays readable on the largest real file.
6. **Stretch.** Engine and database ranking of unaccounted moves, then move memorization drills.

Phase 3 is the first version that delivers the main purpose. Phases 3 and 5 can be swapped.

## Out of scope for v1

Accounts, sync, sharing, mobile layout, and full PGN editing. Repertoire moves are edited in an
external PGN editor.
