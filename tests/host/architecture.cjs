const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const driver = require('./preview-driver.cjs');

exports.run = async function () {
  const io = vscode.workspace.fs;
  const base = vscode.Uri.joinPath(vscode.Uri.file(fs.realpathSync(os.tmpdir())), `al-arch-${randomUUID()}`);
  await io.createDirectory(base);
  const original = { dialog: vscode.window.showOpenDialog, input: vscode.window.showInputBox, pick: vscode.window.showQuickPick,
    info: vscode.window.showInformationMessage, error: vscode.window.showErrorMessage, editor: vscode.window.showTextDocument };
  const errors = [], drafts = [];
  const read = async (root, file) => Buffer.from(await io.readFile(vscode.Uri.joinPath(root, file))).toString('utf8');
  async function flow(name, config) {
    const parent = vscode.Uri.joinPath(base, `${name}-parent`); await io.createDirectory(parent);
    const hub = [...config.hub];
    const modules = [...(config.moduleMenu ?? [])];
    const inputs = { 'Neues AL-Projekt: Name': name, 'Architektur: Projektbeschreibung': config.description ?? '', 'Neue Module': 'Billing, Shared' };
    vscode.window.showOpenDialog = async spec => [spec.canSelectFolders ? parent : config.source];
    vscode.window.showInputBox = async spec => inputs[spec.title];
    vscode.window.showQuickPick = async (items, spec) => {
      if (spec.title.endsWith('Profil')) return items.find(item => item.profile === config.profile);
      if (spec.title === 'Architektur: Fähigkeiten') return items.filter(item => config.features.includes(item.feature));
      if (spec.title === 'Architektur: Module') return items.find(item => item.id === modules.shift());
      if (spec.title === `Architektur: ${name}`) { const next = hub.shift(); return next && items.find(item => item.id === next); }
      if (spec.title === 'Architektur: nicht abgeschlossener Entwurf') { drafts.push(name); return items.find(item => item.resume === config.resume); }
      throw new Error(`Unexpected quick pick ${spec.title}`);
    };
    const choices = [...config.preview];
    const start = driver.previews.length;
    const restore = driver.install(() => choices.shift());
    let result;
    try { result = await vscode.commands.executeCommand('alAgentura.createProject'); }
    finally { restore(); }
    return { result, parent, root: vscode.Uri.joinPath(parent, name), previews: driver.previews.slice(start) };
  }
  try {
    vscode.window.showInformationMessage = async () => 'Später';
    vscode.window.showErrorMessage = async message => { errors.push(message); };
    vscode.window.showTextDocument = async () => ({});
    // Preview "back" returns to the hub with all inputs; second preview is confirmed.
    const custom = await flow('Custom', { profile: 'architecture', description: 'Dashboard', features: ['controladdin', 'harness'],
      hub: ['modules', 'preview', 'preview'], moduleMenu: ['+', '<'], preview: ['cancel', 'confirm'] });
    assert.equal(custom.result?.status, 'created', JSON.stringify({ result: custom.result, errors }));
    assert.equal(custom.previews.length, 2);
    assert.deepEqual(custom.previews[0].data.nodes, custom.previews[1].data.nodes);
    const spec = JSON.parse(await read(custom.root, 'al-agentura.json'));
    assert.deepEqual(spec.modules.map(module => module.name), ['Billing', 'Shared']);
    assert.match(await read(custom.root, 'AGENTS.md'), /CONTROLADDIN_STANDARD/);
    await assert.rejects(() => io.stat(vscode.Uri.joinPath(custom.root, 'app.json')));

    const cancelled = await flow('Aborted', { profile: 'architecture', features: [], hub: [undefined], preview: [] });
    assert.equal(cancelled.result, undefined);
    assert.deepEqual(await io.readDirectory(cancelled.parent), []);

    // A hub left with Escape can be continued under a newly entered name.
    await flow('Halfway', { profile: 'architecture', resume: false, description: 'Remembered goal', features: [], moduleMenu: ['+', '<'], hub: ['modules', undefined], preview: [] });
    const resumed = await flow('Resumed', { profile: 'architecture', resume: true, features: [], hub: ['preview'], preview: ['confirm'] });
    assert.equal(resumed.result?.status, 'created', JSON.stringify({ result: resumed.result, errors }));
    assert.ok(drafts.includes('Resumed'));
    const restored = JSON.parse(await read(resumed.root, 'al-agentura.json'));
    assert.deepEqual([restored.name, restored.description, restored.modules.map(module => module.name)], ['Resumed', 'Remembered goal', ['Billing', 'Shared']]);
    const offered = drafts.length;
    await flow('Fresh', { profile: 'architecture', features: [], hub: [undefined], preview: [] });
    assert.equal(drafts.length, offered, 'a finished project leaves no draft behind');

    const source = vscode.Uri.joinPath(base, 'spec.json');
    await io.writeFile(source, Buffer.from(JSON.stringify({ schemaVersion: 1, name: 'Other', layout: 'modular', modules: [{ name: 'Sales' }] })));
    const imported = await flow('Imported', { profile: 'import', source, features: [], hub: ['preview'], preview: ['confirm'] });
    assert.equal(imported.result?.status, 'created', JSON.stringify({ result: imported.result, errors }));
    assert.equal(JSON.parse(await read(imported.root, 'al-agentura.json')).name, 'Imported');
    assert.ok(await io.stat(vscode.Uri.joinPath(imported.root, 'src/Sales')));

    await io.writeFile(source, Buffer.from('{"schemaVersion":99,"name":"X"}'));
    const before = errors.length;
    const rejected = await flow('Rejected', { profile: 'import', source, features: [], hub: [], preview: [] });
    assert.equal(rejected.result, undefined);
    assert.equal(errors.length, before + 1);
    assert.deepEqual(await io.readDirectory(rejected.parent), []);
    console.log('V2-010..013: architecture wizard host suite passed (hub, back from preview, import, rejection, cancel).');
  } finally {
    vscode.window.showOpenDialog = original.dialog; vscode.window.showInputBox = original.input; vscode.window.showQuickPick = original.pick;
    vscode.window.showInformationMessage = original.info; vscode.window.showErrorMessage = original.error; vscode.window.showTextDocument = original.editor;
    await io.delete(base, { recursive: true, useTrash: false });
  }
};
