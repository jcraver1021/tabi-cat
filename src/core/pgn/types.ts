export interface Annotations {
  comments: string[];
  nags: number[];
}

export interface GameInfo {
  /** 1-based number within the file. */
  game: number;
  headers: Record<string, string>;
  /** Before the first move. */
  comments: string[];
}

export interface PgnGame extends GameInfo {
  line: number;
  moves: PgnMove[];
  issues: PgnIssue[];
  /** A header that sets the start was unreadable. */
  badStart: boolean;
}

export interface PgnMove extends MoveText, Annotations {
  line: number;
  /** Move number written before it. */
  number?: number;
  /** Main line first. */
  children: PgnMove[];
}

export interface MoveText {
  san: string;
  kind: 'san' | 'null' | 'unreadable';
}

export interface PgnIssue {
  severity: 'error' | 'warning';
  /** 1-based. */
  line: number;
  message: string;
}

export type Notation =
  | ({type: 'move'} & MoveText)
  | {type: 'number'; number: number; blackToMove: boolean}
  | {type: 'nag'; nag: number; written: string}
  | {type: 'result'; result: string}
  | {type: 'ignored'; message: string};

export type Token = (
  | Notation
  | {type: 'header'; name: string; value: string}
  | {type: 'badHeader'; text: string}
  | {type: 'comment'; text: string; problem?: 'unclosed' | 'containsBrace'}
  | {type: 'open'}
  | {type: 'close'}
) & {
  /** 1-based. */
  line: number;
  afterBlank: boolean;
};
