// Real webview panel (no stub): opening and closing leaves no documents behind.
const assert = require('node:assert/strict');
const vscode = require('vscode');
const { showPlanPreview } = require('../../out/ui/planPreview');
const { buildPreviewTree } = require('../../out/core/preview/tree');

exports.run = async function () {
  const documents = () => vscode.workspace.textDocuments.filter(d => d.isUntitled || d.isDirty).length;
  const webviews = () => vscode.window.tabGroups.all.flatMap(g => g.tabs).filter(t => t.input instanceof vscode.TabInputWebview);
  const before = documents();
  const tree = buildPreviewTree({ operations: [{ entryId: 'a', relativePath: 'src/a.md', kind: 'file', action: 'create', targetUri: 'file:///x', reason: 'r', content: 'x' }] });
  const pending = showPlanPreview({ title: 'Host preview', target: 'file:///x', mode: 'test', warnings: [], openIssues: [], tree, confirmLabel: 'Projekt anlegen' });
  for (let i = 0; i < 50 && !webviews().length; i++) await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(webviews().length, 1, 'Preview is a webview tab');
  await vscode.workspace.saveAll(true);
  assert.equal(documents(), before, 'No untitled or dirty document');
  await vscode.window.tabGroups.close(webviews()[0]);
  assert.equal(await pending, false, 'Closing the tab cancels');
  assert.equal(documents(), before);
  console.log('V2-001: real webview preview passed (no untitled/dirty document, Save All, close cancels).');
};
