import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Library,
  CalendarDays,
  BookOpenCheck,
  NotebookPen,
  MessagesSquare,
  ScanSearch,
  ArrowUpRight,
  ChevronRight,
  Settings2,
  Timer,
  CheckCircle2,
  Clock3,
} from 'lucide-react';
import { api } from '../lib/api';
import { Workshop, Coach, Notebook, Mistakes } from './StudyTools';

const parts = [
  ['plan', 'Plan', CalendarDays],
  ['syllabus', 'Syllabus', Library],
  ['workshops', 'Workshops', BookOpenCheck],
  ['mistakes', 'Mistakes', ScanSearch],
  ['notes', 'Notebook', NotebookPen],
  ['coach', 'AI examiner', MessagesSquare],
];
const base = '/api/v1/study';
const format = (day, options) => new Date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
const path = (t) =>
  t.key.startsWith('topic-')
    ? '/study?tab=syllabus&topic=' + t.key
    : t.key.startsWith('card-')
      ? '/study?tab=notes&card=' + t.key
      : '/study?unit=' + t.key;
const sprint = '/mock?mode=SPRINT';

function Settings({ data: { plan, subjects, calendar }, save, cancel, busy }) {
  const [p, set] = useState(plan);
  const field = (key) => ({ value: p[key], onChange: (e) => set({ ...p, [key]: e.target.value }) });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        save({ ...p, minutes: Number(p.minutes) });
      }}
    >
      <h2>Plan around your week</h2>
      <div className="study-fields">
        <label className="field">
          Target date (optional)
          <input type="date" min={calendar.today} {...field('target')} />
        </label>
        <label className="field">
          Minutes per study day
          <input required type="number" min={10} max={180} {...field('minutes')} />
        </label>
        <label className="field">
          Focus subject
          <select {...field('focus')}>
            <option value="">Balance subjects</option>
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Day boundary
          <select {...field('zone')}>
            {[...new Set(['Asia/Kolkata', zone, p.zone])].map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="actions">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, i) => (
          <button
            className="btn"
            type="button"
            key={label}
            aria-pressed={p.days.includes(i)}
            onClick={() =>
              set({ ...p, days: p.days.includes(i) ? p.days.filter((n) => n !== i) : [...p.days, i] })
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="btn btn-primary" disabled={!p.days.length || busy}>
          Save plan
        </button>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
function Plan({ data: { calendar: c, plan, items, units, issues, online }, edit }) {
  const [index, set] = useState(0);
  const d = c.days[index];
  const checked = items.filter((i) => !i.front && !i.topic);
  const retained = checked.reduce((n, i) => n + i.retained, 0);
  const due = items.filter((i) => i.due <= c.today);
  const next = units.filter((u) => !checked.some((i) => i.key === u.id)).length;
  const remaining =
    c.horizon === null
      ? null
      : Array.from({ length: Math.min(c.horizon + 1, 366) }, (_, i) =>
          plan.days.includes((new Date(c.today).getUTCDay() + i) % 7)
        ).filter(Boolean).length;
  return (
    <div className="study-grid">
      <div className="stack">
        <section className="card stack">
          <div className="split">
            <h2>Next seven days</h2>
            <span className="meta">
              {plan.minutes} min / day · {plan.focus || 'All subjects'}
            </span>
          </div>
          <div className="study-week">
            {c.days.map((v, i) => (
              <button key={v.day} aria-pressed={i === index} onClick={() => set(i)}>
                {i === 0 ? 'Today' : format(v.day, { weekday: 'short' })}
                <b>{v.day.slice(-2)}</b>
                <small>{v.active ? v.minutes + 'm' : 'Off'}</small>
              </button>
            ))}
          </div>
          <div className="split">
            <h2>{format(d.day, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
            <span className="meta">
              {index === 0 && c.completed ? c.completed + ' done · ' : ''}
              {d.minutes} min planned
            </span>
          </div>
          <div>
            {d.tasks.map((t, i) => (
              <Link className="workshop-row" key={t.key} to={path(t)}>
                <span className="study-step">{i + 1}</span>
                <div>
                  <small>{t.subject || 'Notebook'}</small>
                  <strong>{t.title}</strong>
                  <small>{t.reason}</small>
                </div>
                <span>{t.minutes}m</span>
                <ChevronRight size={17} />
              </Link>
            ))}
          </div>
          {!d.tasks.length && (
            <div className="study-tip">
              <strong>{d.active ? 'Your schedule is clear.' : 'A day off the plan.'}</strong>
              <p>
                Try a mixed sprint to check what transfers under time pressure, or teach a concept back to the
                examiner.
              </p>
            </div>
          )}
          <div className="actions">
            {d.tasks.length > 0 && (
              <Link className="btn btn-primary" to={path(d.tasks[0])}>
                {index === 0 ? 'Start next task' : 'Study early'} <ChevronRight size={16} />
              </Link>
            )}
            <Link className="btn" to={sprint}>
              <Timer size={16} /> Generated sprint
            </Link>
          </div>
          <p className="meta">
            Each check updates this forecast. Unfinished reviews carry over. Times are estimates.
          </p>
        </section>
        <section className="card stack">
          <h2>What stuck after a break?</h2>
          <div className="study-stats">
            <div>
              <b>
                {checked.length}/{units.length}
              </b>
              Workshops tried
            </div>
            <div>
              <b>{c.examples ? retained + '/' + c.examples : '—'}</b>Delayed pairs correct
            </div>
            <div>
              <b>{due.length}</b>Due for review
            </div>
          </div>
          <p>
            {c.trained
              ? 'Personal recall model active. Estimated risk helps prioritise due workshops.'
              : 'The plan uses review intervals and your latest mistakes. After eight delayed checks with both hits and misses, it also learns which topics you’re likely to forget.'}
          </p>
          <details>
            <summary>How the plan learns</summary>
            <p>
              Both answers have to be right. Repeating a topic today gives practice. Only checks on later
              dates without reopening the lesson enter the model. It uses time since last study, past misses
              and streaks. Risk estimates are experimental. Notebook ratings stay separate.
            </p>
          </details>
          {c.certain > 0 && (
            <p>
              You felt sure on {c.certain} delayed checks and missed {c.overconfident} of them.
            </p>
          )}
          {c.evaluation && (
            <div className="study-tip">
              <strong>Does personalisation help?</strong>
              <p>
                On {c.evaluation.count} later checks, prediction error was {c.evaluation.personal} for your
                model and {c.evaluation.baseline} for your historical miss rate.
              </p>
              <small>
                Each prediction used earlier outcomes only. Brier score ranges from 0 to 1, with lower scores
                better. Small samples can be misleading.
              </small>
            </div>
          )}
          {checked.length > 0 && (
            <div>
              {checked
                .slice()
                .sort((a, b) => a.due.localeCompare(b.due))
                .slice(0, 5)
                .map((i) => (
                  <Link className="workshop-row" key={i.key} to={path(i)}>
                    <Clock3 size={18} />
                    <div>
                      <strong>{units.find((u) => u.id === i.key)?.title}</strong>
                      <small>
                        {i.count} checks · {i.retained}/{i.delayed} delayed pairs correct
                      </small>
                    </div>
                    <small>Due {i.due}</small>
                  </Link>
                ))}
            </div>
          )}
        </section>
      </div>
      <aside className="stack">
        <section className="card stack study-feature">
          <div className="actions">
            <CalendarDays size={22} />
            <strong>{plan.target || 'Your target'}</strong>
          </div>
          <h2>
            {c.horizon === null
              ? 'Choose a finish date'
              : c.horizon < 0
                ? 'Set your next goal'
                : c.horizon === 0
                  ? 'Target day'
                  : c.horizon + ' days to go'}
          </h2>
          <p>
            {remaining !== null && c.horizon >= 0
              ? remaining +
                ' study days ' +
                (c.horizon >= 366 ? 'in the next year' : 'through your target') +
                ' · ' +
                remaining * Math.floor(plan.minutes / 10) +
                ' workshop slots before reviews.'
              : 'Set a time budget and reserve days for rest.'}{' '}
            {next} workshops left to explore.
          </p>
          <button className="btn" onClick={edit}>
            <Settings2 size={16} /> Edit plan
          </button>
        </section>

        <Link to="/study?tab=coach" className="card stack study-tool">
          <MessagesSquare />
          <h2>AI examiner</h2>
          <p>Explain a rule in your own words. Check your reasoning against a worked example.</p>
          <strong>{online ? 'Start a viva' : 'Open local review'} →</strong>
        </Link>
        <Link to="/study?tab=syllabus" className="card stack study-tool">
          <Library />
          <h2>Syllabus & references</h2>
          <p>Plan reading beyond workshops. Keep a lecture link, add notes and schedule recall.</p>
        </Link>
        <Link to="/study?tab=mistakes" className="card stack study-tool">
          <ScanSearch />
          <h2>{issues.length} recent mistakes & skips</h2>
          <p>Recover the reasoning behind lost marks. Keep the lesson for your next revision.</p>
        </Link>
      </aside>
    </div>
  );
}
const resources = [
  ['CS syllabus', 'https://gate2026.iitg.ac.in/doc/GATE2026_Syllabus/CS_2026_Syllabus.pdf'],
  ['Aptitude syllabus', 'https://gate2026.iitg.ac.in/doc/GATE2026_Syllabus/GA_2026_Syllabus.pdf'],
  ['NPTEL GATE lectures', 'https://gate.nptel.ac.in/'],
];
function Workshops({ data: { items, units, subjects, calendar } }) {
  const [filter, set] = useState(''),
    [search, query] = useState('');
  const hits = units.filter(
    (u) =>
      (!filter || u.subject === filter) &&
      [u.subject, u.title, u.terms].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
  return (
    <>
      <section className="card stack">
        <div className="split">
          <h2>{hits.length} concept workshops</h2>
          <Link className="btn" to={sprint + (filter ? '&subject=' + encodeURIComponent(filter) : '')}>
            Timed set <Timer size={16} />
          </Link>
        </div>
        <p>
          Study a worked example, explain the rule and solve two related cases. Use the 2026 syllabi to check
          topics beyond this starter collection.
        </p>
        <div className="actions">
          {resources.map(([name, url]) => (
            <a key={name} target="_blank" rel="noreferrer" href={url}>
              {name} <ArrowUpRight size={13} />
            </a>
          ))}
        </div>
        <div className="study-fields">
          <input
            type="search"
            placeholder="Find a concept, e.g. cache"
            aria-label="Find a concept"
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <select aria-label="Filter by subject" value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </section>
      <div className="study-catalog">
        {subjects.map((s) => {
          const group = hits.filter((u) => u.subject === s);
          if (!group.length) return null;
          return (
            <section className="card" key={s}>
              <h2>{s}</h2>
              {group.map((u) => {
                const item = items.find((i) => i.key === u.id);
                return (
                  <Link key={u.id} className="workshop-row" to={'/study?unit=' + u.id}>
                    {item?.streak ? <CheckCircle2 size={18} /> : <BookOpenCheck size={18} />}
                    <div>
                      <strong>{u.title}</strong>
                      <small>
                        {item
                          ? item.due <= calendar.today
                            ? 'Due for review'
                            : 'Next check · ' + item.due
                          : 'New · 10 min'}
                      </small>
                    </div>
                    <ChevronRight size={16} />
                  </Link>
                );
              })}
            </section>
          );
        })}
      </div>
      {!hits.length && (
        <p>
          No matching workshop.{' '}
          <Link to="/study?tab=coach" state={{ mode: 'cards' }}>
            Make cards from your own material
          </Link>
          .
        </p>
      )}
    </>
  );
}

export default function Study() {
  const [query] = useSearchParams(),
    location = useLocation(),
    navigate = useNavigate();
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [editing, edit] = useState(false);
  const unit = query.get('unit');
  const tab = unit ? 'workshops' : query.get('tab') || 'plan';
  async function load() {
    const response = await api(base);
    setData(response.data);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    edit(false);
    setError('');
  }, [location.key]);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  const write = async (path, body, method = 'POST') => {
    const result = await api(base + path, { method, body });
    try {
      await load();
    } catch {
      setError('Saved. Refresh to update the schedule.');
    }
    return result.data;
  };
  const props = { data, run, busy, write, state: location.state || {}, navigate, query };
  const view =
    {
      syllabus: Syllabus,
      workshops: unit ? Workshop : Workshops,
      notes: Notebook,
      mistakes: Mistakes,
      coach: Coach,
      plan: Plan,
    }[tab] || Plan;
  const View = parts.some(([key]) => key === tab) ? view : Plan;
  return (
    <main className="wrap stack study">
      <div className="split">
        <h1>Study desk</h1>
        {data && (
          <span className="meta">
            {data.calendar.today} · {data.plan.zone}
          </span>
        )}
      </div>
      <nav aria-label="Study workspace" className="study-tabs">
        {parts.map(([id, label, Icon]) => (
          <Link key={id} to={'/study?tab=' + id} aria-current={tab === id ? 'page' : undefined}>
            <Icon size={17} />
            {label}
          </Link>
        ))}
      </nav>
      {error && (
        <p role="alert" className="error">
          {error}{' '}
          <button className="btn" onClick={() => run(load)}>
            Refresh data
          </button>
        </p>
      )}
      {data ? (
        editing ? (
          <Settings
            data={data}
            busy={busy}
            cancel={() => edit(false)}
            save={(p) =>
              run(async () => {
                await write('/plan', p, 'PUT');
                edit(false);
              })
            }
          />
        ) : (
          <View key={location.key} {...props} edit={() => edit(true)} />
        )
      ) : (
        !error && <p>Preparing your plan…</p>
      )}
    </main>
  );
}

function Syllabus(props) {
  const {
    data: { topics, items, subjects, units },
    query,
  } = props;
  const [search, type] = useState(''),
    [subject, filter] = useState('');
  const selected = topics.find((t) => t.id === query.get('topic'));
  const saved = (id) => items.find((i) => i.topic === id);
  const hits = topics.filter(
    (t) =>
      (!subject || subject === t.subject) &&
      [t.subject, t.title, saved(t.id)?.notes].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
  const studied = topics.filter((t) => saved(t.id)?.count).length;
  if (selected)
    return (
      <Topic
        {...props}
        topic={selected}
        record={saved(selected.id)}
        units={units.filter((u) => selected.units.includes(u.id))}
      />
    );
  return (
    <>
      <section className="card stack">
        <div className="split">
          <h2>Syllabus & references</h2>
          <strong>
            {studied} / {topics.length} self-reviewed
          </strong>
        </div>
        <progress aria-label="Self-reviewed topics" value={studied} max={topics.length} />
        <p>
          Use the 2026 outline to plan reading and keep your lecture notes together. Open a topic to schedule
          it. Self-reviews are separate from scored workshops.
        </p>
        <div className="actions">
          {resources.map(([name, url]) => (
            <a key={name} target="_blank" rel="noreferrer" href={url}>
              {name} <ArrowUpRight size={13} />
            </a>
          ))}
        </div>
        <div className="study-fields">
          <input
            type="search"
            value={search}
            onChange={(e) => type(e.target.value)}
            placeholder="Search topics and saved notes"
            aria-label="Search topics and saved notes"
          />
          <select aria-label="Syllabus subject" value={subject} onChange={(e) => filter(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </section>
      {subjects
        .filter((s) => !subject || s === subject)
        .map((s) => {
          const group = hits.filter((t) => t.subject === s);
          return group.length ? (
            <section className="card stack" key={s}>
              <div className="split">
                <h2>{s}</h2>
                <small>
                  {group.filter((t) => saved(t.id)?.count).length}/{group.length} reviewed
                </small>
              </div>
              <div>
                {group.map((t) => {
                  const i = saved(t.id);
                  return (
                    <Link className="workshop-row" key={t.id} to={path({ key: t.id })}>
                      {i?.count ? <CheckCircle2 size={18} /> : <BookOpenCheck size={18} />}
                      <div>
                        <strong>{t.title}</strong>
                        <small>
                          {[
                            i?.due ? 'Scheduled · ' + i.due : i?.count ? 'Paused' : '',
                            i?.notes ? 'Notes' : '',
                            i?.reference ? 'Reference' : '',
                            t.units.length ? 'Workshop' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Self-study'}
                        </small>
                      </div>
                      <ChevronRight size={16} />
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null;
        })}
      {!hits.length && <p>No topics match your search.</p>}
    </>
  );
}
function Topic({ topic, units, record, busy, run, write }) {
  const [notes, type] = useState(record?.notes || ''),
    [reference, link] = useState(record?.reference || '');
  const [message, notify] = useState('');
  const [hidden, hide] = useState(!!record?.count);
  const [excerpt, select] = useState('');
  const save = (action) =>
    run(async () => {
      const { due } = await write(
        '/topics/' + topic.id,
        { notes, reference, action, event: crypto.randomUUID(), revision: record?.revision || 0 },
        'PUT'
      );
      notify(
        action === 'queue'
          ? 'Added to your study queue'
          : action === 'pause'
            ? 'Schedule paused'
            : action === 'save'
              ? 'Saved notes and reference'
              : 'Next review · ' + due
      );
    });
  const dirty = notes !== (record?.notes || '') || reference !== (record?.reference || '');
  const text = excerpt || notes;
  return (
    <>
      <div>
        <Link to="/study?tab=syllabus">← Syllabus</Link> · {topic.subject}
      </div>
      <div className="study-grid">
        <section className="card stack">
          <h2>{topic.title}</h2>
          {hidden ? (
            <>
              <p>First reconstruct the idea from memory. Which assumption would invalidate your reasoning?</p>
              <button className="btn" onClick={() => hide(false)}>
                Check my notes
              </button>
            </>
          ) : (
            <>
              <label className="field">
                Lecture or reading URL
                <input
                  type="url"
                  maxLength={1000}
                  placeholder="https://"
                  value={reference}
                  onChange={(e) => link(e.target.value)}
                />
              </label>
              {record?.reference && (
                <a href={record.reference} target="_blank" rel="noreferrer">
                  Open saved reference ↗
                </a>
              )}
              <label className="field">
                My topic notes
                <textarea
                  rows={10}
                  maxLength={12000}
                  placeholder="Summarise the lecture, record a doubt, or write a worked example."
                  value={notes}
                  onChange={(e) => {
                    type(e.target.value);
                    select('');
                  }}
                  onSelect={(e) => select(notes.slice(e.target.selectionStart, e.target.selectionEnd))}
                />
              </label>
              <button className="btn btn-primary" disabled={busy || !dirty} onClick={() => save('save')}>
                Save notes
              </button>
              {dirty && <p className="meta">Unsaved changes. Save before opening another page.</p>}
              {text.trim().length >= 3 && !dirty && (
                <div className="study-tip">
                  <strong>
                    {excerpt ? 'Selected passage' : 'Your notes'} · {text.length} characters
                  </strong>
                  <p>
                    Select a passage to practise. The examiner opens with an editable excerpt of up to 2,600
                    characters.
                  </p>
                  <div className="actions">
                    <Link
                      to="/study?tab=coach"
                      state={{
                        mode: 'ask',
                        source: text.slice(0, 2600),
                        text: 'What assumption matters most in this example?',
                      }}
                    >
                      Ask AI
                    </Link>
                    <Link to="/study?tab=coach" state={{ mode: 'cards', text: text.slice(0, 3600) }}>
                      Notes to cards
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}
          <div className="actions">
            <button className="btn" disabled={busy} onClick={() => save('again')}>
              Needs revision
            </button>
            <button className="btn" disabled={busy} onClick={() => save('good')}>
              Recalled independently
            </button>
          </div>
          {message && <p role="status">{message}</p>}
        </section>
        <aside className="stack">
          <section className="card stack study-feature">
            <CalendarDays />
            <h2>{record?.due ? 'Scheduled · ' + record.due : 'Plan a reading session'}</h2>
            <p>Queue a 10-minute study task. Rate your recall to schedule the next review.</p>
            <div className="actions">
              <button className="btn" disabled={busy} onClick={() => save('queue')}>
                Add to plan
              </button>
              {record?.due && (
                <button className="btn" disabled={busy} onClick={() => save('pause')}>
                  Pause
                </button>
              )}
            </div>
            <Link to="/study">View plan →</Link>
          </section>
          <section className="card stack">
            <h2>Related work</h2>
            {units.map((u) => (
              <Link key={u.id} to={'/study?unit=' + u.id}>
                Workshop · {u.title}
              </Link>
            ))}
            <Link to={'/practice?subject=' + encodeURIComponent(topic.subject)}>
              Practise {topic.subject}
            </Link>
            <a href={resources[2][1]} target="_blank" rel="noreferrer">
              NPTEL GATE lectures ↗
            </a>
            <Link
              to="/study?tab=notes"
              state={{ draft: { front: topic.title, source: topic.subject, back: notes.slice(0, 5000) } }}
            >
              Create a recall card
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
