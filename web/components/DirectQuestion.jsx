import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, CircleCheck, CircleX, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { formatMarks } from '../lib/format';
import { FigureImages } from './FigureImages';
import MathText from './MathText';
import PracticeQuestionMeta from './PracticeQuestionMeta';

function answerText(answer) {
  if (Array.isArray(answer)) return answer.join(', ');
  if (answer && typeof answer === 'object') return `${answer.min} to ${answer.max}`;
  return String(answer ?? '');
}

export default function DirectQuestion({ id, query }) {
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loadingError, setLoadingError] = useState('');
  const [checking, setChecking] = useState(false);
  const [reload, setReload] = useState(0);
  const started = useRef(0);
  const sending = useRef(false);
  const queryString = query ? '?' + query : '';

  useEffect(() => {
    let active = true;
    window.scrollTo(0, 0);
    api('/api/v1/practice/questions/' + id + queryString).then(({ data }) => {
      if (!active) return;
      setQuestion(data);
      started.current = performance.now();
    }).catch((failure) => { if (active) setLoadingError(failure.message); });
    return () => { active = false; };
  }, [id, queryString, reload]);

  async function check(event) {
    event.preventDefault();
    if (sending.current || result) return;
    sending.current = true;
    setChecking(true);
    setError('');
    try {
      const seconds = Math.min(86400, Math.floor((performance.now() - started.current) / 1000));
      const { data } = await api('/api/v1/practice/questions/' + id + '/check', {
        method: 'POST', body: { user_answer: answer, time_taken_seconds: seconds },
      });
      setResult(data);
      setQuestion((current) => ({ ...current, progress: data.updated_progress }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      sending.current = false;
      setChecking(false);
    }
  }

  function tryAgain() {
    setResult(null);
    setAnswer('');
    setError('');
    started.current = performance.now();
  }

  function questionLink(target) {
    return '/practice/' + target + queryString;
  }

  const multiple = question?.question_type === 'MSQ';
  const numerical = question?.question_type === 'NAT';
  const selected = Array.isArray(answer) ? answer : answer ? [answer] : [];
  const official = result ? [result.correct_answer].flat() : [];
  const hasAnswer = selected.length > 0 && (!numerical || Number.isFinite(Number(answer)));
  return <main className="wrap practice-solver stack">
    <div><Link className="btn" to={'/practice' + queryString}><ArrowLeft size={17} aria-hidden="true" /> Back to bank</Link></div>
    {loadingError ? <section className="card"><p role="alert" className="error">{loadingError}</p>
      <button className="btn section-gap" onClick={() => { setLoadingError(''); setReload((n) => n + 1); }}>Retry question</button></section>
      : !question ? <p role="status">Loading question…</p> : <section className="card practice-solver-card" aria-labelledby="direct-question-heading">
        <div className="practice-solver-heading">
          <h1 id="direct-question-heading">{question.taxonomy?.topic || 'Practice question'}</h1>
          <PracticeQuestionMeta question={question} />
          {question.negative_marking > 0 && <p className="meta">Wrong answer penalty {formatMarks(question.negative_marking)} {question.negative_marking === 1 ? 'mark' : 'marks'}</p>}
        </div>
        <MathText className="prompt" text={question.content?.text} />
        <FigureImages content={question.content} />

        <form onSubmit={check}>
          <fieldset className="practice-answer-fields" disabled={checking || Boolean(result)}>
            <legend>{numerical ? 'Numerical answer' : multiple ? 'Select all correct options' : 'Select one option'}</legend>
            {numerical ? <input aria-label="Numerical answer" type="number" step="any" value={answer} onChange={(event) => setAnswer(event.target.value)} />
              : question.options.map((option) => {
                const checked = selected.includes(option.key);
                const isOfficial = official.includes(option.key);
                const style = result ? isOfficial ? ' correct' : checked ? ' incorrect' : '' : checked ? ' selected' : '';
                return <div className={'practice-choice' + style} key={option.key}>
                  <input id={'practice-choice-' + option.key} aria-labelledby={'practice-label-' + option.key + ' practice-text-' + option.key} type={multiple ? 'checkbox' : 'radio'} name="practice-answer" checked={checked}
                    onChange={(event) => setAnswer(multiple ? event.target.checked ? [...selected, option.key] : selected.filter((key) => key !== option.key) : option.key)} />
                  <label id={'practice-label-' + option.key} htmlFor={'practice-choice-' + option.key}>{option.key}</label>
                  <div className="practice-choice-text" id={'practice-text-' + option.key}>
                    <MathText text={option.text} expression />
                    <FigureImages url={option.image_url} alt={'Option ' + option.key + ' figure'} />
                  </div>
                  {result && (isOfficial || checked) && <span className="meta">{isOfficial ? 'Official answer' : 'Your selection'}</span>}
                </div>;
              })}
          </fieldset>
          {error && <p className="error" role="alert">{error}</p>}
          {!result && <div className="actions"><button className="btn btn-primary" disabled={!hasAnswer || checking}>{checking ? 'Checking…' : 'Check Answer'}</button></div>}
        </form>

        {result && <div className={'practice-feedback ' + (result.is_correct ? 'correct' : 'incorrect')}>
          <div className="practice-feedback-title" role="status">
            {result.is_correct ? <CircleCheck size={22} aria-hidden="true" /> : <CircleX size={22} aria-hidden="true" />}
            <strong>{result.is_correct ? 'Correct' : 'Incorrect'}</strong>
            <span>{formatMarks(result.marks_awarded)} / {formatMarks(question.marks)} marks</span>
          </div>
          <p>Official answer <strong>{answerText(result.correct_answer)}</strong></p>
          <MathText text={result.explanation} />
          {result.notes && result.notes !== result.explanation && <MathText text={result.notes} />}
          <button type="button" className="btn" onClick={tryAgain}><RotateCcw size={16} aria-hidden="true" /> Try Again</button>
        </div>}

        <nav className="practice-solver-navigation" aria-label="Question navigation">
          {question.previous_id && !checking ? <Link className="btn" to={questionLink(question.previous_id)}><ChevronLeft size={18} aria-hidden="true" /> Previous Question</Link>
            : <button className="btn" disabled><ChevronLeft size={18} aria-hidden="true" /> Previous Question</button>}
          {question.next_id && !checking ? <Link className="btn" to={questionLink(question.next_id)}>Next Question <ChevronRight size={18} aria-hidden="true" /></Link>
            : <button className="btn" disabled>Next Question <ChevronRight size={18} aria-hidden="true" /></button>}
        </nav>
      </section>}
  </main>;
}
