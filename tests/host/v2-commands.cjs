const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const driver = require('./preview-driver.cjs');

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
    'src/My Own Folder/A.al': 'codeunit 50000 A { }\n', 'AGENTS.md': 'hand written rules\n', 'TODO.md': '## T-001 — Export\n\nAL only.\n' };
  const messages = [], warnings = [];
  const untitled = () => vscode.workspace.textDocuments.filter(d => d.isUntitled || d.isDirty).length;
  const documentsBefore = untitled();
  let answers = {};
  try {
    for (const [path, text] of Object.entries(before)) await write(path, text);
    // Commands resolve the root through the folder dialog because the test host has no workspace.
    vscode.window.showOpenDialog = async () => [root];
    vscode.window.showInputBox = async () => '';
    vscode.window.showInformationMessage = async message => { messages.push(message); return undefined; };
    vscode.window.showWarningMessage = async (message, options, ...items) => { warnings.push({ message, detail: options?.detail }); return answers.warning?.(items); };
    vscode.window.showQuickPick = async (items, spec) => answers.pick(items, spec);

    answers.pick = items => items.filter(item => ['harness'].includes(item.feature) || item.adapter === 'claude');
    const restore = driver.install(() => 'confirm');
    let result;
    try { result = await vscode.commands.executeCommand('alAgentura.improveProject'); }
    finally { restore(); }
    assert.equal(result.status, 'applied', JSON.stringify({ result, warnings }));
    for (const [path, text] of Object.entries(before)) assert.equal(await read(path), text, `${path} stays byte-identical`);
    assert.equal(await read('CLAUDE.md'), '@AGENTS.md\n');
    assert.ok(await io.stat(at('harness/run.mjs')));
    const restoreAgain = driver.install(() => 'confirm');
    try {
      answers.pick = items => items.filter(item => item.feature === 'harness');
      const second = await vscode.commands.executeCommand('alAgentura.improveProject');
      assert.equal(second?.createdPaths.length ?? 0, 0, 'second application is idempotent');
    } finally { restoreAgain(); }

    answers.pick = (items, spec) => (spec.title === 'Kontextpaket: genau ein Ticket wählen' ? items[0] : spec.title === 'Kontext übergeben' ? items[1] : []);
    await vscode.commands.executeCommand('alAgentura.createContextPackage');
    assert.match(await vscode.env.clipboard.readText(), /ausschließlich Ticket T-001/);
    await vscode.commands.executeCommand('alAgentura.checkContextDrift');

    // Declined confirmation runs nothing.
    answers.warning = () => undefined;
    assert.equal(await vscode.commands.executeCommand('alAgentura.runQualityGates'), undefined);
    assert.match(warnings.at(-1).detail, /dotnet/);
    // Real run with the bundled runner inside the extension host.
    answers.warning = items => items[1];
    answers.pick = () => undefined;
    const report = await vscode.commands.executeCommand('alAgentura.runQualityGates');
    const byId = Object.fromEntries(report.results.map(item => [item.id, item.status]));
    assert.equal(byId['app-json'], 'pass', JSON.stringify(report.results));
    assert.equal(byId['al-build-app'], 'blocked');
    // The hand-written AGENTS.md does not lead to the AL rules yet; the gate says so instead of passing.
    assert.deepEqual(report.results.filter(item => item.status === 'fail').map(item => [item.id, item.file]), [['guidelines', 'AGENTS.md']]);
    assert.equal(report.status, 'fail');
    assert.ok(await io.stat(at('harness/evidence/latest.json')));

    const spec = vscode.Uri.joinPath(base, 'spec.json');
    await io.writeFile(spec, Buffer.from('{"schemaVersion":1,"name":"Look Only"}'));
    vscode.window.showOpenDialog = async () => [spec];
    const start = driver.previews.length;
    const restoreLook = driver.install(() => 'close');
    try { await vscode.commands.executeCommand('alAgentura.previewArchitecture'); }
    finally { restoreLook(); }
    assert.doesNotMatch(driver.previews[start].html, /id="confirm"/);

    const usage = vscode.Uri.joinPath(base, 'usage.json');
    await io.writeFile(usage, Buffer.from(JSON.stringify({ format: 'al-agentura-usage', version: 1, source: 'host', records: [
      { id: '1', provider: 'p', model: 'm', from: '2027-01-01', to: '2027-01-02', kind: 'actual', inputTokens: 1 }] })));
    vscode.window.showOpenDialog = async () => [usage];
    answers.pick = items => items.find(item => item.id === 'usage');
    await vscode.commands.executeCommand('alAgentura.finops');
    answers.pick = items => items.find(item => item.id === 'delete');
    answers.warning = () => 'Löschen';
    await vscode.commands.executeCommand('alAgentura.finops');

    answers.pick = () => undefined;
    await vscode.commands.executeCommand('alAgentura.start');
    await measureLargeProject(base);
    assert.equal(untitled(), documentsBefore, 'no V2 command leaves untitled or dirty documents');
    console.log('V2 commands host suite passed (improve, idempotence, context, drift, gates, preview, finops, start).');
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
