import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { formatPercent } from '../lib/format';

export function AnswerBreakdown({ counts }) {
  const { correct, wrong, unattempted } = counts;
  const total = correct + wrong + unattempted;
  if (!total)
    return (
      <section className="card stack breakdown empty">
        <h2>Answer breakdown</h2>
        <p className="meta">Answer a practice question or submit a test to see your results here.</p>
        <Link to="/practice">Choose a question →</Link>
      </section>
    );
  const right = (correct * 100) / total;
  const answered = ((correct + wrong) * 100) / total;
  return (
    <section className="card stack breakdown">
      <h2>Answer breakdown</h2>
      <div className="ring-layout">
        <div className="answer-ring" style={{ '--right': right + '%', '--answered': answered + '%' }}>
          <div>
            <b>{total}</b>Responses
          </div>
        </div>
        <div className="legend">
          {['Correct', 'Incorrect', 'Skipped in mocks'].map((label, i) => (
            <div key={label}>
              <i />
              {label}
              <b>{[correct, wrong, unattempted][i]}</b>
            </div>
          ))}
        </div>
      </div>
      <p className="meta">Includes repeated attempts. Skips are excluded from accuracy.</p>
    </section>
  );
}

export function SubjectChart({ subjects }) {
  const [coverage, setCoverage] = useState(true);
  return (
    <section className="card stack subject-chart">
      <div className="split">
        <h2>By subject</h2>
        <div className="tabs">
          <button aria-pressed={coverage} onClick={() => setCoverage(true)}>
            Coverage
          </button>
          <button aria-pressed={!coverage} onClick={() => setCoverage(false)}>
            Accuracy
          </button>
        </div>
      </div>
      <p className="meta">
        {coverage
          ? 'Distinct questions attempted out of all available.'
          : 'Correct answers out of all attempts, including retries.'}
      </p>
      {!subjects.length && <p>Subjects appear when questions are published.</p>}
      <div className="subject-bars">
        {subjects.map((s) => {
          const value = coverage ? (100 * s.attempted) / s.total : s.accuracy;
          return (
            <Link key={s.subject} to={'/practice?' + new URLSearchParams({ subject: s.subject })}>
              <div className="split">
                {s.subject}
                <span>
                  {coverage ? s.attempted + ' / ' + s.total : formatPercent(value)}
                  <ChevronRight size={14} />
                </span>
              </div>
              <div className="track">
                <span style={{ width: (value ?? 0) + '%' }} />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
