const assert = require('node:assert/strict');
const test = require('node:test');
const { planDocumentUpdates, BLOCK_START } = require('../out/core/context/update');
const { marked } = require('../out/core/architecture/generate');

const expected = ['stale.md', 'edited.md', 'own.md', 'new.md', 'same.md', 'docs/engineering/AL_STANDARD.md']
  .map(path => ({ path, content: marked(`${path} v2\n`) }));

test('Only untouched generated documents are replaced; own and edited content stays', () => {
  const actual = { 'stale.md': marked('stale.md v1\n'), 'edited.md': marked('edited.md v1\n') + 'manuell\n', 'own.md': 'mein Text\n',
    'same.md': expected[4].content.replace(/\n/g, '\r\n') };
  const actions = Object.fromEntries(planDocumentUpdates(expected, actual).map(item => [item.path, item.action]));
  assert.deepEqual(actions, { 'stale.md': 'replace', 'edited.md': 'conflict', 'own.md': 'keep', 'new.md': 'create', 'same.md': 'keep',
    'docs/engineering/AL_STANDARD.md': 'create' });
});

test('A hand-written AGENTS.md is extended once by a marked block, never rewritten', () => {
  const own = 'hand written rules\n';
  const first = planDocumentUpdates(expected, { 'AGENTS.md': own }).find(item => item.path === 'AGENTS.md');
  assert.equal(first.action, 'append');
  assert.ok(first.after.startsWith(own) && first.after.includes(BLOCK_START));
  assert.ok(!planDocumentUpdates(expected, { 'AGENTS.md': first.after }).some(item => item.action === 'append'));
  assert.ok(!planDocumentUpdates(expected, { 'AGENTS.md': 'Siehe docs/engineering/AL_STANDARD.md\n' }).some(item => item.action === 'append'));
});
