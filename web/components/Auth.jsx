import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api, SESSION_KEY } from '../lib/api';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(sessionStorage.getItem(SESSION_KEY)));

  function signOut() {
    sessionStorage.removeItem(SESSION_KEY);
    setUser(null);
  }

  useEffect(() => {
    window.addEventListener('gatego-session-expired', signOut);
    if (sessionStorage.getItem(SESSION_KEY)) {
      api('/api/v1/auth/me').then(({ data }) => setUser(data)).catch(signOut).finally(() => setLoading(false));
    }
    return () => window.removeEventListener('gatego-session-expired', signOut);
  }, []);

  async function signIn(body, register) {
    const { data } = await api(`/api/v1/auth/${register ? 'register' : 'login'}`, { method: 'POST', body });
    sessionStorage.setItem(SESSION_KEY, data.token);
    setUser(data.user);
  }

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

export function AuthPage({ register = false }) {
  const { user, signIn, loading } = useAuth();
  const { state } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (loading) return <main className="wrap">Loading session…</main>;
  if (user) return <Navigate to={state?.from || '/'} replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signIn(Object.fromEntries(new FormData(event.currentTarget)), register);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="wrap narrow">
    <h1>{register ? 'Create an account' : 'Sign in'}</h1>
    <form className="card stack" onSubmit={submit}>
      {register && <label className="field">Name<input name="name" autoComplete="name" maxLength="100" required /></label>}
      <label className="field">Email<input name="email" type="email" autoComplete="email" required /></label>
      <label className="field">Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength="8" required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{register ? 'Create account' : 'Sign in'}</button>
      <Link to={register ? '/login' : '/register'} state={state}>{register ? 'Already registered? Sign in' : 'New to GATEGO? Create an account'}</Link>
    </form>
  </main>;
}
