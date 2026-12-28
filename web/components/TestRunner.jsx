import { useEffect, useRef, useState } from 'react';
import { Calculator as CalculatorIcon, Flag, PanelLeft, Timer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import MathText from './MathText';
import { FigureImages, QuestionPrompt } from './FigureImages';
import { formatClock, formatMarks, isAnswered, sourceLabel } from '../lib/format';

import { useAuth } from './Auth';
import { attemptSession } from '../lib/attempt';
import Dialog, { Calculator } from './Dialog';

const desktopQuery = '(min-width: 821px)';

export default function TestRunner({ id }) {
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const { user } = useAuth();
  const key = 'draft:' + user.id + ':' + id;
  const [remaining, setRemaining] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Connecting…');
  const [confirming, setConfirming] = useState(false);
  const [calculator, setCalculator] = useState(false);
  const [drawer, setDrawer] = useState(() => window.matchMedia(desktopQuery).matches);
  useEffect(() => {
    const desktop = window.matchMedia(desktopQuery);
    const update = () => setDrawer(desktop.matches);
    desktop.addEventListener('change', update);
    return () => desktop.removeEventListener('change', update);
  }, []);
  const [submitting, setSubmitting] = useState(false);
  const session = useRef(null);
  const deadline = useRef(0);
  const started = useRef(0);
  const finishing = useRef(false);
  const clock = () => Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
  function result() {
    if (sessionStorage.getItem(key)) sessionStorage.setItem('expired:' + id, '1');
    sessionStorage.removeItem(key);
    navigate('/test/' + id + '/result', { replace: true });
  }
  useEffect(() => {
    let active = true;
    api('/api/v1/tests/' + id)
      .then(({ data }) => {
        if (!active) return;
        if (data.status === 'SUBMITTED') return result();
        const local = attemptSession(data, key, setStatus);
        session.current = local;
        const q = data.questions[local.position];
        setAnswers({ ...local.answers, [q.id]: { ...local.answers[q.id], visited: true } });
        setIndex(local.position);
        started.current = performance.now();
        deadline.current = Date.now() + data.remainingMs;
        setRemaining(clock());
        setTest(data);
        if (clock() && !local.answers[q.id]?.visited && !local.pending) local.change(local.position, {});
        else local.flush();
      })
      .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, [id]);

  function writeAnswer(questionId, patch, next = index) {
    if (!clock() || finishing.current || status.startsWith('Conflict')) return;
    const old = answers[questionId] || {};
    const seconds = Math.floor((performance.now() - started.current) / 1000);
    started.current += seconds * 1000;
    const update = {
      ...patch,
      timeTakenSeconds: Math.min(test.durationSeconds, (old.timeTakenSeconds || 0) + seconds),
    };
    setAnswers((prev) => {
      const changed = { ...prev, [questionId]: { ...prev[questionId], ...update } };
      const id = test.questions[next].id;
      changed[id] = { ...changed[id], visited: true };
      return changed;
    });
    session.current.change(index, update, next);
  }

  function jump(next) {
    if (next < 0 || next >= test.questions.length) return;
    writeAnswer(question.id, {}, next);
    if (clock() && !finishing.current && !status.startsWith('Conflict')) setIndex(next);
    if (!window.matchMedia(desktopQuery).matches) setDrawer(false);
    window.scrollTo(0, 0);
  }

  async function submit() {
    if (finishing.current) return;
    const local = session.current;
    setConfirming(false);
    if (clock() && Object.keys(local.state.incomplete).length) {
      const q = test.questions.find((q) => q.id in local.state.incomplete);
      jump(q.order - 1);
      return setError('Enter a valid decimal or clear the unfinished number before submitting.');
    }
    if (clock()) writeAnswer(question.id, {});
    finishing.current = true;
    setSubmitting(true);
    setError('');
    try {
      if (clock() && !(await local.flush())) throw new Error('Resolve pending saves before submitting.');
      const { data } = await api('/api/v1/tests/' + id + '/submit', {
        method: 'POST',
        body: { revision: local.state.revision },
      });
      if (data.status === 'SUBMITTED') result();
    } catch (e) {
      finishing.current = false;
      setSubmitting(false);
      setError(e.message);
    }
  }

  useEffect(() => {
    if (remaining !== 0 || !test || submitting || !error) return;
    const retry = setTimeout(() => submit(), 5000);
    return () => clearTimeout(retry);
  }, [remaining, test, submitting, error]);
  useEffect(() => {
    if (!test) return;
    const timer = setInterval(() => setRemaining(clock()), 250);
    function guard(event) {
      if (!session.current.pending || !clock()) return;
      event.preventDefault();
      event.returnValue = true;
    }
    async function sync() {
      if (document.hidden || finishing.current) return;
      if (!clock()) return submit();
      await session.current.flush();
      try {
        const { data } = await api('/api/v1/tests/' + id);
        if (data.status === 'SUBMITTED') return result();
        setError('');
        deadline.current = Date.now() + data.remainingMs;
      } catch {
        setError('Cannot sync time. Reconnect to confirm your test.');
      }
    }
    window.addEventListener('beforeunload', guard);
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', guard);
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [test]);
  useEffect(() => {
    if (remaining === 0 && test) {
      setCalculator(false);
      submit();
    }
  }, [remaining, test]);
  useEffect(() => {
    function keys(e) {
      if (
        !test ||
        document.querySelector('dialog[open]') ||
        e.target.matches('input,textarea,select') ||
        e.altKey
      )
        return;
      if (e.key === 'ArrowRight') jump(index + 1);
      if (e.key === 'ArrowLeft') jump(index - 1);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  if (!test) return <main className="wrap">{error || 'Loading the test…'}</main>;
  const question = test.questions[index];
  const visited = Object.values(answers).filter((a) => a.visited);
  const unanswered = test.questions.filter((q) => !isAnswered(answers[q.id]?.selected)).length;
  const warn = remaining <= Math.min(300, Math.floor(test.durationSeconds / 5));
  const selected = answers[question.id]?.selected;
  const marked = Boolean(answers[question.id]?.markedForReview);
  const path = [question.taxonomy?.subject, question.taxonomy?.chapter, question.taxonomy?.topic]
    .filter(Boolean)
    .join(' / ');

  return (
    <>
      <header className="exam-head">
        <button
          className="btn"
          onClick={async () => {
            writeAnswer(question.id, {});
            if ((await session.current.flush()) && !session.current.pending) navigate('/');
          }}
        >
          Save & exit
        </button>
        <button
          className="btn"
          onClick={() => setDrawer(!drawer)}
          aria-expanded={drawer}
          aria-controls="test-palette"
          title="Toggle question list"
        >
          <PanelLeft size={16} />Q{index + 1} / {test.delivered}
        </button>
        <button className="btn" onClick={() => setCalculator(true)}>
          <CalculatorIcon size={16} />
          Calculator
        </button>
        <strong className={'timer' + (warn ? ' low' : '')}>
          {' '}
          <Timer size={18} /> {formatClock(remaining)}
        </strong>
        <button
          aria-live="polite"
          className="save-state"
          data-unsaved={status.startsWith('Unsaved')}
          onClick={() => session.current.flush()}
        >
          {status}
        </button>
      </header>
      {status.startsWith('Conflict') && (
        <p className="banner" role="alert">
          Changes paused.{' '}
          <button
            className="btn"
            onClick={() => {
              if (confirm('Discard this tab’s pending edits and load the server copy?')) {
                session.current.discard();
                location.reload();
              }
            }}
          >
            Review server copy
          </button>
        </p>
      )}
      <main className={'test-shell' + (drawer ? ' open' : '')}>
        {calculator && <Calculator close={() => setCalculator(false)} />}
        <aside id="test-palette" className="palette">
          <p className="palette-title">
            {test.delivered - unanswered} answered · {visited.length} opened
          </p>
          <div className="track">
            <span style={{ width: ((test.delivered - unanswered) * 100) / test.delivered + '%' }} />
          </div>
          <div className="palette-grid">
            {test.questions.map((item, itemIndex) => {
              const state = answers[item.id] || {};
              const classes = ['dot', state.visited ? 'visited' : ''];
              const label =
                'Question ' +
                item.order +
                ', ' +
                (isAnswered(state.selected) ? 'answered' : state.visited ? 'opened' : 'unseen') +
                (state.markedForReview ? ', flagged' : '');
              if (itemIndex === index) classes.push('current');
              if (isAnswered(state.selected)) classes.push('answered');
              if (state.markedForReview) classes.push('review');
              return (
                <button
                  key={item.id}
                  type="button"
                  className={classes.join(' ')}
                  aria-label={label}
                  title={label}
                  aria-current={itemIndex === index}
                  onClick={() => jump(itemIndex)}
                >
                  {item.order}
                  {state.markedForReview && <Flag size={11} fill="currentColor" />}
                </button>
              );
            })}
          </div>
          <div className="palette-key">
            <span>
              <i className="answered" />
              Answered
            </span>
            <span>
              <i className="visited" />
              Opened
            </span>
            <span>
              <i />
              Unseen
            </span>
            <span>
              <Flag size={13} />
              Review
            </span>
          </div>
        </aside>

        <section className="question-card">
          {test.delivered < test.requested && (
            <p className="banner">
              You asked for {test.requested}. {test.delivered} published questions matched, so this test has{' '}
              {test.delivered}.
            </p>
          )}
          <div className="q-top">
            <div>
              <div className="pills">
                <span className="pill">{sourceLabel(question)}</span>
                <span className="pill">{question.question_type}</span>
                <span className="pill">
                  {question.marks} mark{question.marks === 1 ? '' : 's'}
                </span>
                {question.negative_marking > 0 && (
                  <span className="pill">−{formatMarks(question.negative_marking)}</span>
                )}
              </div>
              {!['PAPER', 'FULL'].includes(test.mode) && <p className="meta">{path}</p>}
            </div>
          </div>
          {warn && (
            <p role="status" className="banner">
              {remaining
                ? 'Time is running low. Only answers saved before the deadline will count.'
                : 'Time is up. Reconnect to see the result.'}
            </p>
          )}
          <QuestionPrompt question={question} className="prompt" />

          {question.question_type === 'NAT' ? (
            <div className="field">
              <label htmlFor="nat">Numerical answer</label>
              <input
                id="nat"
                maxLength={100}
                disabled={!remaining || submitting}
                onBlur={() => session.current.flush()}
                inputMode="decimal"
                value={selected ?? ''}
                onChange={(event) => writeAnswer(question.id, { selected: event.target.value })}
              />
            </div>
          ) : (
            <div className={question.content?.paperImage ? 'choices paper-choices' : 'choices'}>
              {question.options.map((option) => {
                const active =
                  question.question_type === 'MSQ'
                    ? Array.isArray(selected) && selected.includes(option.key)
                    : selected === option.key;
                return (
                  <div
                    key={option.key}
                    onClick={(event) => {
                      if (!event.target.closest('button,a,dialog') && !window.getSelection()?.toString())
                        event.currentTarget.querySelector('.choice-hit').click();
                    }}
                    className={`choice${active ? ' selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="choice-hit"
                      disabled={!remaining || submitting}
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
                    <div
                      id={'choice-' + option.key}
                      className={question.content?.paperImage ? 'sr-only' : 'choice-body'}
                    >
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
              aria-pressed={marked}
              onClick={() => writeAnswer(question.id, { markedForReview: !marked })}
            >
              <Flag size={15} /> {marked ? 'Marked for review' : 'Mark for review'}
            </button>
            <div className="actions" style={{ marginTop: 0 }}>
              <button type="button" className="btn" disabled={index === 0} onClick={() => jump(index - 1)}>
                Previous
              </button>
              {index < test.questions.length - 1 ? (
                <button type="button" className="btn btn-primary" onClick={() => jump(index + 1)}>
                  Next
                </button>
              ) : null}
              <button
                type="button"
                className={index === test.questions.length - 1 ? 'btn btn-primary' : 'btn'}
                disabled={submitting}
                onClick={() => setConfirming(true)}
              >
                Submit
              </button>
            </div>
          </div>
        </section>

        {confirming && (
          <Dialog title="Submit this test?" close={() => setConfirming(false)}>
            <p className="meta">
              {unanswered === 0
                ? 'Every question has an answer.'
                : `${unanswered} question${unanswered === 1 ? ' is' : 's are'} still unanswered. Unanswered questions score zero.`}
            </p>
            <p className="meta">
              {visited.length} of {test.questions.length} opened.
            </p>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setConfirming(false)}>
                Keep going
              </button>
              <button type="button" className="btn btn-primary" disabled={submitting} onClick={submit}>
                {submitting ? 'Scoring…' : 'Submit'}
              </button>
            </div>
          </Dialog>
        )}
      </main>
    </>
  );
}
