import { useState } from 'react';
import MathText from './MathText';
import Dialog from './Dialog';
import { figureUrl } from '../lib/api';

export function questionFigures(content) {
  return [...new Set([...(content?.image_urls || []), ...(content?.image_url || [])])];
}

export function FigureImages({ content, url, alt = 'Question figure' }) {
  const [zoom, setZoom] = useState('');
  const sources = url ? [url] : questionFigures(content);
  return (
    <>
      {sources.map((source, i) => (
        <button
          type="button"
          className="figure-zoom"
          key={source}
          aria-label={'Zoom figure ' + (i + 1)}
          onClick={() => setZoom(source)}
        >
          <img
            src={figureUrl(source)}
            className="question-image"
            alt={alt || 'Question figure'}
            loading="lazy"
          />
        </button>
      ))}
      {zoom && (
        <Dialog title="Figure" close={() => setZoom('')}>
          <div className="zoom-scroll">
            <img src={figureUrl(zoom)} alt={alt} />
          </div>
        </Dialog>
      )}
    </>
  );
}

// The original paper preserves formula layout, code indentation and diagram choices.
export function QuestionPrompt({ question, className }) {
  const { content, figureAlt } = question;
  if (content?.paperImage && questionFigures(content).length) {
    return (
      <div className="paper-prompt">
        <FigureImages content={content} alt={figureAlt || 'Original question and choices'} />
        <details>
          <summary>Extracted text</summary>
          <p className="meta">Check symbols and formatting against the original above.</p>
          <p>{content.text}</p>
          {question.options?.map((option) => (
            <p key={option.key}>
              {option.key} · {option.text}
            </p>
          ))}
        </details>
      </div>
    );
  }
  return (
    <>
      <MathText className={className} text={content?.text} />
      <FigureImages content={content} alt={figureAlt} />
    </>
  );
}
