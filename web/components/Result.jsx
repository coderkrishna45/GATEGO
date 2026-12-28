import StudyLinks, { answerIssue } from './StudyLinks';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeading } from './Desk';
import { api } from '../lib/api';
import { useAuth } from './Auth';
import MathText from './MathText';
import { FigureImages, QuestionPrompt } from './FigureImages';
import {
  keyLabel,
  formatClock,
  formatDuration,
  formatMarks,
  formatPercent,
  labFor,
  sourceLabel,
} from '../lib/format';

function answerLabel(answer) {
  if (answer?.alternatives) return answer.alternatives.map(answerLabel).join(' or ');
  if (answer === null || answer === undefined) return 'Unanswered';
  if (Array.isArray(answer)) return answer.join(', ');
  if (typeof answer === 'object') return `${answer.min} to ${answer.max}`;
  return String(answer);
}

function Replay({ test }) {
  const [index, setIndex] = useState(0);
  const events = test.events || [];
  if (!events.length) return <p>No saved events for this attempt.</p>;
  const event = events[index];
  const question = test.questions.find((q) => q.order === event.order);
  const changes = events.slice(0, index + 1).filter((e) => e.order === event.order && e.action === 'Answer');
  return (
    <div className="stack">
      <label className="field">
        Event {index + 1} of {events.length}
        <input
          type="range"
          min="0"
          max={events.length - 1}
          value={index}
          onChange={(e) => setIndex(+e.target.value)}
        />
      </label>
      <div className="actions">
        <button className="btn" disabled={!index} onClick={() => setIndex((i) => i - 1)}>
          Previous event
        </button>
        <button className="btn" disabled={index === events.length - 1} onClick={() => setIndex((i) => i + 1)}>
          Next event
        </button>
      </div>
      <div aria-live="polite">
        <b>
          {formatClock(event.at)} · Q{event.order} · {event.action}
        </b>
        {event.delta != null && (
          <span>
            {' '}
            · {event.delta > 0 ? '+' : ''}
            {formatMarks(event.delta)} marks from this edit
          </span>
        )}
        <QuestionPrompt question={question} />
        <p>Saved answers so far · {changes.map((e) => answerLabel(e.selected)).join(' → ') || 'None'}</p>
      </div>
      {test.eventsTruncated && <p>Showing only the last 2,000 events.</p>}
    </div>
  );
}

function QuestionTimes({ questions, showAll }) {
  const max = Math.max(...questions.map((q) => q.timeTakenSeconds || 0));
  const [hovered, setHovered] = useState('');
  function review(id) {
    showAll();
    requestAnimationFrame(() => {
      const row = document.getElementById('question-' + id);
      if (!row) return;
      row.open = true;
      row.querySelector('summary').focus({ preventScroll: true });
      row.scrollIntoView({ block: 'start' });
    });
  }
  return (
    <section className="card response-map">
      <div className="split">
        <h2>{max ? 'Time per question' : 'Question overview'}</h2>
        <span className="meta">{hovered || 'Select a question to review'}</span>
      </div>
      <div className={'time-bars' + (max ? '' : ' untimed')} onMouseLeave={() => setHovered('')}>
        {questions.map((q) => {
          const state = q.awardAll
            ? 'Credited'
            : q.isCorrect
              ? 'Correct'
              : q.attempted
                ? 'Incorrect'
                : 'Skipped';
          const label = 'Q' + q.order + ' · ' + state + ' · ' + formatDuration(q.timeTakenSeconds);
          return (
            <button
              key={q.id}
              aria-label={label}
              onFocus={() => setHovered(label)}
              onMouseEnter={() => setHovered(label)}
              onBlur={() => setHovered('')}
              onClick={() => review(q.id)}
            >
              <span
                data-status={state}
                style={{ height: max ? Math.max(5, (84 * (q.timeTakenSeconds || 0)) / max) : 14 }}
              />
              {q.order}
            </button>
          );
        })}
      </div>
      <div className="bar-legend">
        <span>Correct</span>
        <span>Incorrect</span>
        <span>Skipped</span>
        {questions.some((q) => q.awardAll) && <span>Credited</span>}
      </div>
    </section>
  );
}

export default function Result() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('All');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/api/v1/tests/${id}`)
      .then(({ data }) => {
        const key = 'draft:' + user.id + ':' + id;
        if (data.status === 'SUBMITTED' && sessionStorage.getItem(key)) {
          sessionStorage.removeItem(key);
          sessionStorage.setItem('expired:' + id, '1');
        }
        setTest(data);
      })
      .catch((error) => setError(error.message));
  }, [id]);

  const { hash } = useLocation();
  useEffect(() => {
    if (!test || !hash.startsWith('#question-')) return;
    const row = document.getElementById(hash.slice(1));
    if (row) {
      row.open = true;
      row.scrollIntoView({ block: 'center' });
    }
  }, [test, hash]);

  async function retry(skipped) {
    setBusy(true);
    setError('');
    try {
      const { data } = await api('/api/v1/tests', {
        method: 'POST',
        body: {
          mode: skipped ? 'SKIPPED_RETRY' : 'INCORRECT_RETRY',
          sourceAttemptId: id,
          count: skipped ? test.counts.unattempted : test.counts.wrong,
          durationMinutes: Math.min(180, 3 * (skipped ? test.counts.unattempted : test.counts.wrong)),
        },
      });
      navigate(`/test/${data.id}`);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  if (!test) return <main className="wrap">{error || 'Loading result…'}</main>;
  if (test.status !== 'SUBMITTED') return <Navigate to={`/test/${id}`} replace />;
  const { score, counts } = test;
  const metrics = [
    ['Score', `${formatMarks(score.obtained)} / ${formatMarks(score.maximum)}`],
    ['Answered accuracy', formatPercent(score.accuracy)],
    ['Correct', counts.correct],
    ['Incorrect', counts.wrong],
    ['Skipped', counts.unattempted],
  ];
  return (
    <main className="wrap">
      <PageHeading index={3}>Test result</PageHeading>
      {sessionStorage.getItem('expired:' + id) && (
        <p className="banner">
          Some edits were unconfirmed. Only answers accepted by the server before submission or expiry count.
        </p>
      )}
      <p>
        {counts.correct + counts.wrong} of {counts.total} attempted ·{' '}
        {test.questions.filter((q) => q.visited || q.attempted).length} opened
      </p>
      <p className="meta">
        Elapsed time {formatDuration(test.timeTakenSeconds)} · Time per question is an estimate and can
        include idle time.
      </p>
      {test.questions.some((q) => q.awardAll) && (
        <p>
          {test.questions.filter((q) => q.awardAll).length} credited to everyone and excluded from accuracy.
        </p>
      )}
      {test.topics?.length > 0 && (
        <details className="card">
          <summary>Marks by topic</summary>
          {test.topics.map((t, i) => (
            <p key={i}>
              {t.subject} · {t.topic} · {formatMarks(t.obtained)} / {formatMarks(t.maximum)} ·{' '}
              {formatPercent(t.accuracy)} answered accuracy
            </p>
          ))}
        </details>
      )}
      <div className="stats">
        {metrics.map(([label, value]) => (
          <div className="stat" key={label}>
            {label}
            <b>{value}</b>
          </div>
        ))}
      </div>
      <div className="actions">
        <Link className="btn" to="/study?tab=mistakes">
          Review mistakes
        </Link>
        <Link className="btn" to="/mock?mode=SPRINT">
          Generate a new sprint
        </Link>
      </div>
      <QuestionTimes questions={test.questions} showAll={() => setFilter('All')} />
      <div className="actions">
        {counts.wrong > 0 && (
          <button className="btn btn-primary" disabled={busy} onClick={() => retry(false)}>
            Practice incorrect questions
          </button>
        )}
        {counts.unattempted > 0 && (
          <button className="btn" disabled={busy} onClick={() => retry(true)}>
            Retry skipped
          </button>
        )}
        <Link className="btn" to="/mock">
          Build another test
        </Link>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <details className="card section-gap">
        <summary>Attempt replay · {test.events?.length || 0} saved events</summary>
        <p className="meta">
          Server times from start. Question times are estimates. Only saved changes are included.
        </p>
        <Replay test={test} />
        <small>
          Blueprint {test.blueprint} · Seed {test.seed}
        </small>
      </details>
      <h2>Question review</h2>
      <div className="tabs">
        {['All', 'Wrong', 'Skipped', 'Marked', 'Slow'].map((v) => (
          <button key={v} onClick={() => setFilter(v)} aria-pressed={filter === v}>
            {v}
          </button>
        ))}
      </div>
      {filter === 'Slow' && (
        <p>
          Above the planned average of {Math.round(test.durationSeconds / counts.total)} sec per question.
        </p>
      )}
      <div className="review-list">
        {test.questions.map((question) => {
          const status = question.awardAll
            ? 'credited'
            : question.isCorrect
              ? 'correct'
              : question.attempted
                ? 'wrong'
                : 'skipped';
          if (
            filter !== 'All' &&
            !(filter === 'Marked'
              ? question.markedForReview
              : filter === 'Slow'
                ? question.timeTakenSeconds > test.durationSeconds / counts.total
                : status === filter.toLowerCase())
          )
            return null;
          const correct = (question.correct_ans?.alternatives || [question.correct_ans]).flat();
          const selected = [question.selected].flat();
          return (
            <details id={'question-' + question.id} key={question.id} className={`review ${status}`}>
              <summary>
                Q{question.order} · {status} · {formatMarks(question.marksAwarded)} marks ·{' '}
                {formatDuration(question.timeTakenSeconds)} {question.markedForReview ? '· Flagged' : ''} ·{' '}
                {question.taxonomy.topic}
              </summary>
              <div className="pills">
                <span className="pill">Question {question.order}</span>
                <span className="pill">{sourceLabel(question)}</span>
                <span className="pill">{status}</span>
                <span className="pill">{formatMarks(question.marksAwarded)} marks</span>
              </div>
              <QuestionPrompt question={question} className="question-text" />
              {!question.generatedCase && (question.updatedSinceAttempt || question.unavailable) && (
                <p className="banner">
                  This question has {question.unavailable ? 'left the bank' : 'changed since this attempt'}.
                  This result and timed retries keep the original version.
                </p>
              )}
              {!question.content?.paperImage &&
                question.options.map((option) => (
                  <div
                    key={option.key}
                    className={`review-option ${correct.includes(option.key) ? 'right' : selected.includes(option.key) ? 'miss' : ''}`}
                  >
                    <strong>{option.key}</strong>
                    <MathText text={option.text} expression />
                    <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
                  </div>
                ))}
              <div className="meta section-gap">
                Your answer <b>{answerLabel(question.selected)}</b> · {keyLabel(question)}{' '}
                <b>{answerLabel(question.correct_ans)}</b>
              </div>
              <MathText text={question.explanation} />
              {question.commonError && <p>{question.commonError}</p>}
              {question.source && <p>{question.source}</p>}
              {question.awardAll ? (
                <p>Marks awarded to everyone. Excluded from learning evidence.</p>
              ) : (
                <div className="actions">
                  <StudyLinks
                    issue={answerIssue(
                      question,
                      answerLabel(question.selected),
                      answerLabel(question.correct_ans),
                      question.explanation
                    )}
                  />
                  {!question.unavailable && (
                    <Link className="btn" to={'/practice/' + question.id}>
                      {question.updatedSinceAttempt ? 'See updated version' : 'Practise again'}
                    </Link>
                  )}
                  {question.generatedCase ? (
                    <Link className="btn" to="/mock?mode=SPRINT">
                      New sprint
                    </Link>
                  ) : (
                    <Link
                      className="btn"
                      to={
                        '/practice?' +
                        new URLSearchParams({ subject: question.taxonomy.subject, status: 'UNSOLVED' })
                      }
                    >
                      New exercise in this subject
                    </Link>
                  )}
                  {labFor(question) && <Link to={labFor(question)}>Open related lab</Link>}
                </div>
              )}
            </details>
          );
        })}
      </div>
    </main>
  );
}
