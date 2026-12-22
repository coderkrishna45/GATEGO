import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { formatDuration } from '../lib/format';

export default function Analytics() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [map, setMap] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/api/v1/analytics/summary')
      .then(({ data }) => {
        setSummary(data);
        setMap({
          subjects: data.subjects.map(({ subject }) => ({
            name: subject,
            chapters: Object.entries(
              Object.groupBy(
                data.topics.filter((t) => t.subject === subject),
                (t) => t.chapter
              )
            ).map(([name, topics]) => ({ name, topics })),
          })),
        });
      })
      .catch((error) => setError(error.message));
  }, []);

  function practice() {
    const { subject, nextId } = summary.weakest;
    navigate(
      nextId ? '/practice/' + nextId : '/practice?' + new URLSearchParams({ subject, status: 'UNSOLVED' })
    );
  }

  if (!summary) return <main className="wrap">{error || 'Loading progress…'}</main>;
  const { overall, subjects, weakest } = summary;
  const chart = subjects.filter((subject) => subject.accuracy !== null);
  return (
    <main className="wrap stack">
      <h1>Your practice progress</h1>
      <div className="grid">
        <div className="stat">
          Completed tests<b>{overall.completed}</b>
        </div>
        <div className="stat">
          Accuracy on answered questions<b>{overall.accuracy === null ? '—' : `${overall.accuracy}%`}</b>
        </div>
        <div className="stat">
          Questions answered<b>{overall.correct + overall.wrong}</b>
        </div>
        <div className="stat">
          Elapsed practice and test time<b>{formatDuration(overall.seconds)}</b>
        </div>
      </div>
      {weakest && (
        <section className="card">
          <h2>Recurring mistakes</h2>
          <p>
            {weakest.subject} / {weakest.chapter} / <strong>{weakest.topic}</strong> · {weakest.accuracy}%
            accuracy
          </p>
          <button className="btn btn-primary" onClick={practice}>
            {weakest.nextId ? 'Check a new example' : 'Explore the broader subject'}
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>
      )}
      <section className="card stack">
        <h2>Scheduling lab</h2>
        <p>
          {summary.lab.firstRight} of {summary.lab.independent} unseen first tries correct ·{' '}
          {summary.lab.corrections} assisted {summary.lab.corrections===1?'correction':'corrections'} · {summary.lab.retained} of {summary.lab.delayed}{' '}
          delayed checks correct
        </p>
        <Link to="/lab">
          {summary.lab.due
            ? 'Next recall check · ' + new Date(summary.lab.due).toLocaleDateString()
            : 'Take the optional diagnostic'}
        </Link>
      </section>
      {chart.length > 0 && (
        <section className="card">
          <h2>Accuracy by subject</h2>
          <ResponsiveContainer width="100%" height={Math.max(180, chart.length * 38)}>
            <BarChart data={chart} layout="vertical" margin={{ right: 20 }}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <XAxis type="number" domain={[0, 100]} unit="%" />
              <YAxis type="category" dataKey="subject" width={100} />
              <Tooltip formatter={(value) => [`${value}%`, 'Accuracy']} />
              <Bar dataKey="accuracy" fill="var(--accent)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}
      <section className="card">
        <h2>Topic evidence</h2>
        {!map.subjects.length && <p className="meta">Topics appear when questions are published.</p>}
        <p className="meta">
          Accuracy includes retries. Evidence counts distinct unaided first attempts. Older records without
          visit data contribute answered questions only. Practice sessions are grouped by day, mocks by
          attempt.
        </p>
        {map.subjects.map((subject) => (
          <details key={subject.name} className="concept">
            <summary>{subject.name}</summary>
            {subject.chapters.map((chapter) => (
              <details key={chapter.name} className="concept chapter">
                <summary>{chapter.name}</summary>
                <ul className="concept-topics">
                  {chapter.topics.map((topic) => (
                    <li key={topic.topic}>
                      <Link
                        to={
                          '/practice?' +
                          new URLSearchParams(
                            topic.skillId
                              ? { skillId: topic.skillId }
                              : { subject: subject.name, chapter: chapter.name, topic: topic.topic }
                          )
                        }
                      >
                        {topic.topic}
                      </Link>
                      <span className="meta">
                        {topic.independent} independent ·{' '}
                        {topic.independent < 3 || topic.sessions < 2
                          ? 'More evidence needed'
                          : 'Across ' + topic.sessions + ' sessions'}{' '}
                        · {topic.attempted} attempted · {topic.unseen} unseen · {topic.total} available
                        {topic.accuracy === null ? '' : ` · ${topic.accuracy}% accuracy`}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </details>
        ))}
      </section>
    </main>
  );
}
