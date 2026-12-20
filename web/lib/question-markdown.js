function decodeBreaks(text) {
  return text.replace(/\\r\\n|\\n(?!abla\b|eq\b|e\b|ot[A-Za-z]*\b|u\b|ew[A-Za-z]*\b|onumber\b)/g, '\n');
}

export function normalizeQuestionMarkdown(text, { expression = false } = {}) {
  const source = text.trim();
  const regex = source.replace(/^\$|\$$/g, '').replace(/\^\s*(?:\{\s*\*\s*\}|\*)/g, '*');
  if (expression && /^[01\s()+|.*^ε]+$/.test(regex) && /[01]/.test(regex) && regex.includes('*')) return '`' + regex + '`';

  const chunks = source.split(/(`{3,}[\s\S]*?`{3,}|~{3,}[\s\S]*?~{3,}|`[^`\r\n]+`|\$\$[\s\S]+?\$\$|\$(?!\$)[^$\r\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
  return chunks.map((chunk, index) => {
    if (index % 2 === 0) return decodeBreaks(chunk);
    if (chunk.startsWith('$$') || chunk.startsWith('\\[')) {
      const formula = chunk.slice(2, -2).trim().replace(/\\r\\n|\\n(?=[^A-Za-z]|$)/g, '\n');
      return '\n\n$$\n' + formula + '\n$$\n\n';
    }
    if (chunk.startsWith('\\(')) return '$' + chunk.slice(2, -2).trim() + '$';
    return chunk;
  }).join('').trim();
}
