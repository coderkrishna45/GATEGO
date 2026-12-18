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
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([api('/api/v1/analytics/summary'), api('/api/v1/analytics/concept-map')])
      .then(([summary, map]) => { setSummary(summary.data); setMap(map.data); })
      .catch((error) => setError(error.message));
  }, []);

  async function practice() {
    setBusy(true);
    setError('');
    const { subject, chapter, topic } = summary.weakest;
    try {
      const { data } = await api('/api/v1/tests', { method: 'POST', body: { subject, chapter, topic, mode: 'WEAK', count: 20 } });
      navigate(`/test/${data.id}`);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  if (!summary) return <main className="wrap">{error || 'Loading progress…'}</main>;
  const { overall, subjects, weakest } = summary;
  const chart = subjects.filter((subject) => subject.accuracy !== null);
  return <main className="wrap stack">
    <h1>Your practice progress</h1>
    <div className="grid">
      <div className="stat">Completed tests<b>{overall.completed}</b></div>
      <div className="stat">Accuracy on answered questions<b>{overall.accuracy === null ? '—' : `${overall.accuracy}%`}</b></div>
      <div className="stat">Questions answered<b>{overall.correct + overall.wrong}</b></div>
      <div className="stat">Practice time<b>{formatDuration(overall.seconds)}</b></div>
    </div>
    {weakest && <section className="card">
      <h2>Weakest practiced topic</h2>
      <p>{weakest.subject} / {weakest.chapter} / <strong>{weakest.topic}</strong> · {weakest.accuracy}% accuracy</p>
      <button className="btn btn-primary" disabled={busy} onClick={practice}>Practice {Math.min(20, weakest.total)} questions</button>
      {error && <p className="error" role="alert">{error}</p>}
    </section>}
    {chart.length > 0 && <section className="card">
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
    </section>}
    <section className="card">
      <h2>GATE CS concept map</h2>
      {!map.subjects.length && <p className="meta">Topics appear when questions are published.</p>}
      {map.subjects.map((subject) => <details key={subject.name} className="concept">
        <summary>{subject.name}</summary>
        {subject.chapters.map((chapter) => <details key={chapter.name} className="concept chapter">
          <summary>{chapter.name}</summary>
          <ul className="concept-topics">{chapter.topics.map((topic) => <li key={topic.topic}>
            <Link to={`/?${new URLSearchParams({ subject: subject.name, chapter: chapter.name, topic: topic.topic })}`}>{topic.topic}</Link>
            <span className="meta">{topic.attempted} attempted · {topic.unseen} unseen · {topic.total} available{topic.accuracy === null ? '' : ` · ${topic.accuracy}% accuracy`}</span>
          </li>)}</ul>
        </details>)}
      </details>)}
    </section>
  </main>;
}
