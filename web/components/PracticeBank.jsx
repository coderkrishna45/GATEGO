import { PageHeading } from './Desk';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { api } from '../lib/api';
import DirectQuestion from './DirectQuestion';
import PracticeQuestionMeta from './PracticeQuestionMeta';

const statusFilters = [
  ['ALL', 'All'],
  ['UNSOLVED', 'Unsolved'],
  ['SOLVED', 'Solved'],
  ['INCORRECT', 'Incorrect'],
  ['SAVED', 'Saved'],
];
const typeFilters = [
  ['', 'Any type'],
  ['MCQ', 'MCQ'],
  ['MSQ', 'MSQ'],
  ['NAT', 'NAT'],
];

function FilterPills({ label, values, value, onChange }) {
  return (
    <div className="practice-filter-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="practice-pills">
        {values.map(([key, text]) => (
          <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function TopicTree({ subjects, query, setFilter }) {
  return (
    <aside className="card practice-topics" aria-labelledby="bank-topics">
      <div className="practice-tree-header">
        <h2 id="bank-topics">Browse topics</h2>
        {query.get('subject') && (
          <button className="btn" type="button" onClick={() => setFilter('subject', '')}>
            All subjects
          </button>
        )}
      </div>
      <p className="meta">Questions attempted in practice and mocks.</p>
      <div className="practice-tree">
        {subjects.map((subject) => {
          const open = query.get('subject') === subject.name;
          return (
            <div key={subject.name} className="practice-subject">
              <button
                type="button"
                className="practice-tree-toggle"
                aria-expanded={open}
                onClick={() => setFilter('subject', open ? '' : subject.name)}
              >
                {open ? (
                  <ChevronDown size={16} aria-hidden="true" />
                ) : (
                  <ChevronRight size={16} aria-hidden="true" />
                )}
                <strong>{subject.name}</strong>
                <span>
                  {subject.solved_count}/{subject.total_questions}
                </span>
              </button>
              <progress
                aria-label={subject.name + ' coverage'}
                max={subject.total_questions || 1}
                value={subject.solved_count}
              />
              {open && (
                <div className="practice-chapters">
                  {subject.chapters.map((chapter) => {
                    const expanded = query.get('chapter') === chapter.name;
                    return (
                      <div key={chapter.name}>
                        <button
                          type="button"
                          className="practice-tree-toggle"
                          aria-expanded={expanded}
                          onClick={() => setFilter('chapter', expanded ? '' : chapter.name)}
                        >
                          {expanded ? (
                            <ChevronDown size={15} aria-hidden="true" />
                          ) : (
                            <ChevronRight size={15} aria-hidden="true" />
                          )}
                          <strong>{chapter.name}</strong>
                          <span>
                            {chapter.solved_count}/{chapter.total_questions}
                          </span>
                        </button>
                        {expanded && (
                          <ul className="practice-topic-list">
                            {chapter.topics.map((topic) => {
                              const active = query.get('topic') === topic.name;
                              return (
                                <li key={topic.name}>
                                  <button
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setFilter('topic', active ? '' : topic.name)}
                                  >
                                    <span>{topic.name}</span>
                                    <small>
                                      {topic.solved_count}/{topic.total_questions}
                                    </small>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {subjects.length === 0 && <p className="meta">Topics appear when questions are published.</p>}
      </div>
    </aside>
  );
}

function BankQuestions({ query, taxonomy, setFilter, setPage, reset }) {
  const params = query.toString();
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState(query.get('search') || '');
  useEffect(() => setSearch(query.get('search') || ''), [params]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api('/api/v1/practice/questions?' + params)
      .then(({ data }) => {
        if (active) {
          setResult({ params, data });
          setError(null);
        }
      })
      .catch((failure) => {
        if (active) setError({ params, message: failure.message });
      });
    return () => {
      active = false;
    };
  }, [params, reload]);

  const list = result?.params === params ? result.data : null;
  const failure = error?.params === params ? error.message : '';
  const scope = ['subject', 'chapter', 'topic'].map((key) => query.get(key)).filter(Boolean);
  const lastPage = list ? Math.max(1, Math.ceil(list.total / list.limit)) : 1;

  useEffect(() => {
    if (!list) return;
    const y = sessionStorage.getItem('bank:' + params);
    if (y !== null) {
      window.scrollTo(0, Number(y));
      sessionStorage.removeItem('bank:' + params);
    }
  }, [list, params]);
  return (
    <section className="practice-bank-list" aria-label="Questions">
      <form
        className="split"
        onSubmit={(e) => {
          e.preventDefault();
          setFilter('search', search.trim());
        }}
      >
        <input
          aria-label="Search questions"
          placeholder="Search by question text or topic"
          value={search}
          maxLength={120}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="btn btn-primary">Search</button>
      </form>
      <div className="actions">
        {[...query]
          .filter(([key]) => key !== 'page')
          .map(([key, value]) => (
            <button className="btn chip" key={key} onClick={() => setFilter(key, '')}>
              {value} ×
            </button>
          ))}
      </div>
      <div className="card practice-filter-card">
        <div className="practice-list-heading">
          <div>
            <h2 id="bank-questions">{scope.at(-1) || 'All questions'}</h2>
            {scope.length > 1 && <p className="meta">{scope.slice(0, -1).join(' / ')}</p>}
          </div>
          <div className="bank-tools">
            {params && (
              <button type="button" className="btn" onClick={reset}>
                Reset filters
              </button>
            )}
            <button
              type="button"
              className="btn filter-toggle"
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              aria-controls="advanced-filters"
            >
              <SlidersHorizontal size={15} /> {expanded ? 'Fewer filters' : 'More filters'}
            </button>
          </div>
        </div>
        <FilterPills
          label="Status"
          values={statusFilters}
          value={query.get('status') || 'ALL'}
          onChange={(value) => setFilter('status', value === 'ALL' ? '' : value)}
        />
        <div id="advanced-filters" className={expanded ? 'expanded' : ''}>
          <FilterPills
            label="Question type"
            values={typeFilters}
            value={query.get('question_type') || ''}
            onChange={(value) => setFilter('question_type', value)}
          />
          <div className="grid">
            <label className="field">
              Difficulty
              <select
                value={query.get('difficulty') || ''}
                onChange={(event) => setFilter('difficulty', event.target.value)}
              >
                <option value="">Any difficulty</option>
                {['Easy', 'Medium', 'Hard'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Paper
              <select
                value={query.get('paperSet') || ''}
                onChange={(event) => setFilter('paperSet', event.target.value)}
              >
                <option value="">All questions</option>
                <option value="OFFICIAL">All official papers</option>
                <option value="CS">CS · Single session</option>
                <option value="CS1">CS1</option>
                <option value="CS2">CS2</option>
              </select>
            </label>
            <label className="field">
              Year
              <select
                value={query.get('year') || ''}
                onChange={(event) => setFilter('year', event.target.value)}
              >
                <option value="">Any year</option>
                {[
                  ...new Set([...(taxonomy?.years || []).map(String), query.get('year')].filter(Boolean)),
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {failure ? (
        <div className="card">
          <p className="error" role="alert">
            {failure}
          </p>
          <button
            className="btn section-gap"
            onClick={() => {
              setError(null);
              setReload((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !list ? (
        <p role="status">Loading questions…</p>
      ) : (
        <>
          <p className="meta practice-results-count" role="status">
            {list.total} {list.total === 1 ? 'question' : 'questions'}
          </p>
          {!list.items.length && (
            <div className="card practice-empty">
              <div className="actions">
                <Link to="/study?tab=workshops">Explore workshops</Link>
                <Link to="/mock?mode=SPRINT">Generate a timed set</Link>
              </div>
              <BookOpen size={24} aria-hidden="true" />
              <p>
                {list.page > lastPage
                  ? 'This page has no questions left.'
                  : 'No questions match these filters.'}
              </p>
              <Link to="/samples">Try a worked sample</Link>
              {list.page > lastPage && (
                <button className="btn" onClick={() => setPage(lastPage)}>
                  Go to page {lastPage}
                </button>
              )}
            </div>
          )}
          <ul className="practice-results">
            {list.items.map((question) => (
              <li key={question.id}>
                <Link
                  className="item practice-result"
                  onClick={() => sessionStorage.setItem('bank:' + params, String(window.scrollY))}
                  to={'/practice/' + question.id + (params ? '?' + params : '')}
                >
                  <div>
                    <p className="excerpt">{question.content?.text}</p>
                    <PracticeQuestionMeta question={question} />
                    <p className="meta">
                      {[question.taxonomy?.subject, question.taxonomy?.chapter, question.taxonomy?.topic]
                        .filter(Boolean)
                        .join(' / ')}
                    </p>
                  </div>
                  <ChevronRight size={19} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {list.total > list.limit && list.page <= lastPage && (
            <nav className="review-pagination" aria-label="Question bank pages">
              <button className="btn" disabled={list.page === 1} onClick={() => setPage(list.page - 1)}>
                Previous page
              </button>
              <span>
                Page {list.page} of {lastPage}
              </span>
              <button
                className="btn"
                disabled={list.page === lastPage}
                onClick={() => setPage(list.page + 1)}
              >
                Next page
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

export default function PracticeBank() {
  const { questionId } = useParams();
  const [query, setQuery] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [taxonomy, setTaxonomy] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (questionId) return;
    let active = true;
    api('/api/v1/practice/taxonomy')
      .then(({ data }) => {
        if (active) {
          setTaxonomy(data);
          setError('');
        }
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [questionId, reload]);

  function setFilter(field, value) {
    const next = new URLSearchParams(query);
    next.delete('page');
    if (['subject', 'chapter', 'topic'].includes(field)) next.delete('skillId');
    if (field === 'subject') next.delete('chapter');
    if (field === 'subject' || field === 'chapter') next.delete('topic');
    if (value) next.set(field, value);
    else next.delete(field);
    setQuery(next);
  }

  function setPage(page) {
    const next = new URLSearchParams(query);
    if (page === 1) next.delete('page');
    else next.set('page', page);
    setQuery(next);
  }

  if (questionId) return <DirectQuestion id={questionId} query={query.toString()} />;
  return (
    <main className={'wrap practice-bank' + (open ? ' filters-open' : '')}>
      <header className="split">
        <PageHeading>Question bank</PageHeading>
        <button className="btn mobile-filter" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show results' : 'Filters · ' + [...query.keys()].filter((k) => k !== 'page').length}
        </button>
      </header>
      <div className="practice-bank-layout">
        {taxonomy ? (
          <TopicTree subjects={taxonomy.subjects} query={query} setFilter={setFilter} />
        ) : (
          <aside className="card">
            {error ? (
              <>
                <p className="error" role="alert">
                  {error}
                </p>
                <button
                  className="btn section-gap"
                  onClick={() => {
                    setError('');
                    setReload((n) => n + 1);
                  }}
                >
                  Retry topics
                </button>
              </>
            ) : (
              <p role="status">Loading topics…</p>
            )}
          </aside>
        )}
        <BankQuestions
          query={query}
          taxonomy={taxonomy}
          setFilter={setFilter}
          setPage={setPage}
          reset={() => setQuery({})}
        />
      </div>
    </main>
  );
}
