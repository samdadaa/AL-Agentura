const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPreviewTree, PREVIEW_CONTENT_LIMIT } = require('../out/core/preview/tree');

const op = (relativePath, kind, action = 'create', content) => ({ entryId: relativePath, relativePath, kind, action,
  targetUri: 'file:///p/' + relativePath, reason: 'r', ...(content !== undefined ? { content } : {}) });
const sample = () => ({ operations: [
  op('z.md', 'file', 'create', 'hello'), op('src', 'directory', 'skip'), op('src/Billing', 'directory'),
  op('src/Billing/.gitkeep', 'file', 'create', ''), op('docs/a.md', 'file', 'skip'), op('bad', 'file', 'conflict')
] });

test('Preview tree derives hierarchy, stable order, implicit parents and counts from the plan', () => {
  const tree = buildPreviewTree(sample());
  assert.deepEqual(tree.nodes.map(n => n.name), ['docs', 'src', 'bad', 'z.md']);
  assert.equal(tree.nodes[0].status, 'implicit');
  assert.equal(tree.nodes[1].status, 'present');
  assert.equal(tree.nodes[1].children[0].children[0].name, '.gitkeep');
  assert.deepEqual(tree.counts, { directories: 2, files: 4, create: 3, present: 1, skip: 1, conflict: 1 });
  assert.deepEqual(buildPreviewTree(sample()), tree);
  assert.throws(() => buildPreviewTree({ operations: [op('A', 'file'), op('a', 'file')] }), /doppelt/i);
});

test('Preview content is bounded', () => {
  const tree = buildPreviewTree({ operations: [op('big.txt', 'file', 'create', 'x'.repeat(PREVIEW_CONTENT_LIMIT + 1))] });
  assert.equal(tree.nodes[0].content.length, PREVIEW_CONTENT_LIMIT);
  assert.equal(tree.nodes[0].truncated, true);
});
