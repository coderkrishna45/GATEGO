import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessagesSquare, FlaskConical, NotebookPen, ArrowRight, BookOpenCheck } from 'lucide-react';
import { api } from '../lib/api';
import StudyLinks from './StudyLinks';
import MathText from './MathText';

const coach = '/study?tab=coach',
  notes = '/study?tab=notes';
const workshop = (id) => '/study?unit=' + id;
const cardPath = (key) => notes + '&card=' + key;

export function Workshop(props) {
  const u = props.data.units.find((u) => u.id === props.query.get('unit'));
  return u ? (
    <Cases {...props} unit={u} />
  ) : (
    <Link to="/study?tab=workshops">Choose an available workshop</Link>
  );
}

function Cases({ unit: u, data, run, write, busy }) {
  const record = data.items.find((i) => i.key === u.id);
  const [test, set] = useState(null),
    [score, grade] = useState(null),
    [error, report] = useState('');
  const [answers, enter] = useState(['', '']),
    [confidence, rate] = useState('');
  const [blind, reveal] = useState(!!record);
  async function next() {
    const { data } = await api('/api/v1/study/case/' + u.id);
    set({ ...data, event: crypto.randomUUID() });
    grade(null);
    enter(['', '']);
    rate('');
    report('');
  }
  useEffect(() => {
    next().catch((e) => report(e.message));
  }, []);
  function submit(e) {
    e.preventDefault();
    run(async () => {
      const { revision, version, event } = test;
      const result = await write('/case/' + u.id, {
        answers: answers.map(Number),
        confidence,
        revision,
        version,
        event,
        assisted: !!record && !blind,
      });
      grade(result);
      reveal(false);
    });
  }
  const review = score || test?.last;
  const related = data.units.filter((item) => item.requires.includes(u.id));
  return (
    <>
      <div>
        <Link to="/study?tab=workshops">← Workshops</Link> · {u.subject}
      </div>
      <div className="study-grid">
        <div className="stack">
          <section className="card stack">
            <div className="split">
              <h2>{u.title}</h2>
              <span className="meta">
                {record ? record.count + ' checks · due ' + record.due : 'First visit'}
              </span>
            </div>
            {blind ? (
              <>
                <p>Try the pair from memory. Opening the lesson makes this an assisted check.</p>
                <button className="btn" onClick={() => reveal(false)}>
                  Show lesson
                </button>
              </>
            ) : (
              <>
                <p>{u.rule}</p>
                <div className="study-tip">
                  <strong>Worked example</strong>
                  <p>{u.example}</p>
                </div>
                <div className="study-tip warn">
                  <strong>Watch for this</strong>
                  <p>{u.trap}</p>
                </div>
              </>
            )}
          </section>
          {error && (
            <p role="alert">
              {error} <button onClick={() => run(next)}>Try again</button>
            </p>
          )}
          {test && (
            <form className="card stack" onSubmit={submit}>
              <h2>
                {score
                  ? score.correct
                    ? 'Both cases correct'
                    : 'Compare your reasoning'
                  : 'Predict both outcomes'}
              </h2>
              {!score && <p>Spot what changed. Calculate each result before checking either one.</p>}
              {test.questions.map((q, i) => {
                const result = score?.results[i];
                return (
                  <div className="stack" key={i}>
                    <label className="field">
                      <strong>Case {i ? 'B' : 'A'}</strong>
                      <span>{q}</span>
                      <input
                        required
                        aria-label={'Case ' + (i ? 'B' : 'A') + ' answer'}
                        type="number"
                        step="1"
                        placeholder="Integer answer"
                        disabled={!!score || busy}
                        value={answers[i]}
                        onChange={(e) => enter(answers.map((v, n) => (n === i ? e.target.value : v)))}
                      />
                    </label>
                    {result && (
                      <div className={'study-tip ' + (result.correct ? '' : 'warn')}>
                        <strong>{result.correct ? 'Correct' : 'Expected ' + result.answer}</strong>
                        <p>{result.solution}</p>
                      </div>
                    )}
                  </div>
                );
              })}
              {!score ? (
                <>
                  <label className="field">
                    How confident are you?
                    <select required value={confidence} onChange={(e) => rate(e.target.value)}>
                      <option value="">Choose confidence</option>
                      {['Sure', 'Unsure', 'Guessing'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <button className="btn btn-primary" disabled={busy}>
                    Check both cases
                  </button>
                </>
              ) : (
                <>
                  <p role="status">
                    {!score.correct && confidence === 'Sure'
                      ? 'You were confident. Write down which assumption broke. '
                      : ''}
                    {score.assisted ? 'Assisted check · ' : ''}Next review · {score.due}
                  </p>
                  <div className="actions">
                    <Link className="btn btn-primary" to="/study">
                      Back to plan
                    </Link>
                    <button type="button" className="btn" disabled={busy} onClick={() => run(next)}>
                      Another pair
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
          {review && !blind && (
            <details open={!!score} className="card">
              <summary>Last checked pair · {review.confidence}</summary>
              {review.results.map((r, i) => (
                <div className="study-tip" key={i}>
                  <p>{r.question}</p>
                  <p>
                    Your answer · {r.response} / Key · {r.answer}
                  </p>
                  {r.solution}
                </div>
              ))}
              <Link
                to={coach}
                state={{
                  unit: u.id,
                  source: review.results
                    .map(
                      (r) => r.question + ' My answer ' + r.response + '. Key ' + r.answer + '. ' + r.solution
                    )
                    .join('\n'),
                  text: 'Compare these two cases. Which assumption matters?',
                }}
              >
                Discuss the pair with AI →
              </Link>
            </details>
          )}
        </div>
        <aside className="stack">
          <section className="card stack study-feature">
            <MessagesSquare />
            <h2>Explain it aloud</h2>
            <p>{u.oral}</p>
            <Link className="btn" to={coach} state={{ unit: u.id, mode: 'explain' }}>
              Try the examiner <ArrowRight size={16} />
            </Link>
          </section>
          <section className="card stack">
            <h2>Go further</h2>
            {u.requires.map((id) => (
              <Link key={id} to={workshop(id)}>
                Foundation · {data.units.find((x) => x.id === id)?.title}
              </Link>
            ))}
            {related.map((v) => (
              <Link key={v.id} to={workshop(v.id)}>
                Next · {v.title}
              </Link>
            ))}
            {u.lab && (
              <Link to={'/lab?mode=' + u.lab}>
                <FlaskConical size={16} /> Run the interactive lab
              </Link>
            )}
            <Link
              to={notes}
              state={{ draft: { front: u.oral, back: u.rule + ' ' + u.trap, unit: u.id, source: u.title } }}
            >
              <NotebookPen size={16} /> Make a recall card
            </Link>
            <Link to={'/mock?mode=SPRINT&subject=' + encodeURIComponent(u.subject)}>
              Timed subject sprint →
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

export function Coach({ data: { units, online }, run, state, busy }) {
  const [mode, change] = useState(state.mode || 'ask');
  const [text, type] = useState(state.text || ''),
    [unit, pick] = useState(state.unit || '');
  const [source, include] = useState(state.source || ''),
    [reply, show] = useState(null);
  const [prompt, follow] = useState('');
  const lesson = units.find((u) => u.id === unit);
  const ask = (remote) =>
    run(async () => {
      show(null);
      const { data } = await api('/api/v1/study/tutor', {
        method: 'POST',
        body:
          mode === 'cards' ? { mode, text, remote } : { mode, text, source, unit: unit || undefined, remote },
      });
      show(data);
    });
  useEffect(() => {
    if (reply) document.getElementById('examiner-answer')?.scrollIntoView({ block: 'start' });
  }, [reply]);
  const valid = text.trim().length >= 3;
  return (
    <div className="study-grid">
      <div className="stack">
        <section className="card stack">
          <div className="split">
            <h2>AI examiner</h2>
            <span className="meta">{online ? 'Groq configured' : 'Local review · AI offline'}</span>
          </div>
          <div className="actions">
            {[
              ['ask', 'Ask a question'],
              ['explain', 'Explain back'],
              ['cards', 'Notes to cards'],
            ].map(([v, label]) => (
              <button
                className="btn"
                aria-pressed={mode === v}
                key={v}
                onClick={() => {
                  change(v);
                  show(null);
                  follow('');
                  type('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {mode !== 'cards' && (
            <label className="field">
              Workshop source
              <select
                value={unit}
                onChange={(e) => {
                  pick(e.target.value);
                  show(null);
                  follow('');
                }}
              >
                <option value="">Match lessons automatically</option>
                {units.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.subject} · {u.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode !== 'cards' && (
            <label className="field">
              Extra context (optional)
              <textarea
                rows={source ? 5 : 2}
                placeholder="Paste a result, textbook excerpt or your working"
                value={source}
                maxLength={2600}
                onChange={(e) => include(e.target.value)}
              />
            </label>
          )}
          {mode === 'explain' && (
            <div className="study-tip">
              <strong>
                {prompt ||
                  lesson?.oral ||
                  'Choose a workshop for a viva question, or explain a concept from your notes.'}
              </strong>
            </div>
          )}
          <label className="field">
            {mode === 'cards' ? 'Your notes' : mode === 'explain' ? 'Your explanation' : 'Your question'}
            <textarea
              rows={5}
              value={text}
              maxLength={3600}
              onChange={(e) => type(e.target.value)}
              placeholder={
                mode === 'cards'
                  ? 'Paste a section of your lecture notes'
                  : mode === 'explain'
                    ? 'State your assumptions. Explain each step.'
                    : 'How do I find the line number in a direct mapped cache?'
              }
            />
          </label>
          <div className="actions">
            {online && (
              <button className="btn btn-primary" disabled={busy || !valid} onClick={() => ask(true)}>
                <MessagesSquare size={17} /> Ask AI examiner
              </button>
            )}
            <button
              className={'btn ' + (!online ? 'btn-primary' : '')}
              disabled={busy || !valid}
              onClick={() => ask(false)}
            >
              Use local sources
            </button>
          </div>
          <p className="meta">
            {online
              ? 'Ask AI sends your text, context and selected or matched lessons to Groq. Omit private data. '
              : ''}
            Local review searches lessons and builds fill-in prompts on this server. It cannot assess your
            explanation.
          </p>
        </section>
        {busy && <p role="status">Checking sources…</p>}
        {reply && (
          <section className="card stack" aria-live="polite" id="examiner-answer">
            <h2>{reply.engine === 'local' ? 'Local source review' : 'Examiner feedback'}</h2>
            <p className="study-preserve">{reply.answer}</p>
            {reply.quote && (
              <blockquote className="study-tip">
                {reply.quote}
                <p className="meta">{reply.title || 'Workshop reminder'}</p>
              </blockquote>
            )}
            {reply.engine === 'groq' && (
              <p className="meta">
                Quoted text was found in the source. Verify the AI’s interpretation before relying on it.
              </p>
            )}
            {reply.followUp && (
              <div className="stack">
                <strong>{reply.followUp}</strong>
                <button
                  className="btn"
                  onClick={() => {
                    follow(reply.followUp);
                    type('');
                    change('explain');
                    pick(reply.sources.find((s) => s.id)?.id || unit);
                    include(
                      ('Viva question · ' + reply.followUp + '\n' + (mode === 'cards' ? text : source)).slice(
                        0,
                        2600
                      )
                    );
                    show(null);
                    window.scrollTo(0, 0);
                  }}
                >
                  Answer follow-up
                </button>
              </div>
            )}
            {reply.cards.map((c, i) => (
              <div className="study-tip" key={i}>
                <strong>{c.prompt}</strong>
                <p>{c.quote}</p>
                <Link
                  to={notes}
                  state={{ draft: { front: c.prompt, back: c.quote, unit: c.id, source: c.title } }}
                >
                  Edit & save card →
                </Link>
              </div>
            ))}
            {reply.sources.map((s, i) => (
              <details key={i}>
                <summary>
                  Source {i + 1} · {s.title}
                </summary>
                <p className="study-preserve">{s.content}</p>
                {s.id && <Link to={workshop(s.id)}>Try a pair</Link>}
              </details>
            ))}
          </section>
        )}
      </div>
      <aside className="stack">
        {lesson && mode !== 'cards' ? (
          <section className="card stack">
            <BookOpenCheck />
            <h2>{lesson.title}</h2>
            <p>{lesson.rule}</p>
            <p>{lesson.example}</p>
            <p>{lesson.trap}</p>
            <Link to={workshop(unit)}>Test the idea →</Link>
          </section>
        ) : (
          <section className="card stack study-feature">
            <MessagesSquare />
            <h2>Try a viva</h2>
            <p>Pick a prompt. Defend your reasoning and test the rule on a new pair.</p>
            {units
              .filter((u) => u.lab)
              .slice(0, 4)
              .map((u) => (
                <button
                  className="btn"
                  key={u.id}
                  onClick={() => {
                    change('explain');
                    pick(u.id);
                    follow('');
                    show(null);
                    type('');
                    window.scrollTo(0, 0);
                  }}
                >
                  {u.title}
                </button>
              ))}
          </section>
        )}
        <section className="card stack">
          <h2>Use your own material</h2>
          <p>
            Bring a lecture excerpt or a corrected solution. Turn it into prompts you can revise on later
            days.
          </p>
          <Link to={notes}>Open notebook →</Link>
        </section>
      </aside>
    </div>
  );
}

function Editor({ draft, save, cancel, busy }) {
  const [item, set] = useState({ category: 'Notes', source: 'My notes', front: '', back: '', ...draft });
  const field = (name) => ({ value: item[name], onChange: (e) => set({ ...item, [name]: e.target.value }) });
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        save(item);
      }}
    >
      <h2>{item.key ? 'Edit recall card' : 'Create a recall card'}</h2>
      <label className="field">
        Recall prompt
        <textarea
          required
          rows={3}
          minLength={3}
          maxLength={900}
          {...field('front')}
          placeholder="What assumption made my first solution fail?"
        />
      </label>
      <label className="field">
        Answer & reasoning
        <textarea
          required
          rows={5}
          minLength={2}
          maxLength={5000}
          {...field('back')}
          placeholder="Explain the rule and how you’ll recognise it next time."
        />
      </label>
      <div className="study-fields">
        <label className="field">
          Category
          <select {...field('category')}>
            {['Concept', 'Calculation', 'Misread', 'Time', 'Guess', 'Notes'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Source
          <input maxLength={180} {...field('source')} />
        </label>
      </div>
      {item.key && (
        <p className="meta">Editing the prompt or answer restarts the review schedule for this card.</p>
      )}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}>
          Save card
        </button>
        <button className="btn" type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Notebook({ data: { items, calendar }, state, query, navigate, run, write, busy }) {
  const [draft, edit] = useState(state.draft);
  const [show, flip] = useState(false),
    [search, type] = useState(''),
    [message, notify] = useState('');
  const [confirm, remove] = useState(false);
  const cards = items.filter((i) => i.front).sort((a, b) => a.due.localeCompare(b.due));
  const due = cards.filter((i) => i.due <= calendar.today);
  const card = cards.find((i) => i.key === query.get('card')) || due[0] || cards[0];
  const matches = cards.filter((i) =>
    [i.front, i.back, i.category, i.source].join(' ').toLowerCase().includes(search.toLowerCase())
  );
  function save({ front, back, source, category, unit, key, revision }) {
    run(async () => {
      const result = await write(
        '/cards' + (key ? '/' + key : ''),
        { front, back, source, category, unit, revision },
        key ? 'PUT' : 'POST'
      );
      navigate(cardPath(result.key), { replace: true });
    });
  }
  function review(rating) {
    run(async () => {
      const result = await write('/cards/' + card.key + '/review', {
        revision: card.revision,
        event: crypto.randomUUID(),
        rating,
      });
      notify('Next review · ' + result.due);
      flip(false);
    });
  }
  return (
    <div className="study-grid">
      <div className="stack">
        <div className="split">
          <h2>Notebook · {due.length} due</h2>
          <div className="actions">
            <Link to={coach} state={{ mode: 'cards' }}>
              Notes to cards
            </Link>
            <button className="btn btn-primary" onClick={() => edit({})}>
              New card
            </button>
          </div>
        </div>
        {draft ? (
          <Editor
            key={draft.key || draft.front}
            draft={draft}
            busy={busy}
            save={save}
            cancel={() => edit(null)}
          />
        ) : card ? (
          <section className="card stack">
            <div className="split">
              <span className="meta">
                {card.category} · {card.source}
              </span>
              <span className="meta">Due {card.due}</span>
            </div>
            <h2 className="study-preserve">{card.front}</h2>
            {show ? (
              <>
                <div className="study-tip study-preserve">{card.back}</div>
                <strong>Could you recall this unaided?</strong>
                <div className="actions">
                  {[
                    ['again', 'Forgot'],
                    ['hard', 'With effort'],
                    ['good', 'Recalled'],
                  ].map(([key, label]) => (
                    <button key={key} className="btn" disabled={busy} onClick={() => review(key)}>
                      {label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <button
                className="btn"
                onClick={() => {
                  flip(true);
                  notify('');
                }}
              >
                Reveal answer
              </button>
            )}
            {message && <p role="status">{message}</p>}
            {due.some((i) => i.key !== card.key) && (
              <Link to={cardPath(due.find((i) => i.key !== card.key).key)}>Next due card →</Link>
            )}
            <div className="actions">
              <button className="btn" onClick={() => edit(card)}>
                Edit
              </button>
              <Link
                to={coach}
                state={{
                  source: (card.front + '\n' + card.back).slice(0, 2600),
                  unit: card.unit,
                  mode: 'explain',
                }}
              >
                Explain back
              </Link>
              {card.unit && <Link to={workshop(card.unit)}>Workshop</Link>}
              <button className="btn" onClick={() => remove(true)}>
                Delete
              </button>
            </div>
            {confirm && (
              <div className="actions">
                Permanently remove this card?
                <button
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await write('/cards/' + card.key, undefined, 'DELETE');
                      navigate(notes, { replace: true });
                    })
                  }
                >
                  Delete permanently
                </button>
                <button className="btn" onClick={() => remove(false)}>
                  Keep
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="card stack">
            <NotebookPen />
            <h2>What do you want to remember?</h2>
            <p>
              Save a rule from a lecture, a tricky assumption or a fix from your latest test. Your plan will
              bring it back for recall.
            </p>
            <Link to="/study?tab=mistakes">Review mistakes →</Link>
          </section>
        )}
      </div>
      <aside className="card stack">
        <h2>All cards · {cards.length}</h2>
        <input
          type="search"
          placeholder="Search notes or categories"
          aria-label="Search notebook"
          value={search}
          onChange={(e) => type(e.target.value)}
        />
        {matches.map((i) => (
          <Link className="workshop-row" key={i.key} to={cardPath(i.key)}>
            <div>
              <strong>{i.front.slice(0, 100)}</strong>
              <small>
                {i.category} · {i.due <= calendar.today ? 'Due now' : i.due}
              </small>
            </div>
          </Link>
        ))}
      </aside>
    </div>
  );
}

export function Mistakes({ data: { issues, items } }) {
  const [filter, set] = useState('');
  const list = issues.filter((i) =>
    [i.tag, i.kind, i.subject, i.title, i.stem].join(' ').toLowerCase().includes(filter.toLowerCase())
  );
  const loss = list.reduce((sum, i) => sum + (i.penalty || 0), 0);
  const reasons = items
    .filter((i) => i.front && i.category !== 'Notes')
    .reduce((counts, i) => ({ ...counts, [i.category]: (counts[i.category] || 0) + 1 }), {});
  return (
    <>
      <section className="card stack">
        <div className="split">
          <h2>Repair queue · {list.length}</h2>
          <span>{loss.toFixed(2)} negative marks in these tests</span>
        </div>
        <p>
          Up to 50 unresolved questions from your last eight submitted tests and 100 practice answers. A
          correct retry clears that question. Keep the reasoning in your notebook.
        </p>
        {!!Object.keys(reasons).length && (
          <p>
            Notebook categories ·{' '}
            {Object.entries(reasons)
              .map(([s, n]) => s + ' ' + n)
              .join(' · ')}
          </p>
        )}
        <input
          type="search"
          placeholder="Find a subject, topic, skipped or incorrect"
          aria-label="Search mistakes"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
      </section>
      {list.map((i) => (
        <section key={i.id} className="card stack">
          <div className="split">
            <strong>
              {i.subject} · {i.title}
            </strong>
            <span className="meta">
              {i.kind} {i.order ? 'Q' + i.order : ''} · {i.tag} {i.penalty ? ' · −' + i.penalty : ''}{' '}
              {i.seconds ? ' · ' + i.seconds + 's' : ''}
            </span>
          </div>
          <MathText text={i.stem} />
          <details>
            <summary>Compare your answer with the key</summary>
            <p className="study-preserve">{i.options}</p>
            <p>
              You · {i.answer} / Key · {i.key}
            </p>
            <MathText text={i.explanation} />
          </details>
          <div className="split">
            <StudyLinks issue={i} />
            <Link to={i.link}>Open original →</Link>
          </div>
        </section>
      ))}
      {!list.length && (
        <div className="card stack">
          <p>
            {filter
              ? 'No matches.'
              : 'No unresolved answers in this window. Try a generated sprint to test your recall.'}
          </p>
          <Link to="/mock?mode=SPRINT">Build a timed set →</Link>
        </div>
      )}
    </>
  );
}
