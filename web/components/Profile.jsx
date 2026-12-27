import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatMarks } from '../lib/format';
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
          ? 'Permanently remove your account and all learning history?'
          : 'Permanently clear your study plan, notes, cards, practice, saved questions and tests?'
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
    api('/api/v1/analytics/summary')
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

  return (
    <main className="wrap stack profile">
      <header>
        <div className="split">
          <h1>
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            {user.name}
          </h1>
          <button onClick={signOut} className="btn">
            Sign out
          </button>
        </div>
        <p className="meta">{user.email}</p>
      </header>
      {summary && (
        <div className="grid">
          <div className="stat">
            Tests completed<b>{summary.overall.completed}</b>
          </div>
          <div className="stat">
            Accuracy on answered questions
            <b>{summary.overall.accuracy === null ? '—' : summary.overall.accuracy + '%'}</b>
          </div>
        </div>
      )}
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
                  to={'/practice?' + new URLSearchParams(skillId ? { skillId } : { subject, chapter, topic })}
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
            We need recurring mistakes across at least three independent questions and two sessions to
            recommend a topic.
          </p>
        )}
        <Link className="btn" to="/analytics">
          View full progress
        </Link>
      </section>
      <section className="card" aria-busy={!current && !historyError}>
        <h2>Test history</h2>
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
            ) : (
              <p className="meta">
                {current.total
                  ? 'There are no tests on this page.'
                  : 'Your tests will appear here as soon as you start practicing.'}
              </p>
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
      <details className="card">
        <summary>Account, recovery and data</summary>
        <p>
          We retain your study plan, notes, cards, reviews, attempts, answers, time and optional lab
          confidence until you clear them. A recovery code lets you reset your password without email.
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
    </main>
  );
}
