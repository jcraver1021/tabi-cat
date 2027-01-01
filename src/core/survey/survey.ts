import type {PositionKey} from '../types.ts';
import {activePieces, planQuestion, questionsFor} from './questions.ts';
import type {BoardMode, Grade, Question, QuestionKind} from './types.ts';

export interface SurveyItem<Place> {
  place: Place;
  question: Question;
}

interface SurveyOptions<Place> {
  places: readonly Place[];
  mode: BoardMode;
  questionsEach: number;
  /** Adds a question on plans to each position, and some on piece activity. */
  judgment?: boolean;
  /** Most positions to include. */
  limit?: number;
  /** From 0 up to 1. */
  random?: () => number;
}

/** Visits positions in random order, favoring the kinds of question asked least so far. */
export function createSurvey<Place extends {position: PositionKey}>({
  places,
  mode,
  questionsEach,
  judgment = false,
  limit = Infinity,
  random = Math.random,
}: SurveyOptions<Place>): SurveyItem<Place>[] {
  const unique = new Map(places.map(p => [p.position, p]));
  const asked = new Map<QuestionKind, number>();
  const timesAsked = ({kind}: Question) => asked.get(kind) ?? 0;

  return shuffle([...unique.values()], random)
    .slice(0, limit)
    .flatMap(place => {
      const kinds = new Map(
        shuffle(
          [
            ...questionsFor(place.position, mode),
            ...(judgment ? [activePieces(place.position)] : []),
          ],
          random
        ).map(q => [q.kind, q])
      );
      const chosen = [...kinds.values()]
        .sort((a, b) => timesAsked(a) - timesAsked(b))
        .slice(0, questionsEach);
      for (const q of chosen) asked.set(q.kind, timesAsked(q) + 1);
      if (judgment) chosen.push(planQuestion());
      return chosen.map(question => ({place, question}));
    });
}

export function grade({answer}: Question, response: readonly string[]): Grade {
  const missed = answer.filter(a => !response.includes(a));
  const extra = response.filter(r => !answer.includes(r));
  return {correct: !missed.length && !extra.length, missed, extra};
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
