import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';

function unique(rows, key) {
  return [...new Set(rows.map((row) => row[key]).filter(Boolean))];
}

export default function GenerateForm() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [subject, setSubject] = useState(query.get('subject') || '');
  const [chapter, setChapter] = useState(query.get('chapter') || '');
  const [topic, setTopic] = useState(query.get('topic') || '');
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
    const form = new FormData(event.currentTarget);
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
          mode: form.get('mode'),
          yearFrom: Number(form.get('yearFrom')) || undefined,
          yearTo: Number(form.get('yearTo')) || undefined,
          difficulty: form.get('difficulty') || undefined,
          questionTypes: form.getAll('type'),
        },
      });
      navigate(`/test/${result.data.id}`);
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
      <label className="field section-gap">Practice mode
        <select name="mode" defaultValue={query.get('mode') === 'WEAK' ? 'WEAK' : 'FRESH'}>
          <option value="FRESH">Fresh questions first</option>
          <option value="WEAK">Weak questions first</option>
          <option value="CUSTOM">Random selection</option>
        </select>
      </label>
      <details className="section-gap">
        <summary>Year, difficulty and question type</summary>
        <div className="grid section-gap">
          <label className="field">From year<input name="yearFrom" type="number" min="1991" /></label>
          <label className="field">Through year<input name="yearTo" type="number" min="1991" /></label>
          <label className="field">Difficulty<select name="difficulty">
            <option value="">Any difficulty</option>
            {['Easy', 'Medium', 'Hard'].map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <fieldset className="check-list"><legend>Question types</legend>
            {['MCQ', 'MSQ', 'NAT'].map((value) => <label key={value}><input type="checkbox" name="type" value={value} />{value}</label>)}
          </fieldset>
        </div>
      </details>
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
