import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Timer } from 'lucide-react';
import { formatDuration } from '../lib/format';
import { api } from '../lib/api';

function TestMix({ test }) {
  const { count, marks, durationMinutes, subjects } = test;
  return (
    <>
      <div className="mix-totals">
        <div>
          <b>{count}</b>Questions
        </div>
        <div>
          <b>{marks}</b>Marks
        </div>
        <div>
          <b>{durationMinutes}</b>Minutes
        </div>
      </div>
      {count > 0 && (
        <>
          <div className="mix-bar" aria-hidden="true">
            {subjects.map((s) => (
              <span key={s.name} style={{ flex: s.count }} />
            ))}
          </div>
          <ul className="mix-legend">
            {subjects.map((s) => (
              <li key={s.name}>
                <i />
                {s.name}
                <span>
                  {s.count} Q · {s.marks} marks
                </span>
              </li>
            ))}
          </ul>
          <div className="pace">
            <Timer size={16} /> {formatDuration((durationMinutes * 60) / count)} per question
          </div>
        </>
      )}
    </>
  );
}

function unique(rows, key) {
  return [...new Set(rows.map((row) => row[key]).filter(Boolean))];
}

export default function GenerateForm() {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [selectedSubjects, setSelectedSubjects] = useState(() =>
    query.get('subject') ? [query.get('subject')] : []
  );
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
    () =>
      unique(
        rows.filter((row) => row.subject === singleSubject),
        'chapter'
      ),
    [rows, singleSubject]
  );
  const topics = useMemo(
    () =>
      unique(
        rows.filter((row) => row.subject === singleSubject && (!chapter || row.chapter === chapter)),
        'topic'
      ),
    [rows, singleSubject, chapter]
  );
  const [kind, setKind] = useState(query.get('mode') === 'SPRINT' ? 'SPRINT' : 'CUSTOM');
  const [size, setSize] = useState(10);
  const [scope, setScope] = useState(query.get('mode') === 'SPRINT' ? query.get('subject') || '' : '');
  const [areas, setAreas] = useState([]);
  useEffect(() => {
    if (kind === 'SPRINT')
      api('/api/v1/study/subjects')
        .then((r) => setAreas(r.data))
        .catch((e) => setError(e.message));
  }, [kind]);
  const [papers, setPapers] = useState([]);
  const [paperId, setPaperId] = useState('');
  const [advanced, setAdvanced] = useState({ mode: query.get('mode') === 'WEAK' ? 'WEAK' : 'FRESH' });
  const [preview, setPreview] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    api('/api/v1/tests/papers')
      .then((r) => setPapers(r.data))
      .catch((e) => setError(e.message));
  }, []);
  const payload = JSON.stringify(
    kind === 'SPRINT'
      ? { mode: kind, count: size, durationMinutes: 2 * size, subject: scope || undefined }
      : kind === 'CUSTOM'
        ? {
            ...advanced,
            subjects: selectedSubjects,
            chapter: chapter || undefined,
            topic: topic || undefined,
            count: Number(count),
            durationMinutes: Number(durationChoice === 'custom' ? customDuration : durationChoice),
          }
        : { mode: kind, paperId }
  );
  const ready =
    kind === 'CUSTOM' ? !!selectedSubjects.length : kind === 'SPRINT' || kind === 'FULL' || !!paperId;
  const current = preview?.payload === payload ? preview.data : null;
  useEffect(() => {
    setError('');
    setPreview(null);
    if (!ready) return;
    let ignore = false;
    const timer = setTimeout(() => {
      api('/api/v1/tests/preview', { method: 'POST', body: JSON.parse(payload) })
        .then(({ data }) => {
          if (!ignore) setPreview({ payload, data });
        })
        .catch((e) => {
          if (!ignore) setError(e.message);
        });
    }, 180);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [payload, ready, refresh]);

  function readFilters(event) {
    if (kind !== 'CUSTOM') return;
    const form = new FormData(event.currentTarget);
    setAdvanced({
      balance: form.get('balance'),
      mode: form.get('mode'),
      yearFrom: Number(form.get('yearFrom')) || undefined,
      yearTo: Number(form.get('yearTo')) || undefined,
      difficulty: form.get('difficulty') || undefined,
      questionTypes: form.getAll('type'),
    });
  }

  function toggleSubject(value) {
    setSelectedSubjects((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value]
    );
    setChapter('');
    setTopic('');
  }

  function selectAll() {
    setSelectedSubjects((current) => (current.length === subjects.length ? [] : [...subjects]));
    setChapter('');
    setTopic('');
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!current?.count || busy) return;
    setBusy(true);
    try {
      const result = await api('/api/v1/tests', {
        method: 'POST',
        body: {
          ...JSON.parse(payload),
          seed: current.seed,
          fingerprint: current.fingerprint,
        },
      });
      navigate(`/test/${result.data.id}`);
    } catch (err) {
      if (err.status === 409) setRefresh((n) => n + 1);
      setError(err.message);
      setBusy(false);
    }
  }

  if (loading) return <section className="card">Loading the question bank…</section>;

  return (
    <form className="mock-builder" onSubmit={onSubmit} onChange={readFilters}>
      <div className="card">
        <div className="tabs">
          {[
            ['CUSTOM', 'Custom set'],
            ['PAPER', 'Past paper'],
            ['FULL', 'Full mock'],
            ['SPRINT', 'Generated sprint'],
          ].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
        </div>
        {kind === 'SPRINT' && (
          <section className="stack">
            <h2>Generated sprint</h2>
            <p>
              Practise workshop concepts under time pressure. Each numerical problem is worth one mark. The
              server calculates the key and worked solution from the parameters.
            </p>
            <label className="field">
              Workshop subject
              <select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="">Mix all subjects</option>
                {areas.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Sprint length
              <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                {[5, 10, 15, 25].map((n) => (
                  <option key={n} value={n}>
                    {n} problems · {2 * n} min
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setPreview(null);
                  setRefresh((n) => n + 1);
                }}
              >
                Generate another mix
              </button>
              <Link to="/study?tab=workshops">Learn the concepts</Link>
            </div>
            <p className="meta">
              Original practice templates can repeat. Sprint scores count towards test history.
            </p>
          </section>
        )}
        {kind === 'PAPER' && (
          <section>
            <h2>Replay a verified session</h2>
            {papers.length === 0 && <p>No past papers are available yet.</p>}
            {papers.map((p) => (
              <div className="item" key={p.id}>
                <button
                  type="button"
                  className="btn"
                  disabled={!!p.issues.length}
                  aria-pressed={paperId === p.id}
                  onClick={() => setPaperId(p.id)}
                >
                  {p.id}
                </button>
                <p className="meta">
                  {p.issues.join(' · ') || '65 questions · Original order · 180 minutes'}
                </p>
              </div>
            ))}
          </section>
        )}
        {kind === 'FULL' && (
          <p>65 reviewed questions · 180 minutes · 15 aptitude, 13 mathematics and 72 core marks.</p>
        )}
        <fieldset
          disabled={kind !== 'CUSTOM'}
          hidden={kind !== 'CUSTOM'}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
        >
          {rows.length === 0 && (
            <p className="banner">
              No questions available yet. <Link to="/lab">Try the scheduling lab</Link>.
            </p>
          )}
          <section className="field">
            <div className="subject-picker-heading">
              <h2>Subjects</h2>
              <button type="button" className="btn" onClick={selectAll}>
                {subjects.length > 0 && selectedSubjects.length === subjects.length
                  ? 'Deselect all'
                  : 'Select all'}
              </button>
            </div>
            <div className="subject-picker">
              {subjects.map((item) => (
                <label className="subject-option" key={item}>
                  <input
                    type="checkbox"
                    checked={selectedSubjects.includes(item)}
                    onChange={() => toggleSubject(item)}
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
            <span className="meta">
              {selectedSubjects.length} of {subjects.length} selected. Choose one subject to filter by chapter
              or topic.
            </span>
          </section>

          <div className="grid section-gap">
            {singleSubject && (
              <>
                <div className="field">
                  <label htmlFor="chapter">Chapter (optional)</label>
                  <select
                    id="chapter"
                    value={chapter}
                    disabled={!singleSubject}
                    onChange={(event) => {
                      setChapter(event.target.value);
                      setTopic('');
                    }}
                  >
                    <option value="">Any chapter</option>
                    {chapters.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="topic">Topic (optional)</label>
                  <select
                    id="topic"
                    value={topic}
                    disabled={!singleSubject}
                    onChange={(event) => setTopic(event.target.value)}
                  >
                    <option value="">Any topic</option>
                    {topics.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
            <div className="field">
              <label htmlFor="count">Number of questions (max 65)</label>
              <input
                id="count"
                type="number"
                min="1"
                max="65"
                value={count}
                onChange={(event) => setCount(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="duration">Test duration</label>
              <select
                id="duration"
                value={durationChoice}
                onChange={(event) => setDurationChoice(event.target.value)}
              >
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
              <label className="field">
                Custom duration (1–180 minutes)
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={customDuration}
                  onChange={(event) => setCustomDuration(event.target.value)}
                />
              </label>
            )}
          </div>

          <label className="field section-gap">
            Practice mode
            <select name="mode" defaultValue={query.get('mode') === 'WEAK' ? 'WEAK' : 'FRESH'}>
              <option value="FRESH">Fresh questions first</option>
              <option value="WEAK">Weak questions first</option>
              <option value="CUSTOM">Random selection</option>
            </select>
          </label>
          <details className="section-gap">
            <summary>Year, difficulty, type and balance</summary>
            <div className="grid section-gap">
              <label className="field">
                Subject balance
                <select name="balance">
                  <option value="weighted">Approximate subject weights</option>
                  <option value="equal">Even split when available</option>
                </select>
              </label>
              <label className="field">
                From year
                <input name="yearFrom" type="number" min="1991" />
              </label>
              <label className="field">
                Through year
                <input name="yearTo" type="number" min="1991" />
              </label>
              <label className="field">
                Difficulty
                <select name="difficulty">
                  <option value="">Any difficulty</option>
                  {['Easy', 'Medium', 'Hard'].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <fieldset className="check-list">
                <legend>Question types</legend>
                {['MCQ', 'MSQ', 'NAT'].map((value) => (
                  <label key={value}>
                    <input type="checkbox" name="type" value={value} />
                    {value}
                  </label>
                ))}
              </fieldset>
            </div>
          </details>
        </fieldset>
      </div>
      <aside className="card stack mock-preview" aria-live="polite">
        <h2>Test preview</h2>
        {current ? (
          <>
            <TestMix test={current} />
            <small>
              {current.count} of {current.available} available questions selected
            </small>
            {current.count === 0 ? (
              <p>Broaden your filters to find questions.</p>
            ) : (
              kind === 'CUSTOM' &&
              current.count < count && (
                <p className="banner">
                  Only {current.count} match. Starting accepts this shorter set with your selected timer.
                </p>
              )
            )}
          </>
        ) : (
          !error &&
          (ready ? (
            <p>Checking availability…</p>
          ) : kind === 'CUSTOM' ? (
            <>
              <p>Choose subjects on the form, or start with all subjects using a preset.</p>
              {[10, 20, 30].map((n) => (
                <button
                  type="button"
                  key={n}
                  className="btn"
                  onClick={() => {
                    setCount(n);
                    setDurationChoice(String(n * 3));
                    setSelectedSubjects([...subjects]);
                    setChapter('');
                    setTopic('');
                  }}
                >
                  {n} questions · {n * 3} min
                </button>
              ))}
            </>
          ) : (
            <p>Choose a verified paper to preview your test.</p>
          ))
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={!current?.count || busy}>
          {busy
            ? 'Starting…'
            : current?.count
              ? 'Start ' + current.count + (current.count === 1 ? ' question' : ' questions')
              : 'Start test'}
        </button>
      </aside>
    </form>
  );
}
