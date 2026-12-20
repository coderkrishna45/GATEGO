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
  const [selectedSubjects, setSelectedSubjects] = useState(() => query.get('subject') ? [query.get('subject')] : []);
  const [chapter, setChapter] = useState(query.get('chapter') || '');
  const [topic, setTopic] = useState(query.get('topic') || '');
  const [count, setCount] = useState(20);
  const [durationChoice, setDurationChoice] = useState('60');
  const [customDuration, setCustomDuration] = useState('60');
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
  const singleSubject = selectedSubjects.length === 1 ? selectedSubjects[0] : '';
  const chapters = useMemo(
    () => unique(rows.filter((row) => row.subject === singleSubject), 'chapter'),
    [rows, singleSubject],
  );
  const topics = useMemo(
    () => unique(rows.filter((row) => row.subject === singleSubject && (!chapter || row.chapter === chapter)), 'topic'),
    [rows, singleSubject, chapter],
  );
  const available = useMemo(
    () => rows
      .filter((row) => selectedSubjects.includes(row.subject))
      .filter((row) => !chapter || (singleSubject && row.chapter === chapter))
      .filter((row) => !topic || (singleSubject && row.topic === topic))
      .reduce((sum, row) => sum + row.count, 0),
    [rows, selectedSubjects, singleSubject, chapter, topic],
  );

  const asked = Math.max(1, Math.min(65, Number(count) || 1));
  const deliver = Math.min(asked, available);
  const durationMinutes = Math.max(1, Math.min(180, Number(durationChoice === 'custom' ? customDuration : durationChoice) || 60));

  function toggleSubject(value) {
    setSelectedSubjects((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
    setChapter('');
    setTopic('');
  }

  function selectAll() {
    setSelectedSubjects((current) => current.length === subjects.length ? [] : [...subjects]);
    setChapter('');
    setTopic('');
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!selectedSubjects.length) {
      setError('Select at least one subject.');
      return;
    }
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api('/api/v1/tests', {
        method: 'POST',
        body: {
          subjects: selectedSubjects,
          chapter: chapter || undefined,
          topic: topic || undefined,
          count: asked,
          durationMinutes,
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
      <section className="field">
        <div className="subject-picker-heading">
          <label>Subjects</label>
          <button type="button" className="btn" onClick={selectAll}>
            {subjects.length > 0 && selectedSubjects.length === subjects.length ? 'Deselect all' : 'Select all'}
          </button>
        </div>
        <div className="subject-picker">
          {subjects.map((item) => (
            <label className="subject-option" key={item}>
              <input type="checkbox" checked={selectedSubjects.includes(item)} onChange={() => toggleSubject(item)} />
              <span>{item}</span>
            </label>
          ))}
        </div>
        <span className="meta">{selectedSubjects.length} of {subjects.length} subjects selected. Multi-subject tests are balanced using GATE subject weightage and available questions.</span>
      </section>

      <div className="grid section-gap">
        <div className="field">
          <label htmlFor="chapter">Chapter (optional)</label>
          <select id="chapter" value={chapter} disabled={!singleSubject} onChange={(event) => { setChapter(event.target.value); setTopic(''); }}>
            <option value="">Any chapter</option>
            {chapters.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="topic">Topic (optional)</label>
          <select id="topic" value={topic} disabled={!singleSubject} onChange={(event) => setTopic(event.target.value)}>
            <option value="">Any topic</option>
            {topics.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="count">Number of questions (max 65)</label>
          <input id="count" type="number" min="1" max="65" value={count} onChange={(event) => setCount(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="duration">Test duration</label>
          <select id="duration" value={durationChoice} onChange={(event) => setDurationChoice(event.target.value)}>
            <option value="30">30 minutes</option>
            <option value="60">1 hour</option>
            <option value="90">1 hour 30 minutes</option>
            <option value="120">2 hours</option>
            <option value="150">2 hours 30 minutes</option>
            <option value="180">3 hours</option>
            <option value="custom">Custom duration</option>
          </select>
        </div>
        {durationChoice === 'custom' && (
          <label className="field">Custom duration (1–180 minutes)
            <input type="number" min="1" max="180" value={customDuration} onChange={(event) => setCustomDuration(event.target.value)} />
          </label>
        )}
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
        <button className="btn btn-primary" type="submit" disabled={!selectedSubjects.length || available === 0 || busy}>
          {busy ? 'Building the test…' : `Generate ${deliver || ''} question${deliver === 1 ? '' : 's'}`.trim()}
        </button>
        <span className="meta">
          {selectedSubjects.length ? `${available} published question${available === 1 ? '' : 's'} available · ${durationMinutes} minute timer` : 'Select one or more subjects to continue'}
        </span>
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
