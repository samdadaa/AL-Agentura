const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const cockpit = require('./cockpit-driver.cjs');

/**
 * Completing a project of the shape AL: Go! (AL Language 18.1) writes, including the files Microsoft's
 * tools add while the preview is open.
 */
exports.run = async function (extension) {
  const io = vscode.workspace.fs;
  const base = vscode.Uri.joinPath(vscode.Uri.file(fs.realpathSync(os.tmpdir())), `al-completion-${randomUUID()}`);
  const parent = vscode.Uri.joinPath(base, 'Billing');
  const app = vscode.Uri.joinPath(parent, 'Billing');
  const at = (root, path) => vscode.Uri.joinPath(root, ...path.split('/'));
  const write = async (path, text) => { await io.createDirectory(vscode.Uri.joinPath(at(app, path), '..')); await io.writeFile(at(app, path), Buffer.from(text)); };
  const read = async (root, path) => Buffer.from(await io.readFile(at(root, path))).toString('utf8');
  const exists = async (root, path) => io.stat(at(root, path)).then(() => true, () => false);

  // On Windows the installed package can be loaded twice (different spelling of the same path), so these
  // imports set the language the way the extension does when it starts.
  require('../../out/language');
  const { modularSpec } = require('../../out/core/architecture/presets');
  const { prepareCompletion } = require('../../out/generation/completeALProject');
  const { applyExistingProject } = require('../../out/generation/applyExistingProject');
  const { loadBundledTemplates } = require('../../out/templates/bundled');
  const bundle = await loadBundledTemplates(extension.extensionUri);
  const wanted = { ...modularSpec('Billing', ['Sales']) };
  wanted.features = [...new Set([...wanted.features, 'test-app', 'harness', 'controladdin', 'ui-tests'])];

  const original = { info: vscode.window.showInformationMessage, warning: vscode.window.showWarningMessage };
  const untitled = () => vscode.workspace.textDocuments.filter(d => d.isUntitled || d.isDirty).length;
  const documentsBefore = untitled();
  const microsoft = {
    'app.json': JSON.stringify({ id: '44444444-4444-4444-8444-444444444444', name: 'Billing', publisher: 'Default publisher', version: '1.0.0.0',
      platform: '1.0.0.0', application: '29.0.0.0', idRanges: [{ from: 50100, to: 50149 }], runtime: '17.0', dependencies: [] }),
    'HelloWorld.al': "pageextension 50100 CustomerListExt extends \"Customer List\" { }\n",
    '.vscode/launch.json': '{"configurations":[{"type":"al","environmentName":"Entwicklung"}]}'
  };
  try {
    for (const [path, text] of Object.entries(microsoft)) await write(path, text);
    const refresh = () => prepareCompletion(app, wanted, bundle);
    const plan = await refresh();
    assert.equal(plan.rootUri, parent.toString(), 'the test app gets a sibling folder');
    assert.equal(plan.operations.filter(item => item.action === 'conflict').length, 0);
    assert.equal((await applyExistingProject(plan, false, refresh)).status, 'cancelled');
    assert.equal(await exists(parent, 'AGENTS.md'), false, 'cancel writes nothing');
    // As on a freshly opened project: symbols, snapshots and tool folders appear after the preview.
    for (const path of ['.alpackages/Microsoft_System_29.0.0.0.app', '.snapshots/x.txt', '.altestrunner/config.json']) await write(path, '{}');
    const result = await applyExistingProject(plan, true, refresh);
    assert.equal(result.status, 'applied', JSON.stringify(result));
    for (const [path, text] of Object.entries(microsoft)) assert.equal(await read(app, path), text, `Microsoft file ${path} stays untouched`);
    for (const path of ['AGENTS.md', 'docs/engineering/AL_STANDARD.md', 'Test/app.json', 'harness/run.mjs']) assert.ok(await exists(parent, path), path);
    assert.equal(await exists(app, 'Billing'), false, 'nothing is nested into the app');
    assert.equal(await exists(parent, 'app.json'), false, 'there is no second app.json for the app');
    const workspace = plan.operations.find(item => item.relativePath.endsWith('.code-workspace'));
    assert.deepEqual(JSON.parse(await read(parent, workspace.relativePath)).folders.map(folder => folder.path).sort(), ['.', 'Billing', 'Test']);
    const again = await refresh();
    assert.equal(again.rootUri, parent.toString(), 'the layout does not flip on a second run');
    assert.equal(again.operations.filter(item => item.action !== 'skip').length, 0, 'a second run adds nothing');
    // A retry after a partial write keeps the layout even before the specification file exists.
    await io.delete(at(parent, 'al-agentura.json'), { useTrash: false });
    const retry = () => prepareCompletion(app, wanted, bundle, true);
    assert.equal((await retry()).rootUri, parent.toString());
    assert.equal((await applyExistingProject(await retry(), true, retry)).status, 'applied');

    // Readiness reads the completed project; without AL Language it must not claim readiness.
    vscode.window.showInformationMessage = async () => undefined;
    vscode.window.showWarningMessage = async () => undefined;
    const originalDialog = vscode.window.showOpenDialog, originalPick = vscode.window.showQuickPick;
    vscode.window.showOpenDialog = async () => [parent];
    vscode.window.showQuickPick = async () => undefined;
    try {
      const readiness = await vscode.commands.executeCommand('alAgentura.checkReadiness');
      assert.equal(readiness.stage, 'al-missing', JSON.stringify(readiness));
    } finally { vscode.window.showOpenDialog = originalDialog; vscode.window.showQuickPick = originalPick; }

    // Updates: confirmed stale documents are written and logged, edited ones are only reported.
    const { planDocumentUpdates } = require('../../out/core/context/update');
    const { documentUpdates } = require('../../out/commands/drift');
    const { applyDocumentUpdates, UPDATE_LOG } = require('../../out/generation/updateDocuments');
    const { marked } = require('../../out/core/architecture/generate');
    const save = (path, text) => io.writeFile(at(parent, path), Buffer.from(text));
    await save('README.md', marked('veraltet\n'));
    const edited = `${await read(parent, 'GETTING_STARTED.md')}\nEigene Notiz\n`;
    await save('GETTING_STARTED.md', edited);
    await save('AGENTS.md', 'hand written rules\n');
    await io.delete(at(parent, 'TODO.md'), { useTrash: false });
    const updates = await documentUpdates(parent, bundle);
    const byPath = Object.fromEntries(updates.map(item => [item.path, item.action]));
    assert.deepEqual([byPath['README.md'], byPath['GETTING_STARTED.md'], byPath['AGENTS.md']], ['replace', 'conflict', 'append']);
    // A file changed after the preview is left alone.
    await save('README.md', marked('noch neuer\n'));
    const raced = await applyDocumentUpdates(parent, updates.filter(item => item.path === 'README.md'), '2027-01-01');
    assert.deepEqual([raced.written, raced.skipped.map(item => item.reason)], [[], ['Changed since the preview.']]);
    const applied = await applyDocumentUpdates(parent, (await documentUpdates(parent, bundle)).filter(item => ['replace', 'append', 'conflict'].includes(item.action)), '2027-01-01');
    assert.deepEqual([...applied.written].sort(), ['AGENTS.md', 'README.md']);
    assert.equal(await read(parent, 'GETTING_STARTED.md'), edited);
    assert.match(await read(parent, 'AGENTS.md'), /^hand written rules[\s\S]*AL_STANDARD\.md/);
    assert.match(await read(parent, UPDATE_LOG), /(aktualisiert|updated): `README.md`/i);
    assert.ok(planDocumentUpdates);

    // The command itself: an already recorded project asks no questions and adds only what is missing.
    const messages = [];
    const dialog = vscode.window.showOpenDialog;
    vscode.window.showOpenDialog = async () => [app];
    // The readiness check above left the real cockpit tab open; the driver needs a fresh panel.
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    const ui = cockpit.install();
    const showError = vscode.window.showErrorMessage;
    vscode.window.showErrorMessage = async message => { messages.push(message); };
    await io.delete(at(parent, 'docs/QUALITY.md'), { useTrash: false });
    try {
      // A recorded project opens at the preview: no questions, only what is missing.
      const pending = vscode.commands.executeCommand('alAgentura.completeProject');
      const preview = await ui.waitId('setup-preview').catch(error => { throw new Error(`${error.message} ${JSON.stringify(messages)}`); });
      assert.ok(JSON.stringify(preview.blocks).includes('docs/QUALITY.md'), 'the tree lists the missing file');
      assert.equal(await exists(parent, 'docs/QUALITY.md'), false, 'the preview writes nothing');
      await ui.act('next');
      await ui.waitId('setup-run');
      await ui.act('apply');
      await ui.waitId('setup-done');
      const completed = await pending;
      assert.equal(completed?.status, 'applied', JSON.stringify({ completed, messages }));
      // TODO.md was removed by the update section above; both missing files come back, nothing else.
      assert.deepEqual([...completed.createdPaths].sort(), ['TODO.md', 'docs/QUALITY.md']);
      ui.close();
      vscode.window.showOpenDialog = async () => [base];
      vscode.window.showWarningMessage = async message => { messages.push(message); };
      assert.equal(await vscode.commands.executeCommand('alAgentura.completeProject'), undefined);
      assert.match(messages.at(-1), /Keine app.json|No app.json|no readable app.json/);
    } finally { ui.restore(); vscode.window.showErrorMessage = showError; vscode.window.showOpenDialog = dialog; }
    // Own AL code: starters arrive as inert templates, never as AL sources.
    const legacy = vscode.Uri.joinPath(base, 'Own', 'Own');
    await io.createDirectory(vscode.Uri.joinPath(legacy, 'src'));
    await io.writeFile(at(legacy, 'app.json'), Buffer.from(microsoft['app.json']));
    await io.writeFile(at(legacy, 'src/Mine.al'), Buffer.from('codeunit 50100 Mine { }\n'));
    const own = await prepareCompletion(legacy, wanted, bundle);
    const sources = own.operations.filter(item => item.action === 'create' && /\.al(\.template)?$/.test(item.relativePath));
    assert.ok(sources.length && sources.every(item => item.relativePath.endsWith('.al.template')), JSON.stringify(sources.map(item => item.relativePath)));
    assert.equal(untitled(), documentsBefore);
    console.log('AL completion host suite passed (tool files during preview, cancel, idempotence, no nesting, own code, updates).');
  } finally {
    vscode.window.showInformationMessage = original.info;
    vscode.window.showWarningMessage = original.warning;
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await io.delete(base, { recursive: true, useTrash: false });
  }
};
