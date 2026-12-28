import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Header from '../components/Header';
import { AuthPage, RequireAuth, useAuth } from '../components/Auth';
import { api } from '../lib/api';
import Labs from '../components/Labs';
import Today from '../components/Today';
import HomePage from './Practice';
const Study = lazy(() => import('../components/Study'));
const Samples = lazy(() => import('../components/DirectQuestion').then((m) => ({ default: m.Samples })));
const TestRunner = lazy(() => import('../components/TestRunner'));
const Result = lazy(() => import('../components/Result'));
const Analytics = lazy(() => import('../components/Analytics'));
const Admin = lazy(() => import('../components/Admin'));
const Profile = lazy(() => import('../components/Profile'));
const PracticeBank = lazy(() => import('../components/PracticeBank'));

function TestPage() {
  const { id } = useParams();
  return <TestRunner key={id} id={id} />;
}

export default function App() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [job, setJob] = useState(null);
  const importing = useRef(false);
  const pdfImport = user?.role === 'ADMIN' && job?.userId === user.id ? job : null;

  async function importPdfs(body) {
    if (importing.current || user?.role !== 'ADMIN') return;
    importing.current = true;
    const userId = user.id;
    setJob({
      userId,
      status: 'running',
      message: 'Importing PDFs with Groq. A full paper can take several minutes. You can keep using GATEGO.',
    });
    try {
      const { data } = await api('/api/v1/admin/pyq/ingest-pdf', { method: 'POST', body });
      setJob({
        userId,
        id: data.id,
        status: 'running',
        message: 'Queued for import. You can leave this page.',
      });
    } catch (error) {
      setJob({ userId, status: 'error', message: `PDF import failed. ${error.message}` });
    } finally {
      importing.current = false;
    }
  }

  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    let ignore = false;
    const poll = async () => {
      try {
        const { data } = await api('/api/v1/admin/pyq/jobs');
        if (ignore) return;
        const item = job?.id
          ? data.find((j) => j._id === job.id)
          : data.find((j) => ['queued', 'running'].includes(j.status));
        if (!item) return;
        const common = { userId: user.id, id: item._id };
        if (item.status === 'failed') setJob({ ...common, status: 'error', message: item.error });
        else if (item.status === 'success')
          setJob({
            ...common,
            status: 'success',
            message:
              'Import complete · ' +
              item.result.inserted +
              ' added, ' +
              item.result.duplicates +
              ' existing · ' +
              item.usage.requests +
              ' model calls · ' +
              (item.usage.tokens ?? 'unknown') +
              ' tokens',
          });
        else setJob({ ...common, status: 'running', message: 'Import · ' + item.stage });
      } catch {
        /* The jobs panel offers manual recovery after a network failure. */
      }
    };
    if (!job || job.status === 'running') poll();
    const timer = job?.status === 'running' ? setInterval(poll, 3000) : null;
    return () => {
      ignore = true;
      clearInterval(timer);
    };
  }, [user?.id, job?.id, job?.status]);

  return (
    <>
      <Header />
      {pdfImport && (
        <div className={`pdf-import-status ${pdfImport.status}`}>
          <span role={pdfImport.status === 'error' ? 'alert' : 'status'}>{pdfImport.message}</span>
          {pathname !== '/admin' && <Link to="/admin">Go to Admin</Link>}
          {pdfImport.status !== 'running' && (
            <button type="button" className="btn" onClick={() => setJob(null)}>
              Dismiss
            </button>
          )}
        </div>
      )}
      <Suspense fallback={<main className="wrap">Loading…</main>}>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage key="register" register />} />
          <Route path="/recover" element={<AuthPage key="recover" recover />} />
          <Route path="/samples/:questionId?" element={<Samples />} />
          <Route
            path="/study"
            element={
              <RequireAuth>
                <Study />
              </RequireAuth>
            }
          />
          <Route path="/lab" element={<Labs />} />
          <Route
            path="/"
            element={loading ? <main className="wrap">Loading…</main> : user ? <Today /> : <Labs home />}
          />
          <Route
            path="/mock"
            element={
              <RequireAuth>
                <HomePage />
              </RequireAuth>
            }
          />
          <Route
            path="/practice/:questionId?"
            element={
              <RequireAuth>
                <PracticeBank />
              </RequireAuth>
            }
          />
          <Route
            path="/test/:id"
            element={
              <RequireAuth>
                <TestPage />
              </RequireAuth>
            }
          />
          <Route
            path="/test/:id/result"
            element={
              <RequireAuth>
                <Result />
              </RequireAuth>
            }
          />
          <Route
            path="/analytics"
            element={
              <RequireAuth>
                <Analytics />
              </RequireAuth>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth>
                <Profile />
              </RequireAuth>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireAuth admin>
                <Admin pdfImport={pdfImport} onImport={importPdfs} />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
