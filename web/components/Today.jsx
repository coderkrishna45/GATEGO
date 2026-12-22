import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BookOpen, Timer, FlaskConical, History } from 'lucide-react';
import { useAuth } from './Auth';
import { api } from '../lib/api';
import { formatClock, formatPercent } from '../lib/format';
import { methods } from '../lib/lab.mjs';
import { saveGuest } from './Labs';

function Resume({ test }) {
  const end = Date.parse(test.startedAt) + test.durationSeconds * 1000;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Link className="resume split" to={'/test/' + test._id}>
      <Timer size={19} />
      {now < end
        ? 'Resume test · Q' + (test.position + 1) + ' · ' + formatClock((end - now) / 1000) + ' left'
        : 'Time is up · View result'}
      <ArrowRight size={18} />
    </Link>
  );
}

export default function Today() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [subject, setSubject] = useState('');
  const [index, setIndex] = useState(0);
  useEffect(() => {
    (state?.saveLab ? saveGuest() : Promise.resolve())
      .then(() => api('/api/v1/analytics/summary'))
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }, []);
  if (!data) return <main className="wrap">{error || 'Preparing your practice…'}</main>;
  const { lab, topics, overall, running } = data;
  const due = lab.due && lab.due <= Date.now();
  const reviews = topics.filter((t) => t.review).sort((a, b) => a.review.dueAt - b.review.dueAt);
  const choices = topics
    .filter((t) => t.nextId && (!subject || subject === t.subject))
    .sort((a, b) => Number(b.recurring) - Number(a.recurring));
  const item = choices.length ? choices[index % choices.length] : null;
  return (
    <main className="wrap stack">
      <div className="split">
        <div>
          <p className="eyebrow">Today · GATE CS</p>
          <h1>Welcome, {user.name.split(' ')[0]}</h1>
        </div>
        <Link to="/profile" className="btn">
          <History size={16} />
          History
        </Link>
      </div>
      {running && <Resume test={running} />}
      {reviews.length > 0 && (
        <section className="card stack">
          <h2>Due for another try · {reviews.length} topics</h2>
          <p>These answers were incorrect at least a week ago. Retries count as practice.</p>
          {reviews.slice(0, 2).map((t) => (
            <div className="split" key={t.review.id}>
              <span>
                {t.subject} · {t.topic}
                {t.review.sample ? ' · Sample' : ''}
              </span>
              <Link className="btn" to={'/practice/' + t.review.id}>
                Retry
              </Link>
            </div>
          ))}
        </section>
      )}
      <div className="lab-grid">
        <section className="card stack feature">
          <span className="eyebrow">
            <FlaskConical size={18} />{' '}
            {due ? 'Due today' : lab.attempts ? 'Continue learning' : 'Optional diagnostic'}
          </span>
          <h2>
            {due
              ? 'Check what stuck'
              : lab.attempts
                ? 'Try a different schedule'
                : 'Can a correct answer hide a mistake?'}
          </h2>
          <p>
            {due
              ? 'Seven days have passed. Check your method on a new schedule without hints.'
              : lab.method && methods[lab.method]
                ? 'You used “' + methods[lab.method] + '”. See how a different arrival changes the result.'
                : 'Predict the average wait. Change one arrival and see exactly where two calculations diverge.'}
          </p>
          <div className="mini-jobs" aria-hidden="true">
            <span>P1</span>
            <span>P2</span>
            <span>P3</span>
          </div>
          <div className="actions">
            <Link className="btn btn-primary" to="/lab">
              {due ? 'Start recall check' : 'Open scheduling lab'} <ArrowRight size={17} />
            </Link>
            {!lab.attempts && <Link to="/practice">Skip to practice</Link>}
          </div>
        </section>
        <section className="card stack">
          <span className="eyebrow">
            <BookOpen size={17} /> From your bank
          </span>
          <label className="field">
            Subject
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setIndex(0);
              }}
            >
              <option value="">All subjects</option>
              {data.subjects.map((s) => (
                <option key={s.subject}>{s.subject}</option>
              ))}
            </select>
          </label>
          {item ? (
            <>
              <h2>{item.topic}</h2>
              <p>
                {item.recurring
                  ? 'You missed multiple independent examples.'
                  : (item.sample ? 'An unseen sample in ' : 'An unseen reviewed exercise in ') +
                    item.subject +
                    '.'}
              </p>
              <div className="actions">
                <Link className="btn" to={'/practice/' + item.nextId}>
                  Solve question
                </Link>
                {choices.length > 1 && (
                  <button className="btn" onClick={() => setIndex((i) => i + 1)}>
                    Swap
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p>No unseen reviewed examples here. Try a wider selection or revisit a question.</p>
              <Link to="/practice" className="btn">
                Browse questions
              </Link>
            </>
          )}
          <Link to="/practice?status=SAVED">Saved questions</Link>
        </section>
      </div>
      <div className="split">
        <h2>Your progress</h2>
        <Link to="/analytics">See details →</Link>
      </div>
      <div className="metrics">
        {[
          ['Answered accuracy', formatPercent(overall.accuracy)],
          ['Completed mocks', overall.completed],
          ['Lab first tries', lab.firstRight + ' / ' + lab.independent],
          ['Delayed checks', lab.retained + ' / ' + lab.delayed],
        ].map(([k, v]) => (
          <div className="stat" key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
    </main>
  );
}
