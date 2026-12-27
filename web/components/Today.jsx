import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Desk from './Desk';
import { SubjectChart } from './StudyCharts';
import {
  ArrowRight,
  ChevronRight,
  Timer,
  FlaskConical,
  Layers,
  RefreshCw,
  Bookmark,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from './Auth';
import { dayStats, studySummary } from './Activity';
import { formatClock } from '../lib/format';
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
  const [review, setReview] = useState(false);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    (state?.saveLab ? saveGuest() : Promise.resolve())
      .then(studySummary)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }, []);
  if (!data) return <main className="wrap">{error || 'Preparing your practice…'}</main>;
  const { lab, topics, running } = data;
  const today = dayStats(data.activity);
  const due = lab.due && lab.due <= Date.now();
  const reviews = topics.filter((t) => t.review).sort((a, b) => a.review.dueAt - b.review.dueAt);
  const choices = topics
    .filter((t) => t.nextId && (!subject || subject === t.subject))
    .sort((a, b) => Number(b.recurring) - Number(a.recurring));
  const queue = review ? reviews : choices.slice(index).concat(choices.slice(0, index)).slice(0, 3);
  return (
    <main className="wrap stack today">
      <Desk user={user} data={data} />
      {running && <Resume test={running} />}
      <div className="card daily-strip">
        <strong>Today</strong>
        {today.reviews > 0 && (
          <Link to="/study">
            {today.reviews} study {today.reviews === 1 ? 'review' : 'reviews'}
          </Link>
        )}
        <span>{today.practice + today.testAnswers} answered</span>
        <span>
          {today.predictions} lab {today.predictions === 1 ? 'prediction' : 'predictions'}
        </span>
        <span>
          {today.mocks} {today.mocks === 1 ? 'mock' : 'mocks'} submitted
        </span>
        <Link to="/analytics">
          All progress <ArrowRight size={15} />
        </Link>
      </div>
      <div className="lab-grid">
        <div className="stack">
          <section className="card stack study-list">
            <div className="split">
              <h2>Today’s practice</h2>
              <div className="tabs">
                <button aria-pressed={!review} onClick={() => setReview(false)}>
                  Suggested
                </button>
                <button aria-pressed={review} onClick={() => setReview(true)}>
                  Due for review · {reviews.length}
                </button>
              </div>
            </div>
            {review ? (
              <p className="meta">
                Retry questions you missed at least a week ago. Retries count as practice.
              </p>
            ) : (
              <div className="split">
                <select
                  aria-label="Subject"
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
                {choices.length > 3 && (
                  <button className="btn" onClick={() => setIndex((i) => (i + 3) % choices.length)}>
                    <RefreshCw size={15} /> Swap
                  </button>
                )}
              </div>
            )}
            <div>
              {queue.map((t) => (
                <Link
                  key={review ? t.review.id : t.nextId}
                  className="study-row"
                  to={'/practice/' + (review ? t.review.id : t.nextId)}
                >
                  {review ? <RotateCcw size={19} /> : <Layers size={19} />}
                  <div>
                    <strong>{t.topic}</strong>
                    <small>
                      {t.subject}
                      {(review ? t.review.sample : t.sample) ? ' · Sample' : ''}
                      {t.recurring ? ' · Recurring mistakes' : ''}
                    </small>
                  </div>
                  <ChevronRight size={17} />
                </Link>
              ))}
              {!queue.length && (
                <p>
                  {review ? (
                    'No reviews due today.'
                  ) : (
                    <>
                      You’ve covered this selection. <Link to="/study?tab=workshops">Try a paired case</Link>{' '}
                      or <Link to="/mock?mode=SPRINT">generate a timed set</Link>.
                    </>
                  )}
                </p>
              )}
            </div>
            <div className="split">
              <Link to="/practice">
                All questions <ArrowRight size={15} />
              </Link>
              <Link to="/practice?status=SAVED">
                <Bookmark size={15} /> Saved questions
              </Link>
            </div>
          </section>
          <SubjectChart subjects={data.subjects} />
        </div>
        <div className="stack">
          <section className="mountain">
            <span className="eyebrow">
              <FlaskConical size={16} />
              {due ? 'Due today' : lab.attempts ? 'Continue learning' : 'Guided lab'}
            </span>
            <h2>{due ? 'Check what stuck' : 'CPU scheduling'}</h2>
            <p>
              {due
                ? 'Try a new schedule without hints for your seven-day check.'
                : lab.method && methods[lab.method]
                  ? 'You used “' + methods[lab.method] + '”. Try another arrival pattern.'
                  : 'Predict the average wait, then see how a single arrival changes it.'}
            </p>
            <Link to="/lab">
              {due ? 'Start recall check' : 'Open scheduling lab'} <ArrowRight size={16} />
            </Link>
          </section>
          <section className="card stack lab-record">
            <h2>Lab history</h2>
            <div className="split">
              Unaided first tries correct{' '}
              <b>
                {lab.firstRight} / {lab.independent}
              </b>
            </div>
            <div className="split">
              Steps corrected <b>{lab.corrections}</b>
            </div>
            <div className="split">
              Recall checks correct{' '}
              <b>
                {lab.retained} / {lab.delayed}
              </b>
            </div>
            {lab.due && <p className="meta">Next recall check · {new Date(lab.due).toLocaleDateString()}</p>}
          </section>
        </div>
      </div>
    </main>
  );
}
