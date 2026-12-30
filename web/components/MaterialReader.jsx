import { createElement, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { archivePath } from '../lib/materials';
import { updateMaterial } from '../lib/material-store';

function fragment(href) {
  try {
    return decodeURIComponent(href.split('#')[1] || '');
  } catch {
    return '';
  }
}

function Reference({ href = '', children, content, base, jump }) {
  if (/^https?:\/\//i.test(href))
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  const anchor = fragment(href);
  let target;
  if (base && href) {
    try {
      const path = archivePath(base, href);
      target = content.sections.findIndex((s) => s.base === path);
    } catch {
      // Leave malformed references as plain text.
    }
  } else if (href.startsWith('#')) target = content.anchors.get(anchor);
  if (!(target >= 0)) return children;
  return (
    <a
      href="#section"
      onClick={(e) => {
        e.preventDefault();
        jump(target, anchor);
      }}
    >
      {children}
    </a>
  );
}

function Note({ section, content, jump }) {
  function addAnchors() {
    return (tree) => {
      let index = 0;
      for (const node of tree.children) {
        if (node.type === 'heading') node.data = { hProperties: { 'data-anchor': section.anchors[index++] } };
      }
    };
  }
  return (
    <ReactMarkdown
      skipHtml
      remarkPlugins={[remarkGfm, remarkMath, addAnchors]}
      rehypePlugins={[rehypeKatex]}
      components={{
        a: ({ href, children }) => <Reference {...{ href, content, jump }}>{children}</Reference>,
        img: ({ alt }) => alt || null,
      }}
    >
      {section.source}
    </ReactMarkdown>
  );
}

// Use local image data only, including SVG rendered in image mode, never as inline markup.
function illustration(content, base, src) {
  if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src)) return src;
  const types = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp', svg: 'svg+xml' };
  try {
    const path = archivePath(base, src);
    const type = types[path.split('.').at(-1).toLowerCase()];
    const bytes = content.assets[path];
    if (!type || !bytes) return;
    if (bytes.toBase64) return 'data:image/' + type + ';base64,' + bytes.toBase64();
    let data = '';
    for (let i = 0; i < bytes.length; i += 32768)
      data += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return 'data:image/' + type + ';base64,' + btoa(data);
  } catch {
    return;
  }
}

const allowed = new Set(
  'p span pre code samp kbd var blockquote ol ul li dl dt dd div em i b strong u s small sub sup section aside article figure figcaption h1 h2 h3 h4 h5 h6 table caption thead tbody tfoot tr td th abbr cite mark ruby rt'.split(
    ' '
  )
);

function Chapter({ section: { body, base }, content, jump }) {
  // Rebuild an allowlisted tree. No publisher styles, handlers, IDs or raw HTML.
  function render(node, key) {
    if (node.nodeType === 3 || node.nodeType === 4) return node.nodeValue;
    if (node.nodeType !== 1) return null;
    const tag = node.localName.toLowerCase();
    const attr = (name) => node.getAttribute(name);
    const props = { key, 'data-anchor': attr('id') || attr('name') };
    if (/^(script|style|iframe|object|embed|form|audio|video|link|meta|noscript)$/.test(tag)) return null;
    if (tag === 'br' || tag === 'hr') return createElement(tag, props);
    if (tag === 'img' || tag === 'image') {
      const src = illustration(content, base, attr('src') || attr('href') || attr('xlink:href') || '');
      const alt = attr('alt') || 'Book illustration';
      return src ? createElement('img', { ...props, src, alt }) : alt;
    }
    const children = Array.from(node.childNodes, render);
    if (tag === 'a')
      return createElement(Reference, { ...props, content, base, jump, href: attr('href') || '' }, children);
    if (tag === 'ol' && attr('start')) props.start = Number(attr('start'));
    if (tag === 'th' || tag === 'td') {
      props.colSpan = Math.min(Number(attr('colspan')) || 1, 100);
      props.rowSpan = Math.min(Number(attr('rowspan')) || 1, 300);
    }
    return createElement(allowed.has(tag) ? tag : 'span', props, children);
  }
  return Array.from(body.childNodes, render);
}

export default function MaterialReader({ book, content }) {
  const [place, setPlace] = useState({ index: book.last });
  const [done, setDone] = useState(book.done);
  const [error, setError] = useState('');
  const page = useRef();
  const { index, anchor } = place;
  const { sections } = content;
  const complete = done.includes(index);
  const Body = book.kind === 'md' ? Note : Chapter;

  function jump(index, anchor) {
    setPlace({ index, anchor });
  }

  useEffect(() => {
    updateMaterial(book.owner, book.id, { last: index, done }).catch(() =>
      setError('Could not save progress. Check browser storage.')
    );
  }, [index, done, book]);

  useEffect(() => {
    const target =
      anchor &&
      Array.from(page.current.querySelectorAll('[data-anchor]')).find((el) => el.dataset.anchor === anchor);
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [place]);

  return (
    <section className="stack material-reader">
      <div className="split">
        <Link to="/study?tab=materials" replace>
          <ArrowLeft size={16} /> My library
        </Link>
        <small>
          {index + 1} of {sections.length} sections · {done.length} complete
        </small>
      </div>
      {(book.kind !== 'md' || index !== 0) && <h2>{book.title}</h2>}
      <div className="material-controls">
        <button
          className="btn"
          disabled={!index}
          aria-label="Previous section"
          onClick={() => jump(index - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select aria-label="Contents" value={index} onChange={(e) => jump(Number(e.target.value))}>
          {sections.map((section, i) => (
            <option key={i} value={i}>
              {done.includes(i) ? '✓ ' : ''}
              {i + 1}. {section.title}
            </option>
          ))}
        </select>
        <button
          className="btn"
          disabled={index === sections.length - 1}
          aria-label="Next section"
          onClick={() => jump(index + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <article className="card material-text" ref={page}>
        <Body section={sections[index]} content={content} jump={jump} />
      </article>
      <div className="split">
        <button
          className="btn"
          aria-pressed={complete}
          onClick={() => setDone(complete ? done.filter((i) => i !== index) : [...done, index])}
        >
          <Check size={16} /> {complete ? 'Completed' : 'Mark complete'}
        </button>
        {index < sections.length - 1 && (
          <button className="btn btn-primary" onClick={() => jump(index + 1)}>
            Next <ChevronRight size={16} />
          </button>
        )}
      </div>
    </section>
  );
}
