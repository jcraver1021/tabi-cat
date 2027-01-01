import type {Annotations, GameInfo, PgnIssue} from './pgn/index.ts';

export type Side = 'white' | 'black';

export type {SquareName as Square} from 'chessops/types';

/** Checked strings. Plain strings are rejected at compile time. */
declare const tag: unique symbol;
type Tagged<Name extends string> = string & {readonly [tag]: Name};

/** Made by `validateFen`. */
export type Fen = Tagged<'Fen'>;

/** First four FEN fields. Made by `positionKey`. */
export type PositionKey = Tagged<'PositionKey'>;

export type Validated<T, E> = {ok: true; value: T} | {ok: false; error: E};

export interface PlayedMove {
  from: PositionKey;
  to: PositionKey;
  uci: string;
  san: string;
}

// Imported files

export interface ImportedFile {
  fileId: string;
  /** Kept so files can be read again when the importer changes. */
  pgn: string;
  /** In file order. */
  issues: ImportIssue[];
}

/** Errors mean moves or games were left out. */
export interface ImportIssue extends PgnIssue {
  kind: IssueKind;
  fileId: string;
  /** 1-based; undefined for whole-file issues. */
  game?: number;
  /** Such as "3...Nf6". */
  move?: string;
  /** Where `move` could not be played. */
  position?: PositionKey;
}

export type IssueKind =
  | 'illegal-move'
  | 'ambiguous-move' // more than one piece could make it
  | 'unreadable-move' // not chess notation
  | 'null-move'
  | 'skipped-variations' // replacements for a bad move
  | 'move-number'
  | 'castling-rights'
  | 'invalid-start' // bad FEN, missing FEN, or unsupported variant
  | 'syntax'
  | 'no-games'
  | 'no-moves';

// Repertoires

export interface Repertoire {
  id: string;
  name: string;
  side: Side;
}

/** One file's contribution to one repertoire. */
export interface RepertoireFile extends ImportedFile {
  repertoireId: string;
  games: RepertoireGame[];
  moves: RepertoireMove[];
}

export interface RepertoireGame extends GameInfo {
  start: PositionKey;
}

export interface RepertoireMove extends PlayedMove, Annotations {
  game: number;
}

/** Unique by from + uci. */
export interface MoveEdge extends PlayedMove {
  sources: MoveSource[];
}

/** One occurrence of a move. */
export interface MoveSource extends Annotations {
  repertoireId: string;
  fileId: string;
  game: number;
}

// Example games

export interface ExampleFile extends ImportedFile {
  games: ExampleGame[];
}

export interface ExampleGame extends GameInfo {
  id: string;
  fileId: string;
  /** Main line. */
  moves: ExampleMove[];
  /** Main line only. positions[i] precedes moves[i]; one longer than `moves`. */
  positions: PositionKey[];
}

export interface ExampleMove extends Annotations {
  uci: string;
  /** Lines that replace this move. */
  variations: ExampleMove[][];
}
