'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../lib/api';

function unique(rows, key) {
  return [...new Set(rows.map((row) => row[key]).filter(Boolean))];
}

export default function GenerateForm() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [subject, setSubject] = useState('');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(20);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/api/v1/taxonomy/tree')
      .then((result) => setRows(result.data || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const subjects = useMemo(() => unique(rows, 'subject'), [rows]);
  const chapters = useMemo(
    () => unique(rows.filter((row) => row.subject === subject), 'chapter'),
    [rows, subject],
  );
  const topics = useMemo(
    () => unique(
      rows.filter((row) => row.subject === subject && (!chapter || row.chapter === chapter)),
      'topic',
    ),
    [rows, subject, chapter],
  );
  const available = useMemo(
    () => rows
      .filter((row) => row.subject === subject)
      .filter((row) => !chapter || row.chapter === chapter)
      .filter((row) => !topic || row.topic === topic)
      .reduce((sum, row) => sum + row.count, 0),
    [rows, subject, chapter, topic],
  );

  const asked = Math.max(1, Math.min(50, Number(count) || 1));
  const deliver = Math.min(asked, available);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/api/v1/tests', {
        method: 'POST',
        body: {
          subject,
          chapter: chapter || undefined,
          topic: topic || undefined,
          count: asked,
        },
      });
      router.push(`/test/${result.data.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (loading) return <section className="card">Loading the question bank…</section>;

  return (
    <form className="card" onSubmit={onSubmit}>
      {rows.length === 0 && (
        <p className="banner">
          No published questions yet. Add some in Admin, or load the sample set with <b>npm run seed</b>.
        </p>
      )}
      <div className="grid">
        <div className="field">
          <label htmlFor="subject">Subject</label>
          <select
            id="subject"
            value={subject}
            onChange={(event) => {
              setSubject(event.target.value);
              setChapter('');
              setTopic('');
            }}
          >
            <option value="">Select a subject</option>
            {subjects.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="chapter">Chapter</label>
          <select
            id="chapter"
            value={chapter}
            disabled={!subject}
            onChange={(event) => {
              setChapter(event.target.value);
              setTopic('');
            }}
          >
            <option value="">Any chapter</option>
            {chapters.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="topic">Topic</label>
          <select id="topic" value={topic} disabled={!subject} onChange={(event) => setTopic(event.target.value)}>
            <option value="">Any topic</option>
            {topics.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="count">Number of questions</label>
          <input
            id="count"
            type="number"
            min="1"
            max="50"
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </div>
      </div>
      <div className="actions">
        <button className="btn btn-primary" type="submit" disabled={!subject || available === 0 || busy}>
          {busy ? 'Building the test…' : `Generate ${deliver || ''} question${deliver === 1 ? '' : 's'}`.trim()}
        </button>
        <span className="meta">
          {subject ? `${available} published question${available === 1 ? '' : 's'} in this slice` : 'Choose a subject to see what is available'}
        </span>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
