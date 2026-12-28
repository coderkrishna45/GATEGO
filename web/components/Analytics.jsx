import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeading } from './Desk';
import { AnswerBreakdown, SubjectChart } from './StudyCharts';
import Activity, { studySummary } from './Activity';
import { formatDuration } from '../lib/format';

export default function Analytics() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [map, setMap] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    studySummary()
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

  return (
    <main className="wrap stack progress-page">
      <div className="split progress-heading">
        <PageHeading subtitle="Practice and mock tests · All time">Your progress</PageHeading>
        <div className="actions">
          <Link to="/study">Delayed recall & weekly plan</Link>
          <Link to="/study?tab=mistakes">Review mistakes</Link>
        </div>
      </div>
      <div className="metrics metric-strip">
        <div className="stat">
          Completed tests<b>{overall.completed}</b>
        </div>
        <div className="stat">
          Answered accuracy<b>{overall.accuracy === null ? '—' : `${overall.accuracy}%`}</b>
        </div>
        <div className="stat">
          Questions answered<b>{overall.correct + overall.wrong}</b>
        </div>
        <div className="stat">
          Time spent<b>{formatDuration(overall.seconds)}</b>
        </div>
      </div>
      <div className="progress-charts">
        <AnswerBreakdown counts={overall} />
        <SubjectChart subjects={subjects} />
        <Activity activity={summary.activity} />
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
          {summary.lab.corrections} assisted {summary.lab.corrections === 1 ? 'correction' : 'corrections'} ·{' '}
          {summary.lab.retained} of {summary.lab.delayed} delayed checks correct
        </p>
        <Link to="/lab">
          {summary.lab.due
            ? 'Next recall check · ' + new Date(summary.lab.due).toLocaleDateString()
            : 'Take the optional diagnostic'}
        </Link>
      </section>
      <section className="card">
        <h2>Topics by chapter</h2>
        {!map.subjects.length && <p className="meta">Topics appear when questions are published.</p>}
        <p className="meta">
          Independent attempts count the first try on each question without hints. Practice sessions are
          grouped by day, mocks by attempt.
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
