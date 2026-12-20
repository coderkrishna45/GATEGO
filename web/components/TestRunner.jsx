import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import MathText from './MathText';
import { FigureImages } from './FigureImages';
import { formatClock, formatMarks, isAnswered, sourceLabel } from '../lib/format';

function toPayload(map) {
  return Object.entries(map).map(([questionId, value]) => ({
    questionId,
    selected: value.selected ?? null,
    markedForReview: Boolean(value.markedForReview),
    timeTakenSeconds: value.timeTakenSeconds || 0,
  }));
}

export default function TestRunner({ id }) {
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [visited, setVisited] = useState([]);
  const [remaining, setRemaining] = useState(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const answersRef = useRef({});
  const submittedRef = useRef(false);
  const saveTimer = useRef(null);
  const saveRequest = useRef(Promise.resolve());
  const questionClock = useRef(null);
  const deadline = useRef(null);

  function syncClock(seconds) {
    deadline.current = Date.now() + seconds * 1000;
    setRemaining(seconds);
  }

  useEffect(() => {
    let ignore = false;
    api(`/api/v1/tests/${id}`)
      .then((result) => {
        if (ignore) return;
        if (result.data.status === 'SUBMITTED') {
          navigate(`/test/${id}/result`, { replace: true });
          return;
        }
        const map = {};
        for (const answer of result.data.answers || []) {
          map[answer.questionId] = {
            selected: answer.selected,
            markedForReview: Boolean(answer.markedForReview),
            timeTakenSeconds: answer.timeTakenSeconds,
          };
        }
        answersRef.current = map;
        setAnswers(map);
        syncClock(result.data.remainingSeconds);
        setTest(result.data);
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [id, navigate]);

  useEffect(() => {
    if (!test) return undefined;
    const timer = setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))), 500);
    return () => clearInterval(timer);
  }, [test]);

  useEffect(() => {
    if (!test) return;
    const question = test.questions[index];
    if (!question) return;
    setVisited((current) => (current.includes(question.id) ? current : [...current, question.id]));
    questionClock.current = { id: question.id, started: Date.now() };
    return () => recordQuestionTime();
  }, [test, index]);

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible' || submittedRef.current) return;
      api(`/api/v1/tests/${id}`)
        .then((result) => {
          if (result.data.status === 'SUBMITTED') {
            navigate(`/test/${id}/result`, { replace: true });
            return;
          }
          syncClock(result.data.remainingSeconds);
        })
        .catch(() => {});
    }
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [id, navigate]);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowRight') setIndex((value) => Math.min((test?.questions.length || 1) - 1, value + 1));
      if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [test]);

  const question = test?.questions?.[index];
  const unanswered = useMemo(() => {
    if (!test) return 0;
    return test.questions.filter((item) => !isAnswered(answers[item.id]?.selected)).length;
  }, [test, answers]);

  function scheduleSave(next) {
    answersRef.current = next;
    setAnswers(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      if (submittedRef.current) return;
      saveRequest.current = saveRequest.current.then(async () => {
        if (submittedRef.current) return;
        await api(`/api/v1/tests/${id}`, { method: 'PATCH', body: { answers: toPayload(answersRef.current) } });
        setError('');
      }).catch((error) => { if (!submittedRef.current) setError(error.message); });
    }, 350);
  }

  function writeAnswer(questionId, patch) {
    const current = answersRef.current[questionId] || {};
    scheduleSave({
      ...answersRef.current,
      [questionId]: { ...current, ...patch },
    });
  }

  function recordQuestionTime() {
    const current = questionClock.current;
    if (!current) return;
    const previous = answersRef.current[current.id] || {};
    answersRef.current = { ...answersRef.current, [current.id]: {
      ...previous, timeTakenSeconds: (previous.timeTakenSeconds || 0) + Math.floor((Date.now() - current.started) / 1000),
    } };
    questionClock.current = { ...current, started: Date.now() };
  }

  async function submit() {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setConfirming(false);
    clearTimeout(saveTimer.current);
    try {
      recordQuestionTime();
      await saveRequest.current;
      await api(`/api/v1/tests/${id}/submit`, {
        method: 'POST',
        body: { answers: toPayload(answersRef.current) },
      });
      navigate(`/test/${id}/result`);
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      setError(err.message);
    }
  }

  useEffect(() => {
    if (remaining === 0 && test && !submittedRef.current) submit();
  }, [remaining, test]);

  if (error && !test) {
    return <main className="wrap"><p className="error">{error}</p></main>;
  }
  if (!test || !question) {
    return <main className="wrap"><section className="card">Loading the test…</section></main>;
  }

  const selected = answers[question.id]?.selected;
  const marked = Boolean(answers[question.id]?.markedForReview);
  const path = [question.taxonomy?.subject, question.taxonomy?.chapter, question.taxonomy?.topic].filter(Boolean).join(' / ');

  return (
    <main className="test-shell">
      <aside className="palette">
        <p className="palette-title">{test.delivered} questions</p>
        <div className="palette-grid">
          {test.questions.map((item, itemIndex) => {
            const state = answers[item.id] || {};
            const classes = ['dot'];
            if (itemIndex === index) classes.push('current');
            if (isAnswered(state.selected)) classes.push('answered');
            if (state.markedForReview) classes.push('review');
            return (
              <button
                key={item.id}
                type="button"
                className={classes.join(' ')}
                aria-label={`Question ${item.order}`}
                onClick={() => setIndex(itemIndex)}
              >
                {item.order}
              </button>
            );
          })}
        </div>
      </aside>

      <section className="question-card">
        {test.delivered < test.requested && (
          <p className="banner">
            You asked for {test.requested}. {test.delivered} published questions matched, so this test has {test.delivered}.
          </p>
        )}
        <div className="q-top">
          <div>
            <div className="pills">
              <span className="pill">{sourceLabel(question)}</span>
              <span className="pill">{question.question_type}</span>
              <span className="pill">{question.marks} mark{question.marks === 1 ? '' : 's'}</span>
              {question.negative_marking > 0 && <span className="pill">−{formatMarks(question.negative_marking)}</span>}
            </div>
            <p className="meta" style={{ marginBottom: 0 }}>{path}</p>
          </div>
          <div className={`timer${remaining !== null && remaining <= 300 ? ' low' : ''}`} aria-live="polite">
            {formatClock(remaining || 0)}
          </div>
        </div>

        {remaining > 0 && remaining <= 300 && <p className="banner timer-warning">5-minute warning: your test will be submitted automatically when the timer reaches zero.</p>}
        <MathText className="prompt" text={question.content?.text} />
        <FigureImages content={question.content} />

        {question.question_type === 'NAT' ? (
          <div className="field">
            <label htmlFor="nat">Numerical answer</label>
            <input
              id="nat"
              inputMode="decimal"
              value={selected ?? ''}
              onChange={(event) => writeAnswer(question.id, { selected: event.target.value })}
            />
          </div>
        ) : (
          <div className="choices">
            {question.options.map((option) => {
              const active = question.question_type === 'MSQ'
                ? Array.isArray(selected) && selected.includes(option.key)
                : selected === option.key;
              return (
                <div key={option.key} className={`choice${active ? ' selected' : ''}`}>
                  <button
                    type="button"
                    className="choice-hit"
                    aria-pressed={active}
                    aria-labelledby={'choice-' + option.key}
                    onClick={() => {
                      if (question.question_type === 'MSQ') {
                        const list = Array.isArray(selected) ? selected : [];
                        const next = list.includes(option.key)
                          ? list.filter((key) => key !== option.key)
                          : [...list, option.key];
                        writeAnswer(question.id, { selected: next });
                        return;
                      }
                      writeAnswer(question.id, { selected: selected === option.key ? null : option.key });
                    }}
                  />
                  <span className="key">{option.key}</span>
                  <div id={'choice-' + option.key} className="choice-body">
                    <span className="sr-only">Option {option.key}</span>
                    <MathText text={option.text} expression />
                    <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {question.question_type === 'MSQ' && <p className="meta">Select every correct option.</p>}
        {error && <p className="error">{error}</p>}

        <div className="q-bottom">
          <button
            type="button"
            className="btn"
            onClick={() => writeAnswer(question.id, { markedForReview: !marked })}
          >
            {marked ? 'Marked for review' : 'Mark for review'}
          </button>
          <div className="actions" style={{ marginTop: 0 }}>
            <button type="button" className="btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
            {index < test.questions.length - 1 ? (
              <button type="button" className="btn" onClick={() => setIndex(index + 1)}>Next</button>
            ) : null}
            <button type="button" className="btn btn-primary" disabled={submitting} onClick={() => setConfirming(true)}>
              Submit
            </button>
          </div>
        </div>
      </section>

      {confirming && (
        <div className="modal-back" role="presentation">
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="submit-title">
            <h2 id="submit-title">Submit this test?</h2>
            <p className="meta">
              {unanswered === 0
                ? 'Every question has an answer.'
                : `${unanswered} question${unanswered === 1 ? ' is' : 's are'} still unanswered. Unanswered questions score zero.`}
            </p>
            <p className="meta">{visited.length} of {test.questions.length} opened.</p>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setConfirming(false)}>Keep going</button>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={submit}>
                {submitting ? 'Scoring…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
