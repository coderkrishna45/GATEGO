import { lazy, Suspense, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Header from '../components/Header';
import { AuthPage, RequireAuth, useAuth } from '../components/Auth';
import { api } from '../lib/api';
import HomePage from './Practice';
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
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [job, setJob] = useState(null);
  const importing = useRef(false);
  const pdfImport = user?.role === 'ADMIN' && job?.userId === user.id ? job : null;

  async function importPdfs(body) {
    if (importing.current || user?.role !== 'ADMIN') return;
    importing.current = true;
    const userId = user.id;
    setJob({ userId, status: 'running', message: 'Importing PDFs with Groq. A full paper can take several minutes. You can keep using GATEGO.' });
    try {
      const { data } = await api('/api/v1/admin/pyq/ingest-pdf', { method: 'POST', body });
      const updated = data.figuresUpdated ? ` Updated figures on ${data.figuresUpdated} pending questions.` : '';
      const usage = data.usage?.tokens != null
        ? ` Groq used ${data.usage.tokens.toLocaleString()} tokens across ${data.usage.requests} ${data.usage.requests === 1 ? 'request' : 'requests'}.` : '';
      setJob({ userId, status: 'success', message: `PDF import complete. ${data.inserted} added to review. ${data.duplicates} already in the bank.${updated}${usage}` });
    } catch (error) {
      setJob({ userId, status: 'error', message: `PDF import failed. ${error.message}` });
    } finally {
      importing.current = false;
    }
  }

  return (
    <>
      <Header />
      {pdfImport && <div className={`pdf-import-status ${pdfImport.status}`}>
        <span role={pdfImport.status === 'error' ? 'alert' : 'status'}>{pdfImport.message}</span>
        {pathname !== '/admin' && <Link to="/admin">Go to Admin</Link>}
        {pdfImport.status !== 'running' && <button type="button" className="btn" onClick={() => setJob(null)}>Dismiss</button>}
      </div>}
      <Suspense fallback={<main className="wrap">Loading…</main>}><Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage register />} />
        <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
        <Route path="/practice/:questionId?" element={<RequireAuth><PracticeBank /></RequireAuth>} />
        <Route path="/test/:id" element={<RequireAuth><TestPage /></RequireAuth>} />
        <Route path="/test/:id/result" element={<RequireAuth><Result /></RequireAuth>} />
        <Route path="/analytics" element={<RequireAuth><Analytics /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth admin><Admin pdfImport={pdfImport} onImport={importPdfs} /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </>
  );
}
