import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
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
  const { user, signIn, loading } = useAuth();
  const { state } = useLocation();
  const destination = {
    '/mock': 'build a timed mock test',
    '/analytics': 'view your progress',
    '/practice': 'open the full question bank',
  }[state?.from?.split('?')[0]];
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
    <main className="wrap auth-page">
      <form className="card stack" onSubmit={submit}>
        <div className="auth-cover">
          <h1>{recover ? 'Reset password' : register ? 'Create an account' : 'Sign in'}</h1>
          {destination && !recover && (
            <p>
              {register ? 'Create your account' : 'Sign in'} to {destination}.
            </p>
          )}
        </div>
        {register && (
          <label className="field">
            Name
            <input name="name" autoComplete="name" maxLength="100" required />
          </label>
        )}
        <label className="field">
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {recover && (
          <label className="field">
            Single-use recovery code
            <input name="code" required />
            <span>Use the backup code generated in your profile.</span>
          </label>
        )}
        <label className="field">
          {recover ? 'New password' : 'Password'}
          <input
            name="password"
            type="password"
            autoComplete={register || recover ? 'new-password' : 'current-password'}
            minLength="8"
            required
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {recover ? 'Set new password' : register ? 'Create account' : 'Sign in'}
        </button>
        {!recover && !register && (
          <Link to="/recover" state={state}>
            Forgot password?
          </Link>
        )}
        <Link to={register || recover ? '/login' : '/register'} state={state}>
          {register || recover ? 'Already registered? Sign in' : 'New to GATEGO? Create an account'}
        </Link>
      </form>
    </main>
  );
}
