import { useEffect, useRef, useState } from 'react';

export default function Dialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog className="sheet" aria-label={title} ref={ref} onCancel={close}>
      <div className="split">
        <h2>{title}</h2>
        <button type="button" aria-label="Close" className="btn" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Calculator({ close }) {
  const [text, setText] = useState('0');
  const [pending, setPending] = useState(null);
  const [replace, setReplace] = useState(true);
  function press(k) {
    const x = Number(text);
    const ops = {
      '+': (a, b) => a + b,
      '−': (a, b) => a - b,
      '×': (a, b) => a * b,
      '÷': (a, b) => a / b,
      '^': (a, b) => a ** b,
    };
    if (k === 'AC') {
      setText('0');
      setReplace(true);
      setPending(null);
      return;
    }
    if (k === '⌫') {
      setText(text.slice(0, -1) || '0');
      return;
    }
    if (/^[0-9.]$/.test(k)) {
      if (!replace && k === '.' && text.includes('.')) return;
      setText(replace || text === '0' ? (k === '.' ? '0.' : k) : text + k);
      setReplace(false);
      return;
    }
    const unary = { '√': Math.sqrt, '±': (n) => -n, 'log₂': Math.log2 };
    const value = unary[k]
      ? unary[k](x)
      : pending && (!replace || k === '=')
        ? ops[pending.k](pending.x, x)
        : x;
    if (!unary[k]) setPending(ops[k] ? { k, x: value } : null);
    setText(Number.isFinite(value) ? String(+value.toPrecision(12)) : 'Error');
    setReplace(true);
  }
  return (
    <Dialog title="Calculator" close={close}>
      <p className="meta">Operations run left to right.</p>
      <output>
        {pending && pending.x + ' ' + pending.k} {text}
      </output>
      <div className="calc">
        {'AC ⌫ √ ÷ 7 8 9 × 4 5 6 − 1 2 3 + ± 0 . = log₂ ^'.split(' ').map((k) => (
          <button type="button" key={k} className="btn" onClick={() => press(k)}>
            {k}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
