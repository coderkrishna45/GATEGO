import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Eye, EyeOff } from 'lucide-react';
import { api, SESSION_KEY } from '../lib/api';
import peak from '../assets/peak.webp';
import twilight from '../assets/twilight.webp';
import lookout from '../assets/lookout.webp';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function clearTabData() {
  for (const key of Object.keys(sessionStorage))
    if (
      key.startsWith('draft:') ||
      key.startsWith('expired:') ||
      key.startsWith('bank:') ||
      key === 'guest-lab'
    )
      sessionStorage.removeItem(key);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(SESSION_KEY)));
  const [offline, setOffline] = useState(false);

  function signOut() {
    localStorage.removeItem(SESSION_KEY);
    clearTabData();
    setUser(null);
  }

  useEffect(() => {
    async function restore() {
      const token = localStorage.getItem(SESSION_KEY);
      setUser(null);
      setOffline(false);
      setLoading(Boolean(token));
      if (!token) return;

      // Another tab may sign out or change accounts during the request.
      const isCurrent = () => localStorage.getItem(SESSION_KEY) === token;
      try {
        const { data } = await api('/api/v1/auth/me');
        if (isCurrent()) setUser(data);
      } catch (error) {
        if (isCurrent() && error.status !== 401) setOffline(true);
      } finally {
        if (isCurrent()) setLoading(false);
      }
    }
    function syncSession(event) {
      if (event.storageArea !== localStorage || (event.key !== SESSION_KEY && event.key !== null)) return;
      if (!event.newValue) clearTabData();
      restore();
    }
    window.addEventListener('gatego-session-expired', restore);
    window.addEventListener('storage', syncSession);
    restore();
    return () => {
      window.removeEventListener('gatego-session-expired', restore);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  async function signIn(body, register, recover) {
    const { data } = await api(`/api/v1/auth/${recover ? 'recover' : register ? 'register' : 'login'}`, {
      method: 'POST',
      body,
    });
    localStorage.setItem(SESSION_KEY, data.token);
    setUser(data.user);
  }

  if (offline)
    return (
      <main className="wrap narrow">
        <h1>Reconnect</h1>
        <p>We couldn’t confirm your session. Your local drafts are still here.</p>
        <button className="btn" onClick={() => location.reload()}>
          Retry
        </button>
      </main>
    );
  return <AuthContext.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function RequireAuth({ children, admin }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <main className="wrap">Loading session…</main>;
  if (!user) return <Navigate to="/login" state={{ from: pathname + search }} replace />;
  if (admin && user.role !== 'ADMIN') return <Navigate to="/" replace />;
  return children;
}

const notes = [
  {
    art: peak,
    position: '86%',
    subject: 'Operating systems',
    title: 'Who goes first?',
    text: 'In first-come, first-served scheduling, the CPU takes the earliest arrival in the ready queue, even if a shorter job is waiting.',
    mode: 'cpu',
  },
  {
    art: twilight,
    position: '80%',
    subject: 'Computer architecture',
    title: 'Which page stays?',
    text: 'Access a cached page again. LRU updates its place in the queue, while FIFO keeps the original insertion order.',
    mode: 'cache',
  },
  {
    art: lookout,
    position: '75%',
    subject: 'Algorithms',
    title: 'How deep is the tree?',
    text: 'If each recursive call halves the input, a problem of size 64 takes six steps along a branch to reach size one.',
    mode: 'algo',
  },
];

function StudyNotes() {
  const [index, setIndex] = useState(0);
  const note = notes[index];
  return (
    <aside className="study-notes" aria-label="Study notes">
      <img key={note.mode} src={note.art} alt="" style={{ objectPosition: note.position }} />
      <div aria-live="polite" aria-atomic="true">
        <span>
          <BookOpen size={18} /> {note.subject}
        </span>
        <h2>{note.title}</h2>
        <p>{note.text}</p>
        <Link to={'/lab?mode=' + note.mode}>
          Try in Labs <ArrowRight size={16} />
        </Link>
      </div>
      <footer>
        {notes.map((item, i) => (
          <i key={item.mode} aria-current={i === index} />
        ))}
        <button
          aria-label="Previous study note"
          onClick={() => setIndex((index + notes.length - 1) % notes.length)}
        >
          <ArrowLeft size={19} />
        </button>
        <button aria-label="Next study note" onClick={() => setIndex((index + 1) % notes.length)}>
          <ArrowRight size={19} />
        </button>
      </footer>
    </aside>
  );
}

export function AuthPage({ register = false, recover = false }) {
  const { user, signIn, loading } = useAuth();
  const { state } = useLocation();
  const destination = {
    '/mock': 'build a timed mock test',
    '/analytics': 'view your progress',
    '/practice': 'open the full question bank',
  }[state?.from?.split('?')[0]];
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (loading) return <main className="wrap">Loading session…</main>;
  if (user) return <Navigate to={state?.from || '/'} state={{ saveLab: state?.saveLab }} replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signIn(Object.fromEntries(new FormData(event.currentTarget)), register, recover);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <form onSubmit={submit}>
        <div>
          <h1>{recover ? 'Reset password' : register ? 'Create an account' : 'Welcome back'}</h1>
          <p className="lede">
            {recover
              ? 'Use the recovery code you saved from your profile.'
              : destination
                ? (register ? 'Create your account' : 'Sign in') + ' to ' + destination + '.'
                : register
                  ? 'Save your answers and track your GATE preparation.'
                  : 'Sign in to pick up where you left off.'}
          </p>
        </div>
        {register && (
          <label className="field">
            Name
            <input name="name" autoComplete="name" maxLength="100" required />
          </label>
        )}
        <label className="field">
          Email
          <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
        </label>
        {recover && (
          <label className="field">
            Single-use recovery code
            <input name="code" required />
          </label>
        )}
        <div className="field">
          <div className="split">
            <label htmlFor="password">{recover ? 'New password' : 'Password'}</label>
            {!recover && !register && (
              <Link to="/recover" state={state}>
                Forgot password?
              </Link>
            )}
          </div>
          <div className="password-field">
            <input
              id="password"
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete={register || recover ? 'new-password' : 'current-password'}
              placeholder={register || recover ? 'At least 8 characters' : ''}
              minLength="8"
              required
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Please wait…' : recover ? 'Set new password' : register ? 'Create account' : 'Sign in'}
          <ArrowRight size={17} />
        </button>
        <div className="auth-switch">
          {recover ? '' : register ? 'Already registered? ' : 'New to GATEGO? '}
          <Link to={register || recover ? '/login' : '/register'} state={state}>
            {register || recover ? 'Sign in' : 'Create an account'}
          </Link>
        </div>
      </form>
      <StudyNotes />
    </main>
  );
}
