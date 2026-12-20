import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { normalizeQuestionMarkdown } from '../lib/question-markdown';

export default function MathText({ text, className = '', expression = false }) {
  if (!text) return null;
  return (
    <div className={'math-text ' + className}>
      <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]} skipHtml>
        {normalizeQuestionMarkdown(text, { expression })}
      </ReactMarkdown>
    </div>
  );
}
