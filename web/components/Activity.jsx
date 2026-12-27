import { useState } from 'react';
import { api } from '../lib/api';

export function studySummary() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return api('/api/v1/analytics/summary?' + new URLSearchParams({ timeZone }));
}

export function dayStats(activity, date = new Date()) {
  const key = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
  const { reviews = 0, practice = 0, testAnswers = 0, predictions = 0, mocks = 0 } = activity?.[key] || {};
  return {
    key,
    practice,
    testAnswers,
    predictions,
    reviews,
    mocks,
    label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    total: practice + testAnswers + predictions + reviews,
  };
}

export default function Activity({ activity }) {
  const [period, setPeriod] = useState(7);
  const [offset, setOffset] = useState(0);
  const days = Array.from({ length: period }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - i);
    return dayStats(activity, date);
  });
  const peak = Math.max(1, ...days.map((d) => d.total));
  const day = days[offset];
  const activeDays = days.filter((d) => d.total || d.mocks).length;
  return (
    <section className="card stack activity">
      <div className="split">
        <div>
          <h2>Study activity</h2>
          <small>
            {activeDays} active {activeDays === 1 ? 'day' : 'days'} in the last {period} days
          </small>
        </div>
        <div className="tabs">
          {[7, 28].map((n) => (
            <button
              key={n}
              onClick={() => {
                setPeriod(n);
                setOffset(0);
              }}
              aria-pressed={period === n}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>
      {activeDays === 0 ? (
        <p className="activity-empty">
          No activity in this period. Solve a question, submit a mock or make a prediction in the scheduling
          lab to start tracking.
        </p>
      ) : (
        <>
          <div className="activity-plot">
            {days.map((d, i) => (
              <button
                key={d.key}
                aria-pressed={d.key === day.key}
                aria-label={d.label + ' · ' + d.total + ' answers, predictions and reviews'}
                onClick={() => setOffset(i)}
              >
                <b>{d.total || ''}</b>
                <span
                  className="activity-column"
                  style={{ height: Math.max(4, (86 * d.total) / peak) + 'px' }}
                >
                  {d.total > 0 &&
                    [d.practice, d.testAnswers, d.predictions, d.reviews].map((n, j) => (
                      <i key={j} style={{ flex: n }} />
                    ))}
                </span>
                <small>{d.label}</small>
              </button>
            ))}
          </div>
          <div className="bar-legend" aria-live="polite">
            <b>
              {day.label}
              {day.mocks > 0 &&
                ' · ' + day.mocks + (day.mocks === 1 ? ' mock submitted' : ' mocks submitted')}
            </b>
            <span>
              {day.practice} practice {day.practice === 1 ? 'answer' : 'answers'}
            </span>
            <span>
              {day.testAnswers} mock {day.testAnswers === 1 ? 'answer' : 'answers'}
            </span>
            <span>
              {day.predictions} scheduling {day.predictions === 1 ? 'prediction' : 'predictions'}
            </span>
            {day.reviews > 0 && (
              <span>
                {day.reviews} study {day.reviews === 1 ? 'review' : 'reviews'}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
