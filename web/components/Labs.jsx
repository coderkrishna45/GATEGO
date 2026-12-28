import FocusButton from './FocusButton';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Desk, { PageHeading } from './Desk';
import { ProcessChart, RecursionTree, PacketChart } from './LabFigures';
import {
  ArrowRight,
  Cpu,
  Database,
  MemoryStick,
  Network,
  Workflow,
  Timer,
  RotateCcw,
  Compass,
  ArrowLeftRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { decimal } from '../lib/format';
import {
  initial,
  freshCase,
  matching,
  methods,
  predictions,
  schedule,
  selectCase,
  verify,
  cacheTrace,
  conflicts,
  recursionLevels,
  pipeline,
} from '../lib/lab.mjs';
import { useAuth } from './Auth';

export function Timeline({ input, reveal = true }) {
  const rows = schedule(input);
  return (
    <div className="schedule">
      {reveal && (
        <div className="timeline" aria-label="Execution order">
          {rows.flatMap((r) => [
            r.idle > 0 && (
              <span className="idle" key={'idle' + r.id} style={{ flex: r.idle }}>
                Idle
              </span>
            ),
            <span key={r.id} className={'job j' + r.id} style={{ flex: r.burst }}>
              P{r.id}
              <small>
                {r.start}–{r.end}
              </small>
            </span>,
          ])}
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th>Process</th>
            <th>Arrival (ms)</th>
            <th>Burst (ms)</th>
            {reveal && (
              <>
                <th>Start</th>
                <th>Wait</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {input.map(([a, b], i) => {
            const r = rows.find((row) => row.id === i + 1);
            return (
              <tr key={i}>
                <th>
                  <i className={'j' + r.id} />P{r.id}
                </th>
                <td>{a}</td>
                <td>{b}</td>
                {reveal && (
                  <>
                    <td>{r.start}</td>
                    <td>
                      {r.start} − {a} = <b>{r.wait}</b>
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Explore({ original }) {
  const [t, setT] = useState(original);
  const [checks, setChecks] = useState(null);
  const input = [
    [0, 8],
    [0, 4],
    [t, 2],
  ];
  const scores = predictions(input);
  return (
    <section className="card stack">
      <div className="split">
        <h2>Change one arrival</h2>
        <button className="btn" onClick={() => setT(0)}>
          <RotateCcw size={15} />
          Reset
        </button>
      </div>
      <label className="field">
        P3 arrives at {t} ms
        <input type="range" min="0" max="16" value={t} onChange={(e) => setT(Number(e.target.value))} />
      </label>
      <Timeline input={input} />
      <div className="grid">
        <div className="stat">
          Mean start<b>{scores.start} ms</b>
        </div>
        <div className="stat">
          Mean wait<b>{scores.wait} ms</b>
        </div>
      </div>
      <p>
        {t === 0
          ? 'The two methods agree only because all processes arrived at zero.'
          : t > 12
            ? 'The CPU idles until P3 arrives. P3 never waits.'
            : 'P3 cannot wait before it arrives. Its wait falls by ' + t + ' ms.'}
      </p>
      <details>
        <summary>Verify the simulator</summary>
        <p>
          Compare execution order, waits and finishing time with a second model that counts queue time one
          tick at a time. Three jobs, arrivals 0–4 and bursts 1–5.
        </p>
        <button className="btn" onClick={() => setChecks(verify())}>
          Compare 15,625 schedules
        </button>
        {checks !== null && (
          <p role="status">{(15625 - checks).toLocaleString('en-US')} of 15,625 agree on these inputs.</p>
        )}
      </details>
    </section>
  );
}

const pendingKey = 'guest-lab';
export async function saveGuest() {
  const events = JSON.parse(sessionStorage.getItem(pendingKey) || '[]');
  for (const body of events) await api('/api/v1/learning/lab', { method: 'POST', body });
  sessionStorage.removeItem(pendingKey);
}

function Scheduling({ user }) {
  const questionPanel = useRef(null);
  const [history, setHistory] = useState(null);
  const [input, setInput] = useState(initial);
  const [answer, setAnswer] = useState('');
  const [prediction, setPrediction] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [selection, setSelection] = useState(null);
  const [hint, setHint] = useState('unused');
  const [confidence, setConfidence] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [start, setStart] = useState(Date.now);
  const [reason, setReason] = useState(
    'First, all processes arrive together. In the next step, one arrives later.'
  );
  const [confirmation, setConfirmation] = useState('');
  const [fixed, setFixed] = useState(false);
  useEffect(() => {
    if (!user) {
      setHistory({ used: [] });
      return;
    }
    api('/api/v1/learning/lab')
      .then(({ data }) => {
        setHistory(data);
        if (data.used.length) {
          const due = data.due && data.due <= Date.now();
          setInput(freshCase(data.used, due));
          setReason(
            due
              ? 'Seven-day check · different arrival pattern'
              : 'New schedule · practise without repeating numbers'
          );
        }
      })
      .catch((e) => setError(e.message));
  }, [user]);
  function next(jobs, why) {
    questionPanel.current?.scrollIntoView({ block: 'start' });
    setReason(why);
    setInput(jobs);
    setAnswer('');
    setOutcome(null);
    setPrediction(null);
    setHint('unused');
    setConfidence('');
    setStart(Date.now());
    setConfirmation('');
    setFixed(false);
  }
  async function record(value, assisted, method, step) {
    const body = {
      step,
      input,
      answer: value,
      assisted,
      confidence,
      reason,
      method,
      eventId: crypto.randomUUID(),
      seconds: Math.min(86400, Math.max(0, Math.round((Date.now() - start) / 1000))),
    };
    if (user) {
      const { data } = await api('/api/v1/learning/lab', { method: 'POST', body });
      setHistory(data);
      return data.used;
    }
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) || '[]');
    sessionStorage.setItem(pendingKey, JSON.stringify([...pending, body].slice(-20)));
    const used = [...history.used, JSON.stringify(input)];
    setHistory({ used });
    return used;
  }
  async function check(event) {
    event.preventDefault();
    if (busy || !decimal(answer)) return;
    const value = Number(answer);
    setBusy(true);
    setError('');
    try {
      const used = await record(value, hint !== 'unused', confirmation);
      if (input === initial) {
        const pick = selectCase(input, value, used);
        if (pick) {
          setSelection({ ...pick, first: value });
          next(pick.input, 'Only P3’s arrival changed. Predict again before comparing the methods.');
          return;
        }
      }
      setOutcome(value);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!history) return <p>{error || 'Preparing your case…'}</p>;
  if (!input) return <p>All distinct schedules in this set are complete.</p>;
  const scores = predictions(input);
  const correct = outcome === scores.wait;
  const matches = matching(input, outcome);
  const reveal = outcome !== null;
  const rows = schedule(input);
  const row = matches.includes('turn')
    ? rows[0]
    : (matches.includes('continuous') && !correct ? rows.find((r) => r.idle > 0) : undefined) ||
      rows.find((r) => r.arrival > 0) ||
      rows[0];
  return (
    <>
      <div className="lab-grid" ref={questionPanel}>
        <section className="card stack">
          <div className="split">
            <span className="eyebrow" aria-live="polite">
              {input === initial
                ? 'Step 1 of 2 · CPU scheduling'
                : selection
                  ? 'Step 2 of 2 · New arrival'
                  : 'CPU scheduling · New case'}
            </span>
            <span className="meta">
              <Timer size={15} /> 2 min
            </span>
          </div>
          <h2>What is the average waiting time?</h2>
          <p>
            One CPU runs processes in arrival order (FCFS). Break ties by process number. Ignore switching
            time.
          </p>
          {!reveal && <p className={selection ? 'insight' : 'meta'}>{reason}</p>}
          <Timeline input={input} reveal={reveal} />
          {!reveal && (
            <form className="stack" onSubmit={check}>
              <label className="field">
                Average wait in ms · round to two decimals
                <input
                  inputMode="decimal"
                  placeholder="Your prediction"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  maxLength={10}
                  required
                />
              </label>
              <div className="tabs confidence">
                <span>Confidence</span>
                {['Sure', 'Unsure', 'Guessing'].map((c) => (
                  <button
                    type="button"
                    key={c}
                    aria-pressed={confidence === c}
                    onClick={() => setConfidence(c === confidence ? '' : c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="actions">
                <button disabled={!decimal(answer) || busy} className="btn btn-primary">
                  Check prediction <ArrowRight size={17} />
                </button>
                {!reason.startsWith('Seven-day') && (
                  <button
                    className="btn"
                    type="button"
                    onClick={() => setHint(hint === 'shown' ? 'hidden' : 'shown')}
                  >
                    {hint === 'shown' ? 'Hide hint' : 'Show hint'}
                  </button>
                )}
              </div>
              {hint === 'shown' && (
                <p>
                  Count only the time a process is ready but waiting to run. Using a hint counts as assisted
                  practice.
                </p>
              )}
            </form>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </section>
        <aside className={reveal ? 'card stack' : 'stack'}>
          {!reveal && (
            <>
              <ProcessChart input={input} />
              <section className="mountain">
                <span className="eyebrow">
                  <Compass size={16} /> Guided practice
                </span>
                <h2>Operating systems</h2>
                <p>Try a scheduling question with a worked solution.</p>
                <Link to={user ? '/practice?search=scheduling' : '/samples'}>
                  Open practice <ArrowRight size={15} />
                </Link>
              </section>
            </>
          )}
          {reveal && (
            <>
              <h2 role="status">
                {correct
                  ? hint !== 'unused'
                    ? 'Correct with help'
                    : 'Correct prediction'
                  : 'Compare your calculation'}
              </h2>
              <p>
                You predicted {outcome} ms. Mean wait = (
                {schedule(input)
                  .map((r) => r.wait)
                  .join(' + ')}
                ) ÷ {input.length} = <strong>{scores.wait} ms</strong>.
              </p>
              {selection && (
                <p>
                  Your first prediction was {selection.first} ms. When everyone arrived together, the mean
                  start and mean wait were both 6.67 ms.
                </p>
              )}
              <p>
                {matches.length
                  ? 'Your number fits ' +
                    matches.map((k) => methods[k]).join(' or ') +
                    '. A match alone cannot identify your method.'
                  : 'No tracked method gives that number. Check the highlighted calculation.'}
              </p>
              {row && (
                <p className="insight">
                  {matches.includes('turn') &&
                    'Turnaround includes the burst. Waiting ends when execution begins. '}
                  At P{row.id}, subtract arrival {row.arrival} from start {row.start}.{' '}
                  {row.idle > 0 && 'The CPU was idle for ' + row.idle + ' ms.'}
                </p>
              )}
              {!correct && !fixed && row && (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const value = e.target.elements.wait.value;
                    if (!decimal(value) || Number(value) !== row.wait)
                      return setError('Check P' + row.id + ' again using start minus arrival.');
                    setBusy(true);
                    try {
                      await record(Number(value), true, confirmation, row.id);
                      setFixed(true);
                      setError('');
                    } catch (e) {
                      setError(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <label className="field">
                    How did you calculate it?
                    <select value={confirmation} onChange={(e) => setConfirmation(e.target.value)}>
                      <option value="">Optional</option>
                      {Object.entries(methods).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                      <option value="other">Something else</option>
                    </select>
                  </label>
                  <label className="field">
                    Correct P{row.id}’s wait
                    <input name="wait" required inputMode="decimal" />
                  </label>
                  <button disabled={busy} className="btn">
                    Check this step
                  </button>
                </form>
              )}
              {fixed && (
                <p role="status">Step corrected with help. Your original answer stays in your history.</p>
              )}
              {selection && (
                <details>
                  <summary>How the case was chosen</summary>
                  <p>
                    Separated {selection.split} of {selection.total} method pairs after rounding. Ties
                    favour the smallest change to P3.{' '}
                    {selection.split === 0 && 'These methods remain indistinguishable.'}
                  </p>
                  {selection.rules.map((k) => (
                    <p key={k}>
                      {methods[k]} · {scores[k]} ms
                    </p>
                  ))}
                </details>
              )}
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  setSelection(null);
                  next(freshCase(history.used), 'Test the same method on an unseen schedule.');
                }}
              >
                Try a new case
              </button>
              {!user && (
                <Link to="/register" state={{ saveLab: true, from: '/' }}>
                  Save my progress
                </Link>
              )}
            </>
          )}
        </aside>
      </div>
      {user && input !== initial && !reason.startsWith('Seven-day') && (
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setSelection(null);
            next(initial, 'Replay the diagnostic. Repeats count only toward activity.');
          }}
        >
          Replay diagnostic
        </button>
      )}
      {reveal && <Explore original={selection ? input[2][0] : 6} />}
    </>
  );
}

function TransferLab({ db }) {
  const [ops, setOps] = useState(['W1X', 'R2X', 'W1Y', 'R2Y']);
  const [seq, setSeq] = useState([1, 2, 3, 1, 4, 2, 5]);
  const [guess, setGuess] = useState('');
  const { cycle, edges } = conflicts(ops);
  const fifo = cacheTrace(seq, 'FIFO'),
    lru = cacheTrace(seq, 'LRU');
  const diff = fifo.findIndex((r, i) => r.evict !== lru[i].evict);
  const options = db ? ['Serializable', 'Cycle'] : ['Same victims', 'Different victims'];
  return (
    <section className="card stack">
      <h2>
        {db ? 'Will this schedule be conflict serializable?' : 'Do FIFO and LRU evict different pages?'}
      </h2>
      {db ? (
        <>
          <p>
            Use the arrows to swap neighbouring operations. R reads and W writes. The number identifies the
            transaction.
          </p>
          <div className="operations">
            {ops.map((op, i) => (
              <span key={op}>
                <b>{op} </b>
                {i < ops.length - 1 && (
                  <button
                    aria-label={'Swap ' + op + ' and ' + ops[i + 1]}
                    className="btn"
                    onClick={() => {
                      const order = [...ops];
                      order.splice(i, 2, ops[i + 1], op);
                      setOps(order);
                      setGuess('');
                    }}
                  >
                    <ArrowLeftRight size={17} />
                  </button>
                )}
              </span>
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            Three empty frames. FIFO evicts the oldest page. LRU evicts the least recently used page. Change
            a reference below, then predict whether they evict the same pages.
          </p>
          <div className="sequence">
            {seq.map((n, i) => (
              <label key={i}>
                #{i + 1}
                <select
                  value={n}
                  onChange={(e) => {
                    setSeq(seq.map((v, j) => (j === i ? Number(e.target.value) : v)));
                    setGuess('');
                  }}
                >
                  {[1, 2, 3, 4, 5].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </>
      )}
      <div className="tabs">
        {options.map((v) => (
          <button key={v} aria-pressed={guess === v} onClick={() => setGuess(v)}>
            {v}
          </button>
        ))}
      </div>
      {guess && (
        <>
          <h3 role="status">
            {guess === options[Number(db ? !!cycle : diff >= 0)] ? 'Correct' : 'Review the trace'}
          </h3>
          {db ? (
            <>
              <p>
                {cycle
                  ? 'The first cycle closes at step ' + cycle.step + '.'
                  : 'No cycle. The schedule is conflict serializable.'}
              </p>
              <div className="route-diagram precedence" aria-label="Transaction order">
                <b>T1</b>
                <div>
                  {edges.map((e) => (
                    <div key={e.from}>
                      {e.from === '1' ? '→' : '←'} {e.item}
                    </div>
                  ))}
                </div>
                <b>T2</b>
              </div>
              {edges.map((e) => (
                <p key={e.from + e.to} className={e === cycle ? 'banner' : 'insight'}>
                  T{e.from} → T{e.to} · conflict on {e.item} at step {e.step}
                </p>
              ))}
            </>
          ) : (
            <>
              <p className="insight">
                {diff < 0
                  ? 'Both policies evict the same pages.'
                  : 'The first difference is at reference ' + (diff + 1) + '.'}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>FIFO</th>
                    <th>LRU</th>
                  </tr>
                </thead>
                <tbody>
                  {fifo.map((r, i) => (
                    <tr key={i} className={i === diff ? 'banner' : ''}>
                      <td>{r.page}</td>
                      {[r, lru[i]].map((v, j) => (
                        <td key={j}>
                          {v.slots.join(' ')} · {v.hit ? 'hit' : v.evict ? 'out ' + v.evict : 'fill'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}

function ScalingLab({ network }) {
  const [value, setValue] = useState(2);
  const [answer, setAnswer] = useState('');
  const [guess, setGuess] = useState(null);
  const packets = pipeline(value);
  const levels = recursionLevels(value);
  const expected = network ? packets.at(-1)[1].arrive : levels.reduce((s, l) => s + l.work, 0);
  const max = Math.max(...levels.map((l) => l.work));
  return (
    <section className="card stack">
      <h2>
        {network ? 'When does the final bit arrive?' : 'How much work is done across the entire tree?'}
      </h2>
      <p>
        {network
          ? 'Send four packets from A through router B to C. Each link has a 2 ms propagation delay. A sends back to back at 1 ms per packet. B can receive and transmit concurrently, but must receive each whole packet before forwarding it. Ignore processing time.'
          : 'Divide a size 16 problem into equal branches. Each child is half the parent’s size. A call costs its input size in addition to the recursive calls. A size 1 leaf costs exactly 1.'}
      </p>
      <label className="field">
        {network ? 'B → C transmission time per packet in ms' : 'Branches per call (a)'}
        <select
          value={value}
          onChange={(e) => {
            setValue(+e.target.value);
            setAnswer('');
            setGuess(null);
          }}
        >
          {(network ? [0.5, 1, 2, 3, 4] : [1, 2, 3, 4]).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {network ? (
        <div className="route-diagram">
          <b>A</b>
          <span>1 ms</span>
          <b>B</b>
          <span>{value} ms</span>
          <b>C</b>
        </div>
      ) : (
        <div className="tree-preview">
          <strong>T(n) = {value} T(n / 2) + n</strong>
          <RecursionTree branches={value} />
          <small>Input size at each call · First three levels</small>
        </div>
      )}
      {guess === null ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (decimal(answer)) setGuess(+answer);
          }}
        >
          <label className="field">
            {network ? 'Arrival at C in ms' : 'Total units of work'}
            <input inputMode="decimal" value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </label>
          <button className="btn btn-primary" disabled={!decimal(answer)}>
            Check prediction
          </button>
        </form>
      ) : (
        <>
          <h3 role="status">
            {guess === expected ? 'Correct' : 'You predicted ' + guess} · {expected}{' '}
            {network ? 'ms' : 'units'}
          </h3>
          {network ? (
            <>
              <PacketChart packets={packets} />
              <table>
                <thead>
                  <tr>
                    <th>Packet</th>
                    <th>At B</th>
                    <th>B sends</th>
                    <th>At C</th>
                  </tr>
                </thead>
                <tbody>
                  {packets.map(([a, b], i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{a.arrive}</td>
                      <td>
                        {b.start}–{b.end}
                      </td>
                      <td>{b.arrive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                The first packet takes {5 + value} ms. Then one arrives every {Math.max(1, value)} ms.{' '}
                {value > 1
                  ? 'The outgoing link makes packets queue at B.'
                  : 'Speeding up B further cannot reduce the spacing set by A.'}
              </p>
            </>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Depth</th>
                    <th>Calls × size</th>
                    <th>Work</th>
                  </tr>
                </thead>
                <tbody>
                  {levels.map((l, i) => (
                    <tr key={i}>
                      <td>{i}</td>
                      <td>
                        {l.nodes} × {l.size}
                      </td>
                      <td>
                        {l.work}
                        <span className="work-bar" style={{ width: (100 * l.work) / max + '%' }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                Each level costs {value / 2} times the previous one.{' '}
                {value === 2
                  ? 'Doubling the calls exactly cancels halving the size.'
                  : 'Counting just one call per level misses the branching factor when a exceeds one.'}
              </p>
            </>
          )}
          <button
            className="btn"
            onClick={() => {
              setAnswer('');
              setGuess(null);
            }}
          >
            Predict again
          </button>
        </>
      )}
    </section>
  );
}

const labs = [
  ['cpu', 'CPU scheduling', Cpu],
  ['db', 'Transactions', Database],
  ['cache', 'Page replacement', MemoryStick],
  ['algo', 'Recursion trees', Workflow],
  ['network', 'Networks', Network],
];
export default function Labs({ home = false }) {
  const { user } = useAuth();
  const [query, setQuery] = useSearchParams();
  const [mode] = labs.find((l) => l[0] === query.get('mode')) || labs[0];
  return (
    <main className={'wrap stack lab-page' + (home ? '' : ' standalone-lab')}>
      {home ? (
        <Desk />
      ) : (
        <div className="split">
          <PageHeading subtitle="Make a prediction, then follow the calculation step by step.">
            Concept labs
          </PageHeading>
          <FocusButton />
        </div>
      )}
      <select
        className="lab-picker"
        aria-label="Choose a concept lab"
        value={mode}
        onChange={(e) => setQuery({ mode: e.target.value })}
      >
        {labs.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <nav className="tabs lab-tabs" aria-label="Concept labs">
        {labs.map(([k, v, Icon]) => (
          <Link key={k} aria-current={mode === k ? 'page' : undefined} to={'?mode=' + k}>
            <Icon size={16} />
            {v}
          </Link>
        ))}
      </nav>
      {mode === 'cpu' ? (
        <Scheduling key={user?.id} user={user} />
      ) : ['algo', 'network'].includes(mode) ? (
        <ScalingLab key={mode} network={mode === 'network'} />
      ) : (
        <TransferLab key={mode} db={mode === 'db'} />
      )}
    </main>
  );
}
