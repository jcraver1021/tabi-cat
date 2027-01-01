import {beforeEach, expect, it} from 'vitest';
import {INITIAL_KEY, type Question} from '../core/index.ts';
import {useSurvey} from './surveyStore.ts';

const question: Question = {
  kind: 'undefended',
  text: '',
  input: 'squares',
  answer: ['a1'],
};
const place = {
  position: INITIAL_KEY,
  from: INITIAL_KEY,
  start: INITIAL_KEY,
  line: [],
  games: 0,
  cutShort: false,
};
const survey = () => useSurvey.getState();

beforeEach(() =>
  survey().begin({
    orientation: 'white',
    mode: 'visible',
    items: [
      {place, question},
      {place, question},
      {place, question},
    ],
  })
);

it('grades each question once, then moves on', () => {
  survey().answer(['a1'], false);
  survey().answer(['b1'], false);
  expect(survey().results).toHaveLength(1);
  expect(survey()).toMatchObject({index: 0, results: [{correct: true}]});
  survey().next();
  survey().answer([], true);
  expect(survey().results[1]).toMatchObject({
    correct: false,
    missed: ['a1'],
    peeked: true,
  });
});

it('leaves out unreached questions when finished early', () => {
  survey().answer(['a1'], false);
  survey().finish();
  expect(survey()).toMatchObject({index: 1, items: [{question}]});
  expect(survey().items).toHaveLength(1);
});

it('takes the user’s own grade and moves on', () => {
  survey().judge('right', false);
  survey().judge('wrong', true);
  survey().judge('unscored', false);
  expect(survey()).toMatchObject({
    index: 3,
    results: [
      {correct: true, scored: true},
      {correct: false, scored: true, peeked: true},
      {correct: false, scored: false},
    ],
  });
});
