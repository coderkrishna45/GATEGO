import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuestionMarkdown } from './question-markdown.js';

test('imported line breaks restore paragraphs and lists', () => {
  assert.equal(normalizeQuestionMarkdown('Two stacks.\\n\\n- Push\\n- Pop'), 'Two stacks.\n\n- Push\n- Pop');
});

test('math delimiters normalize without changing TeX commands or code escapes', () => {
  const input = 'Use \\(\\nabla x \\neq 0\\).\\n\\[\\sqrt{2}\\]';
  assert.match(normalizeQuestionMarkdown(input), /^Use \$\\nabla x \\neq 0\$\.\n{2,}\$\$\n\\sqrt\{2\}\n\$\$$/);
  assert.equal(normalizeQuestionMarkdown('Print `\\n`.'), 'Print `\\n`.');
  assert.equal(normalizeQuestionMarkdown('Area is cm$^2$.'), 'Area is cm$^2$.');
});

test('binary regular expressions render their operators literally', () => {
  assert.equal(normalizeQuestionMarkdown('$0^*1(0 + 10^*1)^*$', { expression: true }), '`0*1(0 + 10*1)*`');
  assert.equal(normalizeQuestionMarkdown('0*(10*11)*0*', { expression: true }), '`0*(10*11)*0*`');
  assert.equal(normalizeQuestionMarkdown('$2\\sqrt{2}$', { expression: true }), '$2\\sqrt{2}$');
});
