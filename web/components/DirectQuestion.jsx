import FocusButton from './FocusButton';
import StudyLinks, { answerIssue } from './StudyLinks';
import { PageHeading } from './Desk';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  RotateCcw,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMarks, decimal, keyLabel, labFor } from '../lib/format';
import { FigureImages, QuestionPrompt } from './FigureImages';
import MathText from './MathText';
import PracticeQuestionMeta from './PracticeQuestionMeta';

function answerText(answer) {
  if (answer?.alternatives) return answer.alternatives.map(answerText).join(' or ');
  if (Array.isArray(answer)) return answer.join(', ');
  if (answer && typeof answer === 'object') return `${answer.min} to ${answer.max}`;
  return String(answer ?? '');
}

export function Samples() {
  const { questionId } = useParams();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/v1/samples')
      .then(({ data }) => setItems(data))
      .catch((e) => setError(e.message));
  }, []);
  if (questionId) return <DirectQuestion guest id={questionId} />;
  return (
    <main className="wrap stack samples">
      <PageHeading subtitle="Three worked examples. Your answers here stay out of account history.">
        Sample questions
      </PageHeading>
      {error && <p role="alert">{error}</p>}
      {items.map((q, i) => (
        <Link className="card" key={q.id} to={'/samples/' + q.id}>
          <span className="sample-number">{i + 1}</span>
          <div>
            <strong>
              {q.subject} · {q.topic}
            </strong>
            <MathText text={q.text} />
          </div>
          <ChevronRight size={18} />
        </Link>
      ))}
      <Link to="/practice">Open the full practice bank</Link>
    </main>
  );
}

export default function DirectQuestion({ id, query, guest = false }) {
  const base = guest ? '/samples' : '/practice';
  const queryString = query ? '?' + query : '';
  return (
    <main className="wrap practice-solver stack">
      <div className="split">
        <Link to={base + queryString}>
          <ArrowLeft size={17} /> Back to bank
        </Link>
        <FocusButton />
      </div>
      <Question key={id + queryString} id={id} base={base} guest={guest} queryString={queryString} />
    </main>
  );
}

function Question({ id, guest, base, queryString }) {
  const endpoint = guest ? '/api/v1/samples/' : '/api/v1/practice/questions/';
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loadingError, setLoadingError] = useState('');
  const [checking, setChecking] = useState(false);
  const [reload, setReload] = useState(0);
  const [hint, setHint] = useState(false);
  const [report, setReport] = useState('');
  const [sent, setSent] = useState(false);
  const eventId = useRef(crypto.randomUUID());
  async function action(name, body) {
    try {
      await api('/api/v1/practice/questions/' + id + '/' + name, { method: 'POST', body });
      if (name === 'bookmark') setQuestion({ ...question, saved: body.saved });
      else setSent(true);
    } catch (e) {
      setError(e.message);
    }
  }
  const started = useRef(0);
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    window.scrollTo(0, 0);
    api(endpoint + id + queryString)
      .then(({ data }) => {
        if (!active) return;
        setQuestion(data);
        if (!guest)
          api(endpoint + id + '/open', { method: 'POST', body: { eventId: crypto.randomUUID() } }).catch(() =>
            setError('Visit could not be saved. You can still answer.')
          );
        started.current = performance.now();
      })
      .catch((failure) => {
        if (active) setLoadingError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [id, queryString, reload]);

  async function check(event) {
    event.preventDefault();
    if (sending.current || result) return;
    sending.current = true;
    setChecking(true);
    setError('');
    try {
      const seconds = Math.min(86400, Math.floor((performance.now() - started.current) / 1000));
      const { data } = await api(endpoint + id + '/check', {
        method: 'POST',
        body: {
          version: question.version,
          eventId: eventId.current,
          assisted: hint,
          user_answer: answer,
          time_taken_seconds: seconds,
        },
      });
      setResult(data);
      setQuestion((current) => ({
        ...current,
        progress: data.updated_progress || { state: data.is_correct ? 'CORRECT' : 'INCORRECT' },
      }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      sending.current = false;
      setChecking(false);
    }
  }

  function tryAgain() {
    eventId.current = crypto.randomUUID();
    setResult(null);
    setAnswer('');
    setError('');
    started.current = performance.now();
  }

  function questionLink(target) {
    return base + '/' + target + queryString;
  }

  const multiple = question?.question_type === 'MSQ';
  const numerical = question?.question_type === 'NAT';
  const selected = Array.isArray(answer) ? answer : answer ? [answer] : [];
  const official = result ? (result.correct_answer?.alternatives || [result.correct_answer]).flat() : [];
  const hasAnswer = selected.length > 0 && (!numerical || decimal(answer));
  return (
    <>
      {loadingError ? (
        <section className="card">
          <p role="alert" className="error">
            {loadingError}
          </p>
          <button
            className="btn section-gap"
            onClick={() => {
              setLoadingError('');
              setReload((n) => n + 1);
            }}
          >
            Retry question
          </button>
        </section>
      ) : !question ? (
        <p role="status">Loading question…</p>
      ) : (
        <section className="card practice-solver-card" aria-labelledby="direct-question-heading">
          <div className="practice-solver-heading">
            <div className="split solver-title">
              <h1 id="direct-question-heading">{question.taxonomy?.topic || 'Practice question'}</h1>
              {!guest && (
                <button
                  className="solver-tool"
                  aria-pressed={Boolean(question.saved)}
                  onClick={() => action('bookmark', { saved: !question.saved })}
                >
                  <Bookmark size={16} fill={question.saved ? 'currentColor' : 'none'} />
                  {question.saved ? 'Remove bookmark' : 'Save for later'}
                </button>
              )}
            </div>
            <PracticeQuestionMeta question={question} />
            {!question.awardAll && question.negative_marking > 0 && (
              <p className="meta">
                Wrong answer penalty {formatMarks(question.negative_marking)}{' '}
                {question.negative_marking === 1 ? 'mark' : 'marks'}
              </p>
            )}
          </div>
          <QuestionPrompt question={question} className="prompt" />
          {question.awardAll ? (
            <p className="insight">
              The official key awards full marks to everyone. This question is excluded from practice
              accuracy.
            </p>
          ) : (
            <form onSubmit={check}>
              <fieldset
                className={
                  question.content?.paperImage && !numerical
                    ? 'practice-answer-fields paper-choices'
                    : 'practice-answer-fields'
                }
                disabled={checking || Boolean(result)}
              >
                <legend>
                  {numerical
                    ? 'Numerical answer'
                    : multiple
                      ? 'Select all correct options'
                      : 'Select one option'}
                </legend>
                {numerical ? (
                  <input
                    aria-label="Numerical answer"
                    inputMode="decimal"
                    maxLength={100}
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                  />
                ) : (
                  question.options.map((option) => {
                    const checked = selected.includes(option.key);
                    const isOfficial = official.includes(option.key);
                    const style = result
                      ? isOfficial
                        ? ' correct'
                        : checked
                          ? ' incorrect'
                          : ''
                      : checked
                        ? ' selected'
                        : '';
                    return (
                      <div
                        onClick={(e) => {
                          if (!e.target.closest('input,label,button,a'))
                            e.currentTarget.querySelector('input').click();
                        }}
                        className={'practice-choice' + style}
                        key={option.key}
                      >
                        <input
                          id={'practice-choice-' + option.key}
                          aria-labelledby={'practice-label-' + option.key + ' practice-text-' + option.key}
                          type={multiple ? 'checkbox' : 'radio'}
                          name="practice-answer"
                          checked={checked}
                          onChange={(event) =>
                            setAnswer(
                              multiple
                                ? event.target.checked
                                  ? [...selected, option.key]
                                  : selected.filter((key) => key !== option.key)
                                : option.key
                            )
                          }
                        />
                        <label id={'practice-label-' + option.key} htmlFor={'practice-choice-' + option.key}>
                          {option.key}
                        </label>
                        <div
                          className={question.content?.paperImage ? 'sr-only' : 'practice-choice-text'}
                          id={'practice-text-' + option.key}
                        >
                          <MathText text={option.text} expression />
                          <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
                        </div>
                        {result && (isOfficial || checked) && (
                          <span className="meta">{isOfficial ? keyLabel(question) : 'Your selection'}</span>
                        )}
                      </div>
                    );
                  })
                )}
              </fieldset>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {!result && (
                <div className="actions">
                  <button className="btn btn-primary" disabled={!hasAnswer || checking}>
                    {checking ? 'Checking…' : 'Check Answer'}
                  </button>
                  {question.hint && !hint && (
                    <button
                      type="button"
                      className="solver-tool"
                      disabled={checking}
                      onClick={() => setHint(true)}
                    >
                      <Lightbulb size={16} /> Show a hint
                    </button>
                  )}
                </div>
              )}
              {hint && (
                <p role="status" className="insight">
                  {question.hint} · Assisted practice
                </p>
              )}
            </form>
          )}

          {result && (
            <div className={'practice-feedback ' + (result.is_correct ? 'correct' : 'incorrect')}>
              <div className="practice-feedback-title" role="status">
                {result.is_correct ? (
                  <CircleCheck size={22} aria-hidden="true" />
                ) : (
                  <CircleX size={22} aria-hidden="true" />
                )}
                <strong>{result.is_correct ? 'Correct' : 'Incorrect'}</strong>
                <span>
                  {formatMarks(result.marks_awarded)} / {formatMarks(question.marks)} marks
                </span>
              </div>
              <p>
                {keyLabel(question)} <strong>{answerText(result.correct_answer)}</strong>
              </p>
              <MathText text={result.explanation} />
              {!guest && !question.awardAll && (
                <StudyLinks
                  issue={answerIssue(
                    question,
                    answerText(answer),
                    answerText(result.correct_answer),
                    result.explanation
                  )}
                />
              )}
              {result.commonError && <p>Common mistake · {result.commonError}</p>}
              {labFor(question) && (
                <Link className="btn" to={labFor(question)}>
                  Open related lab
                </Link>
              )}
              {result.notes && result.notes !== result.explanation && <MathText text={result.notes} />}
              <button type="button" className="btn" onClick={tryAgain}>
                <RotateCcw size={16} aria-hidden="true" /> Try Again
              </button>
            </div>
          )}

          {!guest && (
            <details className="section-gap">
              <summary>Report a problem</summary>
              {sent ? (
                <p role="status">Sent to the review queue.</p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    action('report', { text: report });
                  }}
                >
                  <label className="field">
                    What needs correcting?
                    <input
                      value={report}
                      minLength={3}
                      maxLength={500}
                      required
                      onChange={(e) => setReport(e.target.value)}
                    />
                  </label>
                  <button className="btn">Send report</button>
                </form>
              )}
            </details>
          )}
          <nav className="practice-solver-navigation" aria-label="Question navigation">
            {question.previous_id && !checking ? (
              <Link className="btn" to={questionLink(question.previous_id)}>
                <ChevronLeft size={18} aria-hidden="true" /> Previous Question
              </Link>
            ) : (
              <button className="btn" disabled>
                <ChevronLeft size={18} aria-hidden="true" /> Previous Question
              </button>
            )}
            {question.next_id && !checking ? (
              <Link className="btn" to={questionLink(question.next_id)}>
                Next Question <ChevronRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <button className="btn" disabled>
                Next Question <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
          </nav>
        </section>
      )}
    </>
  );
}
