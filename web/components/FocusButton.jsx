import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

export default function FocusButton() {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) return;
    function escape(event) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]'))
        setFocused(false);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [focused]);

  const Icon = focused ? Minimize : Maximize;
  return (
    <button
      type="button"
      className="btn focus-control"
      aria-pressed={focused}
      title={focused ? 'Show navigation (Esc)' : 'Hide navigation while studying'}
      onClick={() => setFocused(!focused)}
    >
      <Icon size={16} /> {focused ? 'Exit focus' : 'Focus'}
    </button>
  );
}
