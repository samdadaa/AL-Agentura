const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const cockpit = require('./cockpit-driver.cjs');

exports.run = async function () {
  const io = vscode.workspace.fs;
  const base = vscode.Uri.joinPath(vscode.Uri.file(fs.realpathSync(os.tmpdir())), `al-v2-${randomUUID()}`);
  const root = vscode.Uri.joinPath(base, 'Legacy');
  await io.createDirectory(root);
  const at = path => vscode.Uri.joinPath(root, ...path.split('/'));
  const write = async (path, text) => { await io.createDirectory(vscode.Uri.joinPath(at(path), '..')); await io.writeFile(at(path), Buffer.from(text)); };
  const read = async path => Buffer.from(await io.readFile(at(path))).toString('utf8');
  const original = { pick: vscode.window.showQuickPick, input: vscode.window.showInputBox, info: vscode.window.showInformationMessage,
    warning: vscode.window.showWarningMessage, dialog: vscode.window.showOpenDialog, folder: vscode.window.showWorkspaceFolderPick };
  const before = { 'app.json': '{"id":"44444444-4444-4444-8444-444444444444","name":"Legacy","publisher":"Fixture","version":"1.0.0.0","runtime":"13.0","idRanges":[{"from":50000,"to":50099}]}',
    'src/My Own Folder/A.al': 'codeunit 50000 A { }\n', 'AGENTS.md': 'hand written rules\n', 'TODO.md': '## T-001 — Export\n\nAL only.\n\n## T-002 — Import\n\nAL only.\n' };
  const messages = [], warnings = [];
  const untitled = () => vscode.workspace.textDocuments.filter(d => d.isUntitled || d.isDirty).length;
  const documentsBefore = untitled();
  try {
    for (const [path, text] of Object.entries(before)) await write(path, text);
    // Commands resolve the root through the folder dialog because the test host has no workspace.
    vscode.window.showOpenDialog = async () => [root];
    // The flows are driven through the cockpit panel; a picker or input box would be a regression to popup chains.
    vscode.window.showInputBox = async () => { throw new Error('Unerwartete Eingabeaufforderung'); };
    vscode.window.showInformationMessage = async message => { messages.push(message); return undefined; };
    vscode.window.showWarningMessage = async (message, options, ...items) => { warnings.push({ message, detail: options?.detail }); return undefined; };
    vscode.window.showQuickPick = async () => { throw new Error('Unerwarteter Quick Pick'); };

    const ui = cockpit.install();
    const errors = [], showError = vscode.window.showErrorMessage;
    vscode.window.showErrorMessage = async message => { errors.push(message); };
    try {
      // Improve: finding → selection → preview → run, driven through the panel like a user would.
      let pending = vscode.commands.executeCommand('alAgentura.improveProject');
      await ui.waitId('improve-findings');
      await ui.act('next');
      await ui.waitId('improve-select');
      await ui.set('features', ['harness']);
      await ui.set('adapters', ['claude']);
      await ui.act('next');
      const preview = await ui.waitId('improve-preview');
      assert.ok(JSON.stringify(preview.blocks).includes('harness'), 'the preview tree lists the harness');
      for (const [path, text] of Object.entries(before)) assert.equal(await read(path), text, `${path} untouched by the preview`);
      assert.equal(await io.stat(at('harness/run.mjs')).then(() => true, () => false), false, 'nothing is written before the confirmed run');
      await ui.act('next');
      await ui.waitId('improve-run');
      await ui.act('apply');
      const done = await ui.waitId('improve-done');
      assert.match(JSON.stringify(done), /Ergänzung abgeschlossen|Completion finished/);
      const result = await pending;
      assert.equal(result.status, 'applied', JSON.stringify({ result, warnings }));
      for (const [path, text] of Object.entries(before)) assert.equal(await read(path), text, `${path} stays byte-identical`);
      assert.equal(await read('CLAUDE.md'), '@AGENTS.md\n');
      assert.ok(await io.stat(at('harness/run.mjs')));
      // Second application: nothing to add, so the run action is disabled and closing leaves everything as it is.
      pending = vscode.commands.executeCommand('alAgentura.improveProject');
      await ui.waitId('improve-findings');
      await ui.act('next');
      await ui.set('features', ['harness']);
      await ui.set('adapters', []);
      await ui.act('next');
      await ui.waitId('improve-preview');
      await ui.act('next');
      const second = await ui.waitId('improve-run');
      assert.equal(second.actions.find(item => item.id === 'apply').disabled, true, 'second application is idempotent');
      ui.close();
      assert.equal(await pending, undefined);

      // Context package for one ticket, then for several.
      await vscode.commands.executeCommand('alAgentura.createContextPackage');
      await ui.waitId('context-tickets');
      await ui.set('tickets', ['T-001']);
      await ui.act('next');
      await ui.waitId('context-modules');
      await ui.act('create');
      await ui.waitId('context-result');
      await ui.act('copy-prompt');
      assert.match(await vscode.env.clipboard.readText(), /ausschließlich Ticket T-001|exclusively on ticket T-001/);
      await ui.act('restart');
      await ui.waitId('context-tickets');
      await ui.set('tickets', ['T-001', 'T-002']);
      await ui.act('next');
      await ui.act('create');
      await ui.waitId('context-result');
      await ui.act('copy-prompt');
      assert.match(await vscode.env.clipboard.readText(), /(diese Tickets aus|these tickets from) TODO\.md.*T-001, T-002/);
      await vscode.commands.executeCommand('alAgentura.checkContextDrift');
      const drift = await ui.waitId('drift');
      assert.ok(JSON.stringify(drift).includes('T-001'), 'the drift view lists the stored package');

      // Safe harness update: a missing applicability rule is offered, never preselected, and only added on request.
      const configPath = 'harness/harness.config.json';
      const original_config = JSON.parse(await read(configPath));
      const older = JSON.parse(JSON.stringify(original_config));
      const ruled = older.gates.find(gate => gate.appliesTo);
      assert.ok(ruled, 'the generated configuration has applicability rules');
      delete ruled.appliesTo;
      await io.writeFile(at(configPath), new TextEncoder().encode(JSON.stringify(older, null, 2) + '\n'));
      await ui.act('recheck');
      await ui.waitFor(page => page.id === 'drift' && JSON.stringify(page).includes(configPath), 'harness update offered');
      assert.deepEqual(JSON.parse(await read(configPath)), older, 'comparing changes nothing');
      await ui.set('updates', [configPath]);
      await ui.act('update');
      await ui.waitFor(page => page.id === 'drift' && JSON.stringify(page).includes('UPDATES.md'), 'harness update written');
      assert.deepEqual(JSON.parse(await read(configPath)), original_config, 'only the missing rule is added');

      // Quality gates: the confirmation lists the project commands; closing runs nothing.
      let gates = vscode.commands.executeCommand('alAgentura.runQualityGates');
      const confirm = await ui.waitId('gates');
      assert.ok(confirm.actions.some(item => item.id === 'run'));
      assert.match(JSON.stringify(confirm.blocks), /dotnet/);
      ui.close();
      assert.equal(await gates, undefined);
      assert.equal(await io.stat(at('harness/evidence/latest.json')).then(() => true, () => false), false, 'a declined confirmation writes no evidence');
      // Real run with the bundled runner inside the extension host.
      gates = vscode.commands.executeCommand('alAgentura.runQualityGates');
      await ui.waitId('gates');
      await ui.act('run-evidence');
      await ui.waitId('gates-result');
      const report = await gates;
      const byId = Object.fromEntries(report.results.map(item => [item.id, item.status]));
      assert.equal(byId['app-json'], 'pass', JSON.stringify(report.results));
      assert.equal(byId['al-build-app'], 'blocked');
      // The hand-written AGENTS.md does not lead to the AL rules yet; the gate says so instead of passing.
      assert.deepEqual(report.results.filter(item => item.status === 'fail').map(item => [item.id, item.file]), [['guidelines', 'AGENTS.md']]);
      assert.equal(report.status, 'fail');
      assert.ok(await io.stat(at('harness/evidence/latest.json')));
      ui.close();
    } finally { ui.restore(); vscode.window.showErrorMessage = showError; }

    await vscode.commands.executeCommand('alAgentura.start');
    await measureLargeProject(base);
    assert.equal(untitled(), documentsBefore, 'no V2 command leaves untitled or dirty documents');
    console.log('V2 commands host suite passed (improve, idempotence, context, drift, gates, start) through the cockpit panel.');
  } finally {
    vscode.window.showQuickPick = original.pick; vscode.window.showInputBox = original.input; vscode.window.showInformationMessage = original.info;
    vscode.window.showWarningMessage = original.warning; vscode.window.showOpenDialog = original.dialog;
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await io.delete(base, { recursive: true, useTrash: false });
  }
};

/** V2-072: 10,000 entries read through the real VS Code file system, plus cancellation. */
async function measureLargeProject(base) {
  const path = require('node:path');
  const { indexProject } = require('../../out/analysis/indexProject');
  const { loadBundledTemplates } = require('../../out/templates/bundled');
  const extension = vscode.extensions.getExtension(`${require('../../package.json').publisher}.al-agentura`);
  const bundle = await loadBundledTemplates(extension.extensionUri);
  const root = vscode.Uri.joinPath(base, 'Large');
  let id = 50000;
  for (let module = 0; module < 100; module++) {
    const folder = path.join(root.fsPath, 'src', `M${module}`);
    fs.mkdirSync(folder, { recursive: true });
    for (let file = 0; file < 98; file++) fs.writeFileSync(path.join(folder, `F${file}.al`), `codeunit ${id++} "C ${id}" { }\n`);
  }
  const times = [];
  let result;
  for (let run = 0; run < 4; run++) {
    const start = Date.now();
    result = await indexProject(root, bundle);
    times.push(Date.now() - start);
  }
  assert.equal(result.index.objects.length, 9800);
  assert.equal(result.index.complete, true);
  const limited = await indexProject(root, bundle, undefined, { maxEntries: 500 });
  assert.equal(limited.index.complete, false, 'a scan limit is reported, not hidden');
  const source = new vscode.CancellationTokenSource();
  const pending = indexProject(root, bundle, source.token);
  setTimeout(() => source.cancel(), 20);
  await assert.rejects(pending, error => error instanceof vscode.CancellationError);
  const sorted = times.slice(1).sort((a, b) => a - b);
  fs.mkdirSync(path.join(__dirname, '../../artifacts/quality'), { recursive: true });
  const line = { entries: 9901, firstMs: times[0], medianMs: sorted[1], maxMs: sorted[2], vscode: vscode.version, platform: `${os.platform()} ${os.arch()}` };
  if (!process.env.AL_EXPECT_INSTALLED) fs.writeFileSync(path.join(__dirname, '../../artifacts/quality/large-project.json'), JSON.stringify(line, null, 2));
  console.log('V2-072 large project: ' + JSON.stringify(line));
}
