import type {SquareName} from 'chessops/types';

/** `hidden` shows neither pieces nor square colors. */
export type BoardMode = 'visible' | 'uncolored' | 'hidden';

export type QuestionKind =
  | 'piece-sees'
  | 'square-color'
  | 'undefended'
  | 'isolated-pawns'
  | 'passed-pawns'
  | 'open-files'
  | 'half-open-files'
  | 'pawn-majority'
  | 'active-pieces'
  | 'plan';

interface QuestionText {
  kind: QuestionKind;
  text: string;
  /** Empty only for `self`. */
  answer: readonly string[];
}

export type Question = QuestionText &
  (
    | {input: 'squares'; answer: readonly SquareName[]}
    | {input: 'one' | 'many'; options: readonly string[]}
    /** The user grades it; `evidence` may help. */
    | {input: 'self'; evidence: readonly string[]}
  );

export interface Grade {
  correct: boolean;
  missed: string[];
  extra: string[];
}
