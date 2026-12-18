import { figureUrl } from '../lib/api';

export function questionFigures(content) {
  return [...new Set([...(content?.image_urls || []), ...(content?.image_url || [])])];
}

export function FigureImages({ content, url, alt = 'Question figure' }) {
  const sources = url ? [url] : questionFigures(content);
  return sources.map((source) => <img key={source} src={figureUrl(source)} className="question-image" alt={alt} loading="lazy" />);
}
