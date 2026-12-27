import { Link } from 'react-router-dom';
import { MessagesSquare, NotebookPen } from 'lucide-react';

export default function StudyLinks({ issue }) {
  const { unit, stem, options, answer, key, explanation, title } = issue;
  const front = [stem, options].filter(Boolean).join('\n').slice(0, 900);
  const back = ['Answer · ' + key, explanation].filter(Boolean).join('\n');
  const source = [front, 'My response · ' + answer, back].join('\n').slice(0, 2600);
  return (
    <div className="actions study-links">
      <Link to="/study?tab=coach" state={{ source, unit, text: 'Where could my reasoning go wrong here?' }}>
        <MessagesSquare size={16} /> Ask AI
      </Link>
      <Link
        to="/study?tab=notes"
        state={{ draft: { front, back, source: title, unit, category: 'Concept' } }}
      >
        <NotebookPen size={16} /> Save takeaway
      </Link>
      {unit && <Link to={'/study?unit=' + unit}>Related workshop</Link>}
    </div>
  );
}
export function answerIssue(question, answer, key, explanation) {
  return {
    unit: question.workshop,
    title: question.taxonomy?.topic,
    stem: question.content.text,
    options: question.options?.map((o) => o.key + ' · ' + o.text).join('\n'),
    answer,
    key,
    explanation,
  };
}
