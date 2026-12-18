import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import Header from '../components/Header';
import { AuthPage, RequireAuth } from '../components/Auth';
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
  return (
    <>
      <Header />
      <Suspense fallback={<main className="wrap">Loading…</main>}><Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage register />} />
        <Route path="/" element={<RequireAuth><HomePage /></RequireAuth>} />
        <Route path="/practice/:questionId?" element={<RequireAuth><PracticeBank /></RequireAuth>} />
        <Route path="/test/:id" element={<RequireAuth><TestPage /></RequireAuth>} />
        <Route path="/test/:id/result" element={<RequireAuth><Result /></RequireAuth>} />
        <Route path="/analytics" element={<RequireAuth><Analytics /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth admin><Admin /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></Suspense>
    </>
  );
}
