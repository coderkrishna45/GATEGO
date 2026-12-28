import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import ValleyScene from './ValleyScene';
import { api, SESSION_KEY } from '../lib/api';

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

export function AuthPage({ register = false, recover = false }) {
  const { user, loading } = useAuth();
  const { state, pathname } = useLocation();
  if (loading) return <main className="wrap">Loading session…</main>;
  if (user) return <Navigate to={state?.from || '/'} state={{ saveLab: state?.saveLab }} replace />;

  return (
    <main className="auth-page">
      <AuthForm key={pathname} state={state} register={register} recover={recover} />
      <ValleyScene />
    </main>
  );
}

function AuthForm({ state, register, recover }) {
  const { signIn } = useAuth();
  const destination = {
    '/mock': 'build a timed mock test',
    '/analytics': 'view your progress',
    '/practice': 'open the full question bank',
  }[state?.from?.split('?')[0]];
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    <form className="card stack" onSubmit={submit}>
      <div className="auth-heading">
        <h1>{recover ? 'Reset password' : register ? 'Create an account' : 'Welcome back'}</h1>
        <p>
          {recover
            ? 'Use the backup code generated in your profile.'
            : destination
              ? (register ? 'Create your account' : 'Sign in') + ' to ' + destination + '.'
              : register
                ? 'Save your progress and plan your GATE CS practice.'
                : 'Sign in to your GATE CS study desk.'}
        </p>
      </div>
      {register && (
        <label className="field">
          Name
          <span className="auth-input">
            <UserRound size={18} />
            <input name="name" placeholder="Your name" autoComplete="name" maxLength="100" required />
          </span>
        </label>
      )}
      <label className="field">
        Email
        <span className="auth-input">
          <Mail size={18} />
          <input name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
        </span>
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
        <div className="auth-input">
          <LockKeyhole size={18} />
          <input
            id="password"
            name="password"
            type={visible ? 'text' : 'password'}
            placeholder={register || recover ? 'At least 8 characters' : 'Enter your password'}
            autoComplete={register || recover ? 'new-password' : 'current-password'}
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
        {recover ? 'Set new password' : register ? 'Create account' : 'Sign in'}
        <ArrowRight size={18} />
      </button>
      <p className="auth-switch">
        {register || recover ? 'Already registered? ' : 'New to GATEGO? '}
        <Link to={register || recover ? '/login' : '/register'} state={state}>
          {register || recover ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </form>
  );
}
