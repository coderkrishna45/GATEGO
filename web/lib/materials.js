import { storeMaterial } from './material-store.js';
import { unzipSync } from 'fflate';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { toString } from 'mdast-util-to-string';

const MiB = 1024 ** 2;
const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim() || '';

function parseNote(bytes, name) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw Error('Save the note as UTF-8 and try again.');
  }
  if (!source.trim() || source.includes('\0')) throw Error('Choose a nonempty UTF-8 Markdown note.');
  const { children } = markdown.parse(source);
  const headings = children.filter((node) => node.type === 'heading');
  const h1 = headings.filter((node) => node.depth === 1);
  const title = (h1.length && toString(h1[0])) || name.slice(0, -3).replaceAll('_', ' ') || name;
  const sections = [];
  const anchors = new Map();
  const occurrences = new Map();
  // Split only on real headings, never on lines inside a fenced code block.
  for (const node of children) {
    const heading = node.type === 'heading';
    if (!sections.length || (heading && node.depth === (h1.length > 1 ? 1 : 2))) {
      sections.push({
        title: (heading && toString(node)) || title,
        start: node.position.start.offset,
        anchors: [],
      });
    }
    if (heading) {
      const slug = toString(node)
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s+/g, '-');
      let id = slug,
        n = occurrences.get(slug) || 1;
      while (anchors.has(id)) id = slug + '-' + n++;
      occurrences.set(slug, n);
      anchors.set(id, sections.length - 1);
      sections.at(-1).anchors.push(id);
    }
  }
  for (const [i, section] of sections.entries()) {
    section.source = source.slice(i === 0 ? 0 : section.start, sections[i + 1]?.start);
    if (i === 0 && section.title === title) section.title = 'Overview';
  }
  return { title, sections, anchors };
}

// Resolve relative paths inside the archive only. Never fetch an EPUB resource.
export function archivePath(base, ref) {
  const url = new URL(ref, 'https://book.invalid/' + base);
  if (url.origin !== 'https://book.invalid') return '';
  return decodeURIComponent(url.pathname.slice(1));
}

function xml(bytes) {
  if (!bytes) throw Error('Missing EPUB file');
  const source = new TextDecoder().decode(bytes).replaceAll('&nbsp;', '&#160;');
  if (/<!ENTITY/i.test(source)) throw Error('Unsupported XML');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error('Invalid XML');
  return doc;
}

function parseBook(bytes) {
  let expanded = 0,
    count = 0;
  const assets = unzipSync(bytes, {
    filter({ name, originalSize, size }) {
      expanded += Math.max(originalSize, size);
      if (expanded > 180 * MiB || ++count > 10000) throw Error('Archive too large');
      return !name.endsWith('/') && !name.split('/').includes('..') && name !== '__proto__';
    },
  });
  const container = xml(assets['META-INF/container.xml']);
  const opf = container.querySelector('rootfile')?.getAttribute('full-path');
  const pkg = xml(assets[opf]);
  if (text(pkg.querySelector('meta[property="rendition:layout"]')) === 'pre-paginated')
    throw Error('Fixed layout');
  const manifest = new Map();
  for (const item of pkg.querySelectorAll('manifest item')) {
    manifest.set(item.getAttribute('id'), archivePath(opf, item.getAttribute('href')));
  }
  const labels = new Map();
  const toc = pkg.querySelector('item[properties~="nav"], item[media-type="application/x-dtbncx+xml"]');
  if (toc) {
    try {
      const base = manifest.get(toc.getAttribute('id'));
      for (const link of xml(assets[base]).querySelectorAll('nav a, navPoint')) {
        const ref = link.getAttribute('href') || link.querySelector('content')?.getAttribute('src');
        if (!ref) continue;
        const path = archivePath(base, ref);
        if (!labels.has(path)) labels.set(path, text(link.querySelector('navLabel') || link));
      }
    } catch {
      // The spine and chapter headings still work with an incomplete table of contents.
    }
  }
  const sections = Array.from(pkg.querySelectorAll('spine itemref'), (item, i) => {
    const base = manifest.get(item.getAttribute('idref'));
    const doc = xml(assets[base]);
    const body = doc.querySelector('body');
    if (!body) throw Error('Missing EPUB chapter');
    // Avoid deeply nested markup overflowing the reader's call stack.
    const nodes = [[body, 0]];
    while (nodes.length) {
      const [node, depth] = nodes.pop();
      if (depth > 200) throw Error('Excessive nesting');
      for (const child of node.children) nodes.push([child, depth + 1]);
    }
    const title =
      i === 0 && body.querySelector('img,image') && !text(body)
        ? 'Cover'
        : labels.get(base) ||
          text(body.querySelector('h1,h2,h3')) ||
          text(doc.querySelector('title')) ||
          'Section ' + (i + 1);
    return { base, body, title };
  });
  if (!sections.length) throw Error('Missing EPUB reading order');
  const coverId =
    pkg.querySelector('meta[name="cover"]')?.getAttribute('content') ||
    pkg.querySelector('item[properties~="cover-image"]')?.getAttribute('id');
  return {
    title: text(pkg.querySelector('metadata title')),
    author: Array.from(pkg.querySelectorAll('metadata creator'), text).join(', '),
    sections,
    assets,
    cover: assets[manifest.get(coverId)],
  };
}

async function thumbnail(bytes) {
  if (!bytes) return null;
  try {
    const image = await createImageBitmap(new Blob([bytes]), { resizeWidth: 200 });
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = Math.min(400, image.height);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return null;
  }
}

async function readBytes(file) {
  const kind = file.name.match(/\.(epub|md)$/i)?.[1].toLowerCase();
  if (!kind || file.size > (kind === 'md' ? 8 : 90) * MiB)
    throw Error('Choose an EPUB up to 90 MB or Markdown (.md) up to 8 MB.');
  return { bytes: new Uint8Array(await file.arrayBuffer()), kind };
}

function parse({ bytes, kind }, name) {
  if (kind === 'md') return parseNote(bytes, name);
  try {
    return parseBook(bytes);
  } catch {
    throw Error('Cannot read this EPUB. Use a DRM-free, reflowable EPUB up to 180 MB unpacked.');
  }
}

export async function readMaterial(file) {
  return parse(await readBytes(file), file.name);
}

export async function addMaterial(owner, file) {
  const { bytes, kind } = await readBytes(file);
  const { title, author, cover, sections } = parse({ bytes, kind }, file.name);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const id = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
  const book = {
    id,
    owner,
    kind,
    title: title || file.name,
    author,
    name: file.name,
    size: file.size,
    cover: await thumbnail(cover),
    count: sections.length,
    last: 0,
    done: [],
    updated: Date.now(),
  };
  return storeMaterial(book, new File([bytes], file.name, { type: file.type }));
}
