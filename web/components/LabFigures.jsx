import { useState } from 'react';

export function ProcessChart({ input }) {
  const [column, setColumn] = useState(1);
  const largest = Math.max(1, ...input.map((r) => r[column]));
  const step = Math.ceil(largest / 4);
  return (
    <section className="card stack process-chart">
      <div className="split">
        <h2>Process times</h2>
        <div className="tabs" role="group" aria-label="Time to compare">
          {['Burst', 'Arrival'].map((label, i) => (
            <button key={label} aria-pressed={column === 1 - i} onClick={() => setColumn(1 - i)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="plot" aria-live="polite">
        {input.map((row, i) => (
          <div key={i} className="plot-row">
            <span>P{i + 1}</span>
            <div>
              <i className={'j' + (i + 1)} style={{ width: (row[column] * 25) / step + '%' }} />
            </div>
            <b>{row[column]} ms</b>
          </div>
        ))}
        <div className="axis">
          {[0, 1, 2, 3, 4].map((n) => (
            <span key={n}>{n * step}</span>
          ))}
        </div>
      </div>
      <p className="meta">
        {column
          ? 'Burst is the time a process needs on the CPU.'
          : 'Arrival is when a process joins the ready queue.'}
      </p>
    </section>
  );
}

export function RecursionTree({ branches }) {
  // Limit the preview to three levels so each node stays readable on a phone.
  const position = (i, n) => (300 * (i + 0.5)) / n;
  return (
    <svg
      viewBox="0 0 300 104"
      className="diagram"
      role="img"
      aria-label={`First three levels with ${branches} branches per call`}
    >
      {[1, branches, branches ** 2].map((count, level) => (
        <g key={level}>
          {Array.from({ length: count }, (_, i) => {
            const x = position(i, count),
              y = 16 + level * 38;
            return (
              <g key={i}>
                {level > 0 && (
                  <path
                    stroke="currentColor"
                    opacity=".42"
                    d={`M${x} ${y - 8}L${position(Math.floor(i / branches), count / branches)} ${y - 30}`}
                  />
                )}
                <circle cx={x} cy={y} r={level === 2 ? 8 : 11} fill="currentColor" />
                <text x={x} y={y + 3} textAnchor="middle" fontSize="9" fill="var(--card)">
                  {16 / 2 ** level}
                </text>
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

export function PacketChart({ packets }) {
  const end = packets.at(-1)[1].arrive;
  return (
    <div className="packet-chart">
      {['A → B', 'B → C'].map((label, j) => (
        <div key={label}>
          {label}
          <div>
            {packets.map((packet, i) => {
              const { start, end: finish } = packet[j];
              return (
                <span
                  key={i}
                  className={'j' + (i + 1)}
                  title={`Packet ${i + 1} · ${start}–${finish} ms`}
                  style={{ left: (start / end) * 100 + '%', width: ((finish - start) / end) * 100 + '%' }}
                >
                  {i + 1}
                </span>
              );
            })}
          </div>
        </div>
      ))}
      <small>Transmission intervals · 0 to {end} ms including propagation</small>
    </div>
  );
}
