import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, ChevronLeft, ChevronRight, CircleCheck, FileUp, ListChecks, Plus, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { sourceLabel } from '../lib/format';
import MathText from './MathText';
import FigureField from './FigureField';
import { FigureImages, questionFigures } from './FigureImages';

const keys = ['A', 'B', 'C', 'D'];
const subjects = ['Algorithms', 'Programming and Data Structures', 'DBMS', 'Operating Systems', 'Computer Networks', 'Theory of Computation', 'COA', 'Compiler Design', 'Digital Logic', 'Engineering Mathematics', 'General Aptitude'];

function parseAnswer(input, type) {
  const text = input.trim();
  if (type !== 'NAT') return text.split(/[\s,]+/).filter(Boolean);
  if (!text) return null;
  const bounds = text.split(':').map((bound) => bound.trim() ? Number(bound) : NaN);
  if (bounds.length > 2 || bounds.some((bound) => !Number.isFinite(bound))) throw new Error('Enter a number or an inclusive min:max range');
  return bounds.length === 2 ? { min: bounds[0], max: bounds[1] } : bounds[0];
}

function answerValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return `${value.min}:${value.max}`;
  return value ?? '';
}

function QuestionEditor({ item, run, refresh, close, locked }) {
  const [type, setType] = useState(item?.question_type || 'MCQ');
  const [busy, setBusy] = useState(false);
  const itemKeys = [...new Set([...keys, ...(item?.options || []).map((option) => option.key)])];

  function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = event.nativeEvent.submitter.value;
    if (form.has('uploadPending')) {
      run(() => { throw new Error('Wait for the image upload to finish before saving.'); });
      return;
    }
    setBusy(true);
    run(async () => {
      const options = type === 'NAT' ? [] : itemKeys.map((key) => ({ key, text: form.get(`option${key}`).trim(), image_url: form.get(`figure${key}`).trim() || undefined })).filter((option) => option.text || option.image_url);
      const answer = parseAnswer(form.get('answer'), type);
      const taxonomy = { subject: form.get('subject'), chapter: form.get('chapter'), topic: form.get('topic'), subtopic: form.get('subtopic'), difficulty: form.get('difficulty') };
      const text = form.get('text');
      const images = form.get('images').split(/\s+/).filter(Boolean);
      const base = { options, question_type: type, correct_ans: answer, year: Number(form.get('year')), paper: form.get('paper'), marks: Number(form.get('marks')) };
      if (action === 'classify') {
        await api('/api/v1/pyqs/ingest', { method: 'POST', body: { ...base, text, images } });
      } else {
        const body = { ...base, taxonomy, content: { text, image_urls: images }, status: action === 'publish' ? 'PUBLISHED' : 'PENDING_REVIEW' };
        if (item) {
          const path = action === 'publish' || action === 'mark-reviewed'
            ? `/api/v1/admin/pyq/${item._id}/${action}` : `/api/v1/pyqs/${item._id}`;
          await api(path, { method: 'PATCH', body });
        } else await api('/api/v1/pyqs', { method: 'POST', body });
      }
      close();
      await refresh();
      if (action === 'mark-reviewed') return 'Question marked ready for bulk publishing';
      return action === 'publish' ? 'Question published' : 'Question saved for review';
    }).finally(() => setBusy(false));
  }

  return <form onSubmit={save} className="stack section-gap">
    {item?.reviewFlags?.length > 0 && <ul className="banner">{item.reviewFlags.map((flag, i) => <li key={i}>{flag}</li>)}</ul>}
    {item?.questionNumber && <p className="meta">{sourceLabel(item)} · {item.paperSet} · {item.section} question {item.questionNumber}</p>}
    <label className="field">Question text<textarea name="text" defaultValue={item?.content.text} required /></label>
    <FigureField name="images" label="Question image URLs, separated by spaces" initial={questionFigures(item?.content).join(' ')} multiple />
    <div className="grid">
      <label className="field">Type<select name="type" value={type} onChange={(event) => setType(event.target.value)}>{['MCQ', 'MSQ', 'NAT'].map((type) => <option key={type}>{type}</option>)}</select></label>
      <label className="field">Official answer {type === 'NAT' ? '(number or min:max)' : '(option letters)'}<input name="answer" defaultValue={answerValue(item?.correct_ans)} required /></label>
    </div>
    {type !== 'NAT' && <div className="stack">{itemKeys.map((key) => {
      const option = item?.options.find((option) => option.key === key);
      return <div className="grid" key={key}>
        <label className="field">Option {key}<input name={`option${key}`} defaultValue={option?.text} /></label>
        <FigureField name={'figure' + key} label={'Option ' + key + ' image URL'} initial={option?.image_url} />
      </div>;
    })}</div>}
    <div className="grid">
      <label className="field">Year<input type="number" name="year" min="1991" defaultValue={item?.year || new Date().getFullYear()} required /></label>
      <label className="field">Paper<input name="paper" defaultValue={item?.paper || 'CS'} required /></label>
      <label className="field">Marks<select name="marks" defaultValue={item?.marks || 1}><option>1</option><option>2</option></select></label>
      <label className="field">Difficulty<select name="difficulty" defaultValue={item?.taxonomy.difficulty || 'Medium'}>{['Easy', 'Medium', 'Hard'].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="field">Subject<select name="subject" defaultValue={item?.taxonomy.subject || 'DBMS'}>{[...new Set([...subjects, item?.taxonomy.subject].filter(Boolean))].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="field">Chapter<input name="chapter" defaultValue={item?.taxonomy.chapter} /></label>
      <label className="field">Topic<input name="topic" defaultValue={item?.taxonomy.topic} /></label>
      <label className="field">Subtopic<input name="subtopic" defaultValue={item?.taxonomy.subtopic} /></label>
    </div>
    <div className="actions">
      <button className="btn btn-primary" value="publish" disabled={busy || locked}>Publish question</button>
      {item?.reviewFlags?.length > 0 && <button className="btn" value="mark-reviewed" disabled={busy || locked}>Mark reviewed</button>}
      <button className="btn" value="save" disabled={busy || locked}>Save for review</button>
      {!item && <button className="btn" value="classify" disabled={busy || locked}>Classify with Gemini</button>}
      <button type="button" className="btn" onClick={close} disabled={busy || locked}>Close</button>
    </div>
  </form>;
}

function ReviewCard({ item, selected, editing, locked, onSelect, onReview, editor }) {
  const issues = item.reviewFlags || [];
  const needsReview = Boolean(issues.length);
  const answer = answerValue(item.correct_ans);

  return (
    <article className={'review-card' + (selected ? ' is-selected' : '')} id={'review-' + item._id}>
      <header className="review-card-bar">
        <div className="review-card-meta">
          <strong>{sourceLabel(item)}</strong>
          <span>{item.question_type} · {item.marks} {item.marks === 1 ? 'mark' : 'marks'}</span>
        </div>
        <div className="review-card-actions">
          {needsReview ? (
            <span className="review-status flagged"><AlertTriangle size={15} aria-hidden="true" /> Needs review</span>
          ) : (
            <label className="review-pick">
              <input type="checkbox" checked={selected} disabled={locked} onChange={(event) => onSelect(event.target.checked)} aria-label={'Select ' + sourceLabel(item)} />
              {selected ? 'Selected' : 'Select'}
            </label>
          )}
          <button className="btn" type="button" onClick={onReview} disabled={locked} aria-expanded={editing}>{editing ? 'Close editor' : 'Review'}</button>
        </div>
      </header>
      <div className="review-card-content">
        <div className="review-taxonomy">{[item.taxonomy?.subject, item.taxonomy?.chapter, item.taxonomy?.topic].filter(Boolean).join(' / ')}</div>
        <MathText className="question-text" text={item.content.text} />
        <FigureImages content={item.content} />
        {needsReview && !editing && <p className="review-reason">{issues[0]}{issues.length > 1 && ' · ' + (issues.length - 1) + ' more'}</p>}
        {!editing && (
          <details className="review-preview">
            <summary>{item.options?.length ? 'Options and official answer' : 'Official answer'}</summary>
            {item.options?.map((option) => (
              <div className="review-preview-option" key={option.key}>
                <strong>{option.key}</strong>
                <div>
                  <MathText text={option.text} expression />
                  <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
                </div>
              </div>
            ))}
            <p className="review-answer"><strong>Official answer</strong> {answer === '' ? 'Missing' : answer}</p>
          </details>
        )}
        {editing && editor}
      </div>
    </article>
  );
}

const filters = [
  ['all', 'All pending'],
  ['ready', 'Ready to publish'],
  ['flagged', 'Needs review'],
];

export default function Admin({ pdfImport, onImport }) {
  const [queue, setQueue] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [editing, setEditing] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState('');
  const operation = useRef('');
  const newEditor = useRef(null);
  const importing = pdfImport?.status === 'running';
  const completedImport = pdfImport?.status === 'success' ? pdfImport : null;
  const locked = Boolean(working) || importing;

  async function load(page = 1, nextFilter = filter, nextSearch = search) {
    const params = new URLSearchParams({ page, state: nextFilter, search: nextSearch });
    const { data } = await api('/api/v1/admin/pyq/pending?' + params);
    if (!data.items.length && page > 1) return load(Math.max(1, Math.min(page - 1, Math.ceil(data.total / data.limit))), nextFilter, nextSearch);
    setQueue(data);
  }

  async function run(task, kind = 'editing') {
    if (operation.current) return;
    operation.current = kind;
    setWorking(kind);
    setMessage('');
    setError('');
    try {
      setMessage(await task() || '');
    } catch (error) {
      setError(error.message);
    } finally {
      operation.current = '';
      setWorking('');
    }
  }

  useEffect(() => {
    if (importing) return;
    if (!completedImport) {
      run(() => load(queue?.page), 'loading');
      return;
    }
    setImportOpen(false);
    setEditing(null);
    setSearch('');
    setSearchInput('');
    setFilter('all');
    setSelected(new Set());
    run(() => load(1, 'all', ''), 'loading');
  }, [importing, completedImport]);

  useEffect(() => {
    if (!editing) return;
    const target = editing === 'new' ? newEditor.current : document.getElementById('review-' + editing);
    target?.scrollIntoView({ block: 'start' });
  }, [editing]);

  function changeQueue(nextFilter, nextSearch, page = 1) {
    run(async () => {
      await load(page, nextFilter, nextSearch);
      if (search !== nextSearch) setSelected(new Set());
      setFilter(nextFilter);
      setSearch(nextSearch);
      setEditing(null);
    }, 'loading');
  }

  function importPdfs(event) {
    event.preventDefault();
    if (locked || operation.current) return;
    onImport(new FormData(event.currentTarget));
  }

  function toggleSelection(id, checked) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectAllReady() {
    run(async () => {
      const { data } = await api('/api/v1/admin/pyq/pending/ready-ids?' + new URLSearchParams({ search }));
      setSelected(new Set(data.ids));
      if (filter === 'flagged') {
        await load(1, 'ready');
        setFilter('ready');
        setEditing(null);
      }
      return data.ids.length ? '' : 'There are no ready questions matching this search.';
    }, 'selecting');
  }

  function publishSelected() {
    const ids = [...selected];
    run(async () => {
      let published = 0;
      let processed = 0;
      try {
        for (let start = 0; start < ids.length; start += 100) {
          const batch = ids.slice(start, start + 100);
          const { data } = await api('/api/v1/admin/pyq/bulk-publish', { method: 'POST', body: { ids: batch } });
          published += data.published;
          processed += batch.length;
          setSelected((previous) => new Set([...previous].filter((id) => !batch.includes(id))));
          setEditing((current) => batch.includes(current) ? null : current);
        }
      } catch (error) {
        if (processed) {
          await load(queue?.page).catch(() => {});
          throw new Error(published + ' published before the batch stopped. ' + error.message);
        }
        throw error;
      }
      await load(queue?.page);
      const skipped = processed - published;
      return published + ' published.' + (skipped ? ' ' + skipped + ' changed while publishing. Refresh the selection before retrying.' : '');
    }, 'publishing');
  }

  async function refreshAfterEdit() {
    if (editing && editing !== 'new') toggleSelection(editing, false);
    await load(queue?.page);
  }

  const counts = queue?.counts;
  const first = queue?.items.length ? (queue.page - 1) * queue.limit + 1 : 0;
  const last = first ? first + queue.items.length - 1 : 0;

  return (
    <main className="wrap review-workspace">
      <header className="review-hero">
        <div>
          <h1>Question bank</h1>
          <p>Review GATE questions before they go live in practice tests.</p>
        </div>
        <div className="review-hero-actions">
          <button className="btn" onClick={() => setEditing('new')} disabled={locked}><Plus size={18} aria-hidden="true" /> Add question</button>
          <button className="btn btn-primary" onClick={() => setImportOpen((open) => !open)} disabled={locked} aria-expanded={importOpen}><FileUp size={18} aria-hidden="true" /> Import PDFs</button>
        </div>
      </header>

      {importOpen && <section className="card review-import">
        <div className="review-section-title">
          <div><h2>Import an official paper</h2><p className="meta">Use the matching question paper and answer key. Each PDF can be up to 10 MB.</p></div>
          <button type="button" className="btn icon-btn" aria-label="Close import" onClick={() => setImportOpen(false)} disabled={locked}><X size={18} /></button>
        </div>
        <form onSubmit={importPdfs} className="stack">
          <div className="grid">
            <label className="field review-file">Question paper<input type="file" name="question_paper" accept="application/pdf" required /></label>
            <label className="field review-file">Official answer key<input type="file" name="answer_key" accept="application/pdf" required /></label>
            <label className="field">Exam year<input type="number" name="year" min="1991" max={new Date().getFullYear()} required /></label>
            <label className="field">Paper set or session<input name="paperSet" placeholder="CS1 or SINGLE" pattern={'[A-Za-z0-9_\\x2d]+'} maxLength="30" required /></label>
            <input type="hidden" name="paper" value="CS" />
          </div>
          <label className="pick"><input type="checkbox" name="refreshFigures" value="yes" /> Replace flagged crops on pending questions for this paper</label>
          <button className="btn btn-primary" disabled={locked}>{importing ? 'Importing and matching PDFs…' : 'Start import'}</button>
        </form>
      </section>}

      {editing === 'new' && <section className="card review-new" ref={newEditor}>
        <h2>Add a question</h2>
        <QuestionEditor run={run} refresh={refreshAfterEdit} close={() => setEditing(null)} locked={locked} />
      </section>}

      <section aria-labelledby="queue-title" className="review-queue">
        <div className="review-section-title">
          <h2 id="queue-title">Review queue</h2>
          <form className="review-search" onSubmit={(event) => { event.preventDefault(); changeQueue(filter, searchInput.trim()); }}>
            <div className="review-search-field"><Search size={17} aria-hidden="true" /><input aria-label="Search review queue" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={100} placeholder="Topic, year or question number" /></div>
            <button className="btn" disabled={locked}>Search</button>
            {search && <button type="button" className="btn icon-btn" disabled={locked} aria-label="Clear search" onClick={() => { setSearchInput(''); changeQueue(filter, ''); }}><X size={18} /></button>}
          </form>
        </div>

        <div className="review-controls">
          <div className="review-filters" aria-label="Filter questions">
            {filters.map(([key, label]) => <button type="button" key={key} disabled={locked} aria-pressed={filter === key} onClick={() => changeQueue(key, search)}><span>{label}</span>{counts && <b>{counts[key]}</b>}</button>)}
          </div>
          <div className="review-bulk">
            <div className="review-bulk-left">
              <button className="btn" disabled={locked || !counts?.ready} onClick={selectAllReady}><CheckCheck size={17} aria-hidden="true" /> {working === 'selecting' ? 'Selecting…' : 'Select all ready'}</button>
              <span className="review-count" aria-live="polite">{selected.size} selected</span>
              {selected.size > 0 && <button className="btn review-clear" onClick={() => setSelected(new Set())} disabled={locked}>Clear</button>}
            </div>
            <button className="btn btn-primary" onClick={publishSelected} disabled={locked || !selected.size}><Check size={17} aria-hidden="true" /> {working === 'publishing' ? 'Publishing…' : 'Publish selected'}</button>
          </div>
          {message && <p className="review-feedback success" role="status"><CircleCheck size={17} aria-hidden="true" /> {message}</p>}
          {error && <p className="review-feedback failure" role="alert"><AlertTriangle size={17} aria-hidden="true" /> {error}</p>}
        </div>

        {queue?.items.length > 0 && (
          <div className="review-list-meta">
            <span>{first}–{last} of {queue.total} {search ? 'matching questions' : 'questions'}</span>
            {counts.ready > 0 && <span>Bulk selection includes all pages{search ? ' in this search' : ''}.</span>}
          </div>
        )}
        <div className="review-items" aria-busy={working === 'loading'}>
          {queue?.items.map((item) => (
            <ReviewCard key={item._id} item={item} selected={selected.has(item._id)} editing={editing === item._id} locked={locked}
              onSelect={(checked) => toggleSelection(item._id, checked)} onReview={() => setEditing(editing === item._id ? null : item._id)}
              editor={<QuestionEditor item={item} run={run} refresh={refreshAfterEdit} close={() => setEditing(null)} locked={locked} />}
            />
          ))}
          {!queue?.items.length && <div className="card review-empty">
            <ListChecks size={25} aria-hidden="true" />
            <h3>{working === 'loading' || (!queue && !error) ? 'Loading the queue…' : error && !queue ? 'Queue unavailable' : search ? 'No matching questions' : filter === 'flagged' ? 'No flagged questions' : filter === 'ready' ? 'No questions ready to publish' : 'The review queue is empty'}</h3>
            {error && !queue && <button className="btn" onClick={() => changeQueue(filter, search)} disabled={locked}>Retry</button>}
          </div>}
        </div>
        {queue?.total > queue?.limit && <nav className="review-pagination" aria-label="Review queue pages">
          <button className="btn" onClick={() => changeQueue(filter, search, queue.page - 1)} disabled={locked || queue.page === 1}><ChevronLeft size={17} aria-hidden="true" /> Previous</button>
          <span>Page {queue.page} of {Math.ceil(queue.total / queue.limit)}</span>
          <button className="btn" onClick={() => changeQueue(filter, search, queue.page + 1)} disabled={locked || last >= queue.total}>Next <ChevronRight size={17} aria-hidden="true" /></button>
        </nav>}
      </section>
    </main>
  );
}
