import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

function normalizeDisplayMath(text) {
  let fence;
  let display = false;
  return text.split(/\r?\n/).map((line) => {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker?.[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = undefined;
      return line;
    }
    if (!display && marker) {
      fence = marker;
      return line;
    }
    if (!display && /^ {0,3}\$\$(?!\$)/.test(line)) {
      const body = line.trim().slice(2).trim();
      if (body.endsWith('$$')) return '$$\n' + body.slice(0, -2).trimEnd() + '\n$$';
      display = true;
      return body ? '$$\n' + body : '$$';
    }
    if (display && /\$\$\s*$/.test(line)) {
      display = false;
      const body = line.trimEnd().slice(0, -2).trimEnd();
      return body ? body + '\n$$' : '$$';
    }
    return line;
  }).join('\n');
}

export default function MathText({ text, className = '' }) {
  if (!text) return null;
  return (
    <div className={'math-text ' + className}>
      <ReactMarkdown remarkPlugins={[remarkMath, remarkGfm]} rehypePlugins={[rehypeKatex]} skipHtml>
        {normalizeDisplayMath(text)}
      </ReactMarkdown>
    </div>
  );
}
