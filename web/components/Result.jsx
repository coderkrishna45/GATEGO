import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import MathText from './MathText';
import { FigureImages } from './FigureImages';
import { formatDuration, formatMarks, formatPercent, sourceLabel } from '../lib/format';

function answerLabel(answer) {
  if (answer === null || answer === undefined) return 'Unanswered';
  if (Array.isArray(answer)) return answer.join(', ');
  if (typeof answer === 'object') return `${answer.min} to ${answer.max}`;
  return String(answer);
}

export default function Result() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/api/v1/tests/${id}`).then(({ data }) => setTest(data)).catch((error) => setError(error.message));
  }, [id]);

  async function retry() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api('/api/v1/tests', { method: 'POST', body: { mode: 'INCORRECT_RETRY', sourceAttemptId: id, count: test.counts.wrong } });
      navigate(`/test/${data.id}`);
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  if (!test) return <main className="wrap">{error || 'Loading result…'}</main>;
  if (test.status !== 'SUBMITTED') return <Navigate to={`/test/${id}`} replace />;
  const { score, counts } = test;
  const metrics = [
    ['Score', `${formatMarks(score.obtained)} / ${formatMarks(score.maximum)}`],
    ['Accuracy', formatPercent(score.accuracy)],
    ['Correct', counts.correct], ['Incorrect', counts.wrong], ['Skipped', counts.unattempted],
  ];
  return <main className="wrap">
    <h1>Test result</h1>
    <p className="meta">Time taken {formatDuration(test.timeTakenSeconds)}</p>
    <div className="stats">{metrics.map(([label, value]) => <div className="stat" key={label}>{label}<b>{value}</b></div>)}</div>
    <div className="actions">
      {counts.wrong > 0 && <button className="btn btn-primary" disabled={busy} onClick={retry}>Practice incorrect questions</button>}
      <Link className="btn" to="/">Build another test</Link>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <h2>Question review</h2>
    <div className="review-list">{test.questions.map((question) => {
      const status = question.isCorrect ? 'correct' : question.attempted ? 'wrong' : 'skipped';
      const correct = [question.correct_ans].flat();
      const selected = [question.selected].flat();
      return <article key={question.id} className={`review ${status}`}>
        <div className="pills"><span className="pill">Question {question.order}</span><span className="pill">{sourceLabel(question)}</span><span className="pill">{status}</span><span className="pill">{formatMarks(question.marksAwarded)} marks</span></div>
        <MathText className="question-text" text={question.content.text} />
        <FigureImages content={question.content} />
        {question.options.map((option) => <div key={option.key} className={`review-option ${correct.includes(option.key) ? 'right' : selected.includes(option.key) ? 'miss' : ''}`}>
          <strong>{option.key}</strong>
          <MathText text={option.text} expression />
          <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
        </div>)}
        <div className="meta section-gap">Your answer <b>{answerLabel(question.selected)}</b> · {question.origin === 'SAMPLE' ? 'Correct answer' : 'Official answer'} <b>{answerLabel(question.correct_ans)}</b></div>
      </article>;
    })}</div>
  </main>;
}
