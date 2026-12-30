import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, LogOut, Timer, CalendarDays } from 'lucide-react';
import { api } from '../lib/api';
import { dayStats, studySummary } from './Activity';
import { formatMarks, formatPercent } from '../lib/format';
import { useAuth } from './Auth';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const modeLabels = {
  SPRINT: 'Generated sprint',
  FULL: 'Full mock',
  PAPER: 'Past paper',
  SKIPPED_RETRY: 'Skipped retry',
  FRESH: 'Fresh',
  WEAK: 'Weak topics',
  INCORRECT_RETRY: 'Incorrect retry',
  CUSTOM: 'Custom',
};

function StudyCalendar({ activity }) {
  const lastDay = 27;
  const [selected, setSelected] = useState(lastDay);
  const today = new Date();
  const days = Array.from({ length: lastDay + 1 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index - lastDay);
    const stats = dayStats(activity, date);
    return { ...stats, date, count: stats.total + stats.mocks };
  });
  const active = days.filter((day) => day.count > 0).length;
  const day = days[selected];
  const breakdown = [
    [day.practice, 'practice answers'],
    [day.testAnswers, 'test answers'],
    [day.mocks, 'mock tests'],
    [day.predictions, 'predictions'],
    [day.reviews, 'reviews'],
  ]
    .filter(([count]) => count)
    .map(([count, label]) => count + ' ' + (count === 1 ? label.slice(0, -1) : label));

  function moveDay(event) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = Math.max(0, Math.min(lastDay, selected + step));
    setSelected(index);
    event.currentTarget.querySelectorAll('button')[index].focus();
  }

  return (
    <section className="card calendar">
      <h2>
        <CalendarDays size={19} /> Study activity
      </h2>
      <p className="meta">
        {active} active {active === 1 ? 'day' : 'days'} · {days[0].label} – {days[lastDay].label}
      </p>
      <div className="calendar-grid" role="radiogroup" aria-label="Study day" onKeyDown={moveDay}>
        {days.slice(0, 7).map(({ date, key }) => (
          <span key={key}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
        ))}
        {days.map(({ key, date, count, label }, index) => (
          <button
            key={key}
            data-level={count >= 10 ? 3 : count >= 4 ? 2 : count ? 1 : 0}
            aria-label={label + ', ' + count + (count === 1 ? ' activity' : ' activities')}
            role="radio"
            aria-checked={selected === index}
            tabIndex={selected === index ? 0 : -1}
            onClick={() => setSelected(index)}
          >
            {date.getDate()}
          </button>
        ))}
      </div>
      <div className="day-detail" aria-live="polite">
        <strong>{selected === lastDay ? 'Today' : day.label}</strong>
        <span>{breakdown.join(' · ') || 'No activity recorded'}</span>
      </div>
    </section>
  );
}

export default function Profile() {
  const { user, signOut } = useAuth();
  const [notice, setNotice] = useState('');
  async function settings(event) {
    event.preventDefault();
    const action = event.nativeEvent.submitter.value;
    const password = new FormData(event.currentTarget).get('password');
    if (
      action !== 'recovery-code' &&
      !confirm(
        action === 'delete'
          ? 'Permanently remove your account, learning history and the library in this browser?'
          : 'Permanently clear your study plan, notes, cards, practice, saved questions, tests and local reading progress? Your books will stay in this browser.'
      )
    )
      return;
    try {
      const { data } = await api('/api/v1/auth/' + (action === 'delete' ? 'clear' : action), {
        method: 'POST',
        body: { password, deleteAccount: action === 'delete' },
      });
      if (data?.code)
        return setNotice(
          'Store this one-time recovery code privately. It replaces all earlier codes. ' + data.code
        );
      try {
        const { clearMaterials } = await import('../lib/material-store');
        await clearMaterials(user.id, action === 'delete');
      } catch {
        alert('Account changes saved. Could not clear local study data. Clear site data manually on this device.');
      }
      signOut();
    } catch (e) {
      setNotice(e.message);
    }
  }
  const [query, setQuery] = useSearchParams();
  const requested = Number(query.get('page'));
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    let active = true;
    studySummary()
      .then(({ data }) => {
        if (active) setSummary(data);
      })
      .catch((error) => {
        if (active) setProgressError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setHistoryError('');
    api('/api/v1/tests?page=' + page)
      .then(({ data }) => {
        if (active) setHistory(data);
      })
      .catch((error) => {
        if (active) setHistoryError(error.message);
      });
    return () => {
      active = false;
    };
  }, [page]);

  const weakTopics = (summary?.topics || [])
    .filter((topic) => topic.recurring)
    .sort((a, b) => b.weakness - a.weakness || b.attempts - a.attempts)
    .slice(0, 5);
  const current = history?.page === page ? history : null;

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  const overall = summary?.overall;
  return (
    <main className="wrap stack profile">
      <header className="card identity">
        <div className="profile-cover">
          <span aria-hidden="true">{initials}</span>
          <div>
            <h1>{user.name}</h1>
            <p>{user.email}</p>
          </div>
          <button onClick={signOut} className="btn">
            <LogOut size={16} /> Sign out
          </button>
        </div>
        {overall && (
          <div className="profile-totals">
            <div>
              <b>{overall.completed}</b>Tests completed
            </div>
            <div>
              <b>{overall.correct + overall.wrong}</b>Questions answered
            </div>
            <div>
              <b>{formatPercent(overall.accuracy)}</b>Accuracy
            </div>
            <Link to="/analytics">
              View full progress <ArrowUpRight size={16} />
            </Link>
          </div>
        )}
      </header>
      <div className="profile-grid">
        {summary && <StudyCalendar activity={summary.activity} />}
        <div className="stack profile-record">
          <section className="card" aria-busy={!current && !historyError}>
            <div className="split">
              <h2>
                <Timer size={19} /> Test history
              </h2>
              {current?.total > 0 && (
                <Link to="/mock">
                  New test <ArrowUpRight size={15} />
                </Link>
              )}
            </div>
            {historyError ? (
              <p role="alert" className="error">
                {historyError}
              </p>
            ) : !current ? (
              <p>Loading tests…</p>
            ) : (
              <>
                {current.items.length ? (
                  <div className="stack section-gap">
                    {current.items.map((test) => {
                      const submitted = test.status === 'SUBMITTED';
                      const subject = [test.filters?.subject, test.filters?.chapter, test.filters?.topic]
                        .filter(Boolean)
                        .join(' / ');
                      return (
                        <article key={test.id} className="item q-top">
                          <div>
                            <strong>{subject || modeLabels[test.mode] || 'Practice test'}</strong>
                            <div className="meta">
                              {dateFormat.format(new Date(test.submittedAt || test.startedAt))} ·{' '}
                              {test.questionCount} questions
                            </div>
                          </div>
                          <div className="actions history-actions">
                            {submitted && test.score && (
                              <span>
                                {formatMarks(test.score.obtained)} / {formatMarks(test.score.maximum)}
                              </span>
                            )}
                            <Link className="btn" to={'/test/' + test.id + (submitted ? '/result' : '')}>
                              {submitted ? 'View result' : 'Resume test'}
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : current.total ? (
                  <p className="meta">There are no tests on this page.</p>
                ) : (
                  <div className="history-empty">
                    <h3>Ready for your first mock?</h3>
                    <p>
                      Choose a subject and a time limit. You can resume an unfinished test or review your
                      answers here.
                    </p>
                    <Link className="btn btn-primary" to="/mock">
                      Build a mock test
                    </Link>
                  </div>
                )}
                <div className="actions">
                  {page > 1 && (
                    <button className="btn" onClick={() => setQuery({ page: page - 1 })}>
                      Previous page
                    </button>
                  )}
                  {page * current.limit < current.total && (
                    <button className="btn" onClick={() => setQuery({ page: page + 1 })}>
                      Next page
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
          <section className="card">
            <h2>Topics to revisit</h2>
            {progressError ? (
              <p role="alert" className="error">
                {progressError}
              </p>
            ) : !summary ? (
              <p>Loading weak topics…</p>
            ) : weakTopics.length ? (
              <ul className="concept-topics">
                {weakTopics.map(({ subject, chapter, topic, accuracy, skillId }) => (
                  <li key={JSON.stringify([subject, chapter, topic])}>
                    <Link
                      to={
                        '/practice?' +
                        new URLSearchParams(skillId ? { skillId } : { subject, chapter, topic })
                      }
                    >
                      {topic}
                    </Link>
                    <span className="meta">
                      {subject} / {chapter} · {accuracy}% accuracy
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="meta">
                Topics appear here when mistakes recur across three or more questions in at least two
                sessions.
              </p>
            )}
            <Link to="/practice">
              Open question bank <ArrowUpRight size={15} />
            </Link>
          </section>
          <details className="card">
            <summary>Account, recovery and data</summary>
            <p>
              We retain your study plan, notes, cards, reviews, attempts, answers, time and optional lab
              confidence until you clear them. Deleting your account removes local materials only from this
              browser. A recovery code lets you reset your password without email.
            </p>
            <form className="stack" onSubmit={settings}>
              <label className="field">
                Current password
                <input type="password" name="password" required autoComplete="current-password" />
              </label>
              <div className="actions">
                <button className="btn" value="recovery-code">
                  Generate recovery code
                </button>
                <button className="btn" value="clear">
                  Reset progress
                </button>
                <button className="btn btn-danger" value="delete">
                  Delete account
                </button>
              </div>
              <p role="status">{notice}</p>
            </form>
          </details>
        </div>
      </div>
    </main>
  );
}
