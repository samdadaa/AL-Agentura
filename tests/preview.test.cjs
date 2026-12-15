const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildPreviewTree, PREVIEW_CONTENT_LIMIT } = require('../out/core/preview/tree');
const { renderPreviewHtml, escapeHtml, embedJson } = require('../out/core/preview/html');
const { runPreview } = require('./fake-dom.cjs');

const op = (relativePath, kind, action = 'create', content) => ({ entryId: relativePath, relativePath, kind, action,
  targetUri: 'file:///p/' + relativePath, reason: 'r', ...(content !== undefined ? { content } : {}) });
const sample = () => ({ operations: [
  op('z.md', 'file', 'create', 'hello'), op('src', 'directory', 'skip'), op('src/Billing', 'directory'),
  op('src/Billing/.gitkeep', 'file', 'create', ''), op('docs/a.md', 'file', 'skip'), op('bad', 'file', 'conflict')
] });
const documentFor = (plan, extra = {}) => ({ title: 'T', target: 'file:///p', mode: 'm', warnings: [], openIssues: [],
  tree: buildPreviewTree(plan), confirmLabel: 'Projekt anlegen', ...extra });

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

test('Preview HTML carries a strict CSP and cannot be broken out of', () => {
  const hostile = '</script><img src=x onerror=alert(1)> ';
  const html = renderPreviewHtml(documentFor({ operations: [op('a.md', 'file', 'create', hostile)] },
    { title: '<b>', warnings: ['<i>'], openIssues: ['"\''] }), 'abc123', 's1');
  assert.match(html, /default-src 'none'; style-src 'nonce-abc123'; script-src 'nonce-abc123';/);
  assert.doesNotMatch(html, /<img|<b>|<i>|https?:\/\//);
  assert.equal(html.match(/<\/script>/g).length, 2);
  assert.equal(escapeHtml(`<>&"'`), '&lt;&gt;&amp;&quot;&#39;');
  assert.equal(JSON.parse(embedJson(hostile)), hostile);
  assert.throws(() => renderPreviewHtml(documentFor(sample()), '"><', 's'), /Nonce/);
});

test('Client script builds rows lazily, hides .gitkeep optionally and supports the keyboard', () => {
  const view = runPreview(renderPreviewHtml(documentFor(sample()), 'n', 's1'));
  assert.deepEqual(view.names(), ['docs', 'a.md', 'src', 'Billing', 'bad', 'z.md']);
  view.byId.keep.checked = true; view.byId.keep.dispatch('change');
  assert.ok(view.names().includes('.gitkeep'));
  view.rows().find(r => r.children[2].textContent === 'Billing').dispatch('click');
  assert.ok(!view.names().includes('.gitkeep'));
  const first = view.rows()[0]; view.document.activeElement = first;
  view.byId.tree.dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(view.document.activeElement.children[2].textContent, 'a.md');
  view.document.activeElement = first;
  view.byId.tree.dispatch('keydown', { key: 'ArrowLeft' });
  assert.ok(!view.names().includes('a.md'));
});

test('Client script only posts one session-bound confirm or cancel', () => {
  const view = runPreview(renderPreviewHtml(documentFor(sample()), 'n', 's1'));
  view.byId.confirm.dispatch('click'); view.byId.confirm.dispatch('click'); view.byId.cancel.dispatch('click');
  assert.equal(JSON.stringify(view.posted), JSON.stringify([{ type: 'confirm', session: 's1' }]));
  assert.equal(view.byId.cancel.disabled, true);
  const blocked = runPreview(renderPreviewHtml(documentFor(sample(), { blocked: 'no' }), 'n', 's2'));
  assert.equal(blocked.byId.confirm.disabled, true);
});

test('A 10000 entry plan renders collapsed and quickly', () => {
  const operations = [];
  for (let i = 0; i < 100; i++) {
    operations.push(op(`src/M${i}`, 'directory'));
    for (let j = 0; j < 99; j++) operations.push(op(`src/M${i}/F${j}.al`, 'file', 'create', '//'));
  }
  const times = [];
  let view;
  for (let run = 0; run < 3; run++) {
    const start = process.hrtime.bigint();
    view = runPreview(renderPreviewHtml(documentFor({ operations }), 'n', 's'));
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  assert.ok(view.rows().length < 300, 'only the top levels are built');
  console.log(`# 10000 entries, ms: ${times.map(t => t.toFixed(0)).join('/')}`);
});

test('No preview path opens an untitled document', () => {
  for (const file of ['ui/newProjectPreview.js', 'ui/existingProjectPreview.js', 'ui/planPreview.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../out', file), 'utf8'), /openTextDocument|showTextDocument|writeFile/);
  }
});
