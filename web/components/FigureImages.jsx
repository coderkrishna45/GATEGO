import { useState } from 'react';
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
