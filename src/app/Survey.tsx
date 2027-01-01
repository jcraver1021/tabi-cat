import {useState} from 'react';
import {
  createSurvey,
  RULES,
  type BoardMode,
  type QuestionKind,
  type Repertoire,
  type Workspace,
} from '../core/index.ts';
import {KINDS, useEntries, type Entry, type Kind} from './entries.ts';
import {lineText} from './format.ts';
import {QuizBoard, type Mark} from './QuizBoard.tsx';
import {currentKey, useApp} from './store.ts';
import {useSurvey, type Result} from './surveyStore.ts';

const MODES: Record<BoardMode, string> = {
  visible: 'Visible',
  uncolored: 'Uncolored squares',
  hidden: 'Hidden: only the moves are shown',
};

interface Props {
  workspace: Workspace;
  repertoire: Repertoire;
  onExplore: () => void;
}

export function Survey({workspace, repertoire, onExplore}: Props) {
  const {repertoireId, items, index} = useSurvey();
  const openLine = useApp(s => s.openLine);
  const explore = ({start, line}: Entry) => {
    openLine(start, line);
    onExplore();
  };

  if (!items.length || repertoireId !== repertoire.id)
    return <Setup workspace={workspace} repertoire={repertoire} />;
  if (index >= items.length) return <Summary onExplore={explore} />;
  return <Quiz key={index} onExplore={explore} />;
}

function Setup({workspace, repertoire}: Omit<Props, 'onExplore'>) {
  const {begin, items, results} = useSurvey();
  const position = useApp(currentKey);
  const [kinds, setKinds] = useState<Kind[]>(['holes', 'ends']);
  const [below, setBelow] = useState(false);
  const [limit, setLimit] = useState(10);
  const [questionsEach, setQuestionsEach] = useState(3);
  const [mode, setMode] = useState<BoardMode>('visible');

  const entries = useEntries(
    workspace,
    repertoire,
    below ? position : undefined
  );
  const places = kinds.flatMap(k => entries[k]);

  return (
    <form
      className="survey-setup"
      onSubmit={e => {
        e.preventDefault();
        begin({
          repertoireId: repertoire.id,
          orientation: repertoire.side,
          mode,
          items: createSurvey({
            places,
            mode,
            questionsEach,
            limit: limit || undefined,
          }),
        });
      }}
    >
      <h2>New survey</h2>
      {results.length < items.length && (
        <p className="help">
          This replaces the survey in progress on another repertoire.
        </p>
      )}
      <fieldset>
        <legend>Positions</legend>
        {(Object.keys(KINDS) as Kind[]).map(k => (
          <label key={k} title={KINDS[k].help}>
            <input
              type="checkbox"
              checked={kinds.includes(k)}
              onChange={e =>
                setKinds(
                  e.target.checked ? [...kinds, k] : kinds.filter(x => x !== k)
                )
              }
            />{' '}
            {KINDS[k].label} {entries[k].length}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={below}
            onChange={e => setBelow(e.target.checked)}
          />{' '}
          Only from the position in Explore
        </label>
      </fieldset>
      <label>
        How many{' '}
        <select value={limit} onChange={e => setLimit(Number(e.target.value))}>
          <option value={10}>10 at random</option>
          <option value={25}>25 at random</option>
          <option value={0}>All</option>
        </select>
      </label>
      <label>
        Questions for each{' '}
        <select
          value={questionsEach}
          onChange={e => setQuestionsEach(Number(e.target.value))}
        >
          {[1, 2, 3, 5].map(n => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Board{' '}
        <select
          value={mode}
          onChange={e => setMode(e.target.value as BoardMode)}
        >
          {(Object.keys(MODES) as BoardMode[]).map(m => (
            <option key={m} value={m}>
              {MODES[m]}
            </option>
          ))}
        </select>
      </label>
      <button disabled={!places.length}>Start</button>
      {!places.length && <p className="help">No positions chosen.</p>}
    </form>
  );
}

/** Keyed by question, so the response starts empty each time. */
function Quiz({onExplore}: {onExplore: (place: Entry) => void}) {
  const {items, index, results, orientation, mode, answer, next, finish} =
    useSurvey();
  const [response, setResponse] = useState<readonly string[]>([]);
  const [peeked, setPeeked] = useState(false);
  const {place, question} = items[index];
  const result: Result | undefined = results[index];
  const {rule} = RULES[question.kind];

  const toggle = (value: string) =>
    setResponse(
      response.includes(value)
        ? response.filter(r => r !== value)
        : question.input === 'one'
          ? [value]
          : [...response, value]
    );

  const marks = new Map<string, Mark>(response.map(r => [r, 'chosen']));
  if (result) {
    for (const value of response) marks.set(value, 'right');
    for (const value of result.missed) marks.set(value, 'missed');
    for (const value of result.extra) marks.set(value, 'wrong');
  }

  return (
    <main className="quiz">
      <section>
        <QuizBoard
          position={place.position}
          orientation={orientation}
          lastMove={place.line.at(-1)}
          mode={result || peeked ? 'visible' : mode}
          marks={marks}
          onSquare={
            question.input === 'squares' && !result ? toggle : undefined
          }
        />
        <p className="line">{lineText(place.start, place.line)}</p>
      </section>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (result) next();
          else answer(response, peeked);
        }}
      >
        <p className="help">
          Question {index + 1} of {items.length}
        </p>
        <h2>{question.text}</h2>
        {rule && <p className="help">{rule}</p>}
        {question.input === 'squares' ? (
          !result && <p>Click the squares on the board.</p>
        ) : (
          <div className="toolbar">
            {question.options.map(option => (
              <button
                key={option}
                type="button"
                className={marks.get(option)}
                aria-pressed={response.includes(option)}
                disabled={!!result}
                onClick={() => toggle(option)}
              >
                {option}
              </button>
            ))}
          </div>
        )}
        {result && <Feedback result={result} />}
        <div className="toolbar">
          <button>
            {result ? 'Next' : response.length ? 'Check' : 'I don’t know'}
          </button>
          {mode !== 'visible' && !peeked && !result && (
            <button type="button" onClick={() => setPeeked(true)}>
              Show the board
            </button>
          )}
          {result && (
            <button type="button" onClick={() => onExplore(place)}>
              Explore this position
            </button>
          )}
          <button type="button" onClick={finish}>
            Finish now
          </button>
        </div>
      </form>
    </main>
  );
}

function Feedback({result}: {result: Result}) {
  const {correct, missed, extra, item} = result;
  return (
    <div role="status">
      <p className={correct ? 'prepared' : 'problem'}>
        {correct ? 'Correct' : 'Not quite'}
      </p>
      {!correct && <p>Answer: {item.question.answer.join(', ')}</p>}
      {missed.length > 0 && extra.length > 0 && (
        <p>Wrongly chosen: {extra.join(', ')}</p>
      )}
    </div>
  );
}

function Summary({onExplore}: {onExplore: (place: Entry) => void}) {
  const {repertoireId, orientation, mode, results, begin, clear} = useSurvey();
  const wrong = results.filter(r => !r.correct);
  const peeks = results.filter(r => r.peeked).length;
  const kinds = new Map<QuestionKind, Result[]>();
  for (const result of results) {
    const {kind} = result.item.question;
    kinds.set(kind, [...(kinds.get(kind) ?? []), result]);
  }

  return (
    <main className="page">
      <section>
        <h2>
          {results.length - wrong.length} of {results.length} correct
        </h2>
        {peeks > 0 && (
          <p className="help">Board shown before answering: {peeks}</p>
        )}
        <div className="toolbar">
          {wrong.length > 0 && (
            <button
              onClick={() =>
                begin({
                  repertoireId,
                  orientation,
                  mode,
                  items: wrong.map(r => r.item),
                })
              }
            >
              Retry {wrong.length} missed
            </button>
          )}
          <button onClick={clear}>New survey</button>
        </div>
      </section>
      <section>
        <h3>By kind</h3>
        <ul>
          {[...kinds].map(([kind, asked]) => (
            <li key={kind}>
              {RULES[kind].title}{' '}
              <span className="count">
                {asked.filter(r => r.correct).length} of {asked.length}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {wrong.length > 0 && (
        <section>
          <h3>Missed</h3>
          <ul>
            {wrong.map(({item, response}, i) => (
              <li key={i}>
                <button onClick={() => onExplore(item.place)}>Explore</button>{' '}
                {item.question.text}{' '}
                <span className="count">
                  {item.question.answer.join(', ')}; you answered{' '}
                  {response.join(', ') || 'nothing'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
