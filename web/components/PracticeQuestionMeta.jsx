import { sourceLabel } from '../lib/format';

const states = { UNSOLVED: 'Unsolved', CORRECT: 'Correct', INCORRECT: 'Incorrect' };

export default function PracticeQuestionMeta({ question }) {
  const state = question.progress?.state || 'UNSOLVED';
  return <div className="practice-question-meta">
    <strong>{sourceLabel(question)}</strong>
    <div className="pills">
      <span className="pill">{question.question_type}</span>
      <span className="pill">{question.marks} {question.marks === 1 ? 'mark' : 'marks'}</span>
      {question.taxonomy?.difficulty && <span className="pill">{question.taxonomy.difficulty}</span>}
      <span className={'pill practice-state ' + state.toLowerCase()}>{question.awardAll ? 'Marks to all' : states[state]}</span>
    </div>
  </div>;
}
