import {create} from 'zustand';
import {
  grade,
  type BoardMode,
  type Grade,
  type Side,
  type SurveyItem,
} from '../core/index.ts';
import type {Entry} from './entries.ts';

export interface Result extends Grade {
  item: SurveyItem<Entry>;
  response: readonly string[];
  /** Looked at the full board first. */
  peeked: boolean;
  /** False if the user chose not to grade it. */
  scored: boolean;
}

export type Verdict = 'right' | 'wrong' | 'unscored';

interface SurveyState {
  repertoireId?: string;
  orientation: Side;
  mode: BoardMode;
  items: readonly SurveyItem<Entry>[];
  index: number;
  /** One longer than `index` while the answer is shown. */
  results: readonly Result[];

  begin(
    survey: Pick<SurveyState, 'repertoireId' | 'orientation' | 'mode' | 'items'>
  ): void;
  answer(response: readonly string[], peeked: boolean): void;
  /** For questions the user grades. Moves on at once. */
  judge(verdict: Verdict, peeked: boolean): void;
  next(): void;
  /** Leaves out the questions not reached. */
  finish(): void;
  clear(): void;
}

export const useSurvey = create<SurveyState>()(set => ({
  orientation: 'white',
  mode: 'visible',
  items: [],
  index: 0,
  results: [],

  begin: survey => set({...survey, index: 0, results: []}),
  answer: (response, peeked) =>
    set(({items, index, results}) => {
      const item = items[index];
      if (!item || results.length > index) return {};
      const graded = grade(item.question, response);
      return {
        results: [
          ...results,
          {...graded, item, response, peeked, scored: true},
        ],
      };
    }),
  judge: (verdict, peeked) =>
    set(({items, index, results}) => {
      const item = items[index];
      if (!item || results.length > index) return {};
      const result: Result = {
        correct: verdict === 'right',
        missed: [],
        extra: [],
        item,
        response: [],
        peeked,
        scored: verdict !== 'unscored',
      };
      return {results: [...results, result], index: index + 1};
    }),
  next: () => set(({results}) => ({index: results.length})),
  finish: () =>
    set(({items, results}) => ({
      items: items.slice(0, results.length),
      index: results.length,
    })),
  clear: () => set({items: [], index: 0, results: []}),
}));
