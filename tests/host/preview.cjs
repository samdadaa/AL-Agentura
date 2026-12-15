// Real webview panel (no stub): the cockpit is one editor tab; opening, saving and closing leave no documents behind.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');

exports.run = async function () {
  const io = vscode.workspace.fs;
  const base = vscode.Uri.joinPath(vscode.Uri.file(fs.realpathSync(os.tmpdir())), `al-cockpit-${randomUUID()}`);
  await io.createDirectory(base);
  await io.writeFile(vscode.Uri.joinPath(base, 'app.json'), Buffer.from('{"name":"Cockpit fixture","runtime":"13.0"}'));
  const documents = () => vscode.workspace.textDocuments.filter(d => d.isUntitled || d.isDirty).length;
  const webviews = () => vscode.window.tabGroups.all.flatMap(g => g.tabs).filter(t => t.input instanceof vscode.TabInputWebview);
  const dialog = vscode.window.showOpenDialog;
  const before = documents();
  try {
    vscode.window.showOpenDialog = async () => [base];
    await vscode.commands.executeCommand('alAgentura.checkReadiness');
    for (let i = 0; i < 50 && !webviews().length; i++) await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(webviews().length, 1, 'The result is shown in one webview tab');
    // A second command replaces the content; it does not open a second tab.
    await vscode.commands.executeCommand('alAgentura.checkReadiness');
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.equal(webviews().length, 1, 'One cockpit tab, not one per command');
    await vscode.workspace.saveAll(true);
    assert.equal(documents(), before, 'No untitled or dirty document');
    await vscode.window.tabGroups.close(webviews()[0]);
    assert.equal(webviews().length, 0);
    assert.equal(documents(), before);
    // The side bar view container is contributed and can be revealed.
    await vscode.commands.executeCommand('workbench.view.extension.alAgentura');
    console.log('UI-001: real cockpit webview passed (one tab, replaced content, no untitled/dirty document, side bar reveal).');
  } finally {
    vscode.window.showOpenDialog = dialog;
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await io.delete(base, { recursive: true, useTrash: false });
  }
};
