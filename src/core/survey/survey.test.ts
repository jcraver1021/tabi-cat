import {expect, it} from 'vitest';
import {createSurvey, grade, INITIAL_KEY, type Question} from '../index.ts';
import {after} from '../testHelpers.ts';

function seeded(seed = 1) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

const places = [
  INITIAL_KEY,
  after('1. e4 d5 2. exd5 Qxd5'),
  after('1. e4 e5 2. d4 exd4 3. Qxd4'),
  after('1. e4 c5 2. d4 cxd4 3. c3 dxc3 4. Nxc3'),
].map(position => ({position}));

it('visits every position once, with different kinds of question', () => {
  const survey = createSurvey({
    places: [...places, places[0]],
    mode: 'visible',
    questionsEach: 2,
    random: seeded(),
  });
  expect(survey).toHaveLength(8);
  expect(new Set(survey.map(i => i.place.position)).size).toBe(4);
  const pairs = survey.map(i => `${i.place.position} ${i.question.kind}`);
  expect(new Set(pairs).size).toBe(8);
});

it('limits the number of positions', () => {
  const options = {places, mode: 'visible', questionsEach: 1} as const;
  expect(createSurvey({...options, limit: 2})).toHaveLength(2);
  expect(createSurvey({...options, limit: 10})).toHaveLength(4);
});

it('spreads the kinds of question', () => {
  const survey = createSurvey({
    places: places.slice(1),
    mode: 'hidden',
    questionsEach: 2,
    random: seeded(),
  });
  // Six questions; some positions cannot supply an unused kind.
  expect(new Set(survey.map(i => i.question.kind)).size).toBeGreaterThanOrEqual(
    5
  );
});

it('grades answers in any order', () => {
  const question: Question = {
    kind: 'undefended',
    text: '',
    input: 'squares',
    answer: ['a1', 'h1'],
  };
  expect(grade(question, ['h1', 'a1'])).toEqual({
    correct: true,
    missed: [],
    extra: [],
  });
  expect(grade(question, ['a1', 'b1'])).toEqual({
    correct: false,
    missed: ['h1'],
    extra: ['b1'],
  });
  expect(grade(question, []).correct).toBe(false);
});

it('adds judgment questions when asked', () => {
  const options = {places, mode: 'visible', questionsEach: 9} as const;
  const kinds = (judgment: boolean) =>
    createSurvey({...options, judgment}).map(i => i.question.kind);
  expect(kinds(false)).not.toContain('plan');
  expect(kinds(true).filter(k => k === 'plan')).toHaveLength(places.length);
  expect(kinds(true)).toContain('active-pieces');
});
