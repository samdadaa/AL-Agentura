// "Projekt ergänzen" opened on the project folder, with the app in a subfolder (layout after a completion with test app).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const driver = require('./cockpit-driver.cjs');

exports.run = async function () {
  const dir = path.join(fs.realpathSync(os.tmpdir()), `al-subfolder-${randomUUID()}`);
  const app = JSON.stringify({ id: '11111111-2222-4333-8444-555555555555', name: 'App', publisher: 'P', version: '1.0.0.0', runtime: '13.0', idRanges: [{ from: 50100, to: 50149 }] });
  fs.mkdirSync(path.join(dir, 'App'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'App', 'app.json'), app);
  const dialog = vscode.window.showOpenDialog, warn = vscode.window.showWarningMessage;
  const warnings = [];
  vscode.window.showOpenDialog = async () => [vscode.Uri.file(dir)];
  vscode.window.showWarningMessage = async message => { warnings.push(message); };
  const cockpit = driver.install();
  const open = async label => {
    void vscode.commands.executeCommand('alAgentura.completeProject');
    await cockpit.waitFor(page => page.id.startsWith('setup'), label);
    assert.deepEqual(warnings, []);
    cockpit.close();
  };
  try {
    // Only the subfolder holds an app.json.
    await open('one app below');
    // With a second app.json beside it, the recorded specification says which one is the app.
    fs.mkdirSync(path.join(dir, 'Test'));
    fs.writeFileSync(path.join(dir, 'Test', 'app.json'), app.replace('"App"', '"App Test"'));
    const spec = { schemaVersion: 1, name: 'App', description: '', layout: 'modular', objectTypes: [], modules: [],
      apps: [{ id: 'app', name: 'App', path: 'App', role: 'app', dependsOn: [] }, { id: 'test', name: 'App Test', path: 'Test', role: 'test', dependsOn: ['app'] }],
      features: ['test-app'], recommended: [], folders: [], unknowns: [], goal: '', processes: [], interfaces: [], decisions: [], standards: [] };
    fs.writeFileSync(path.join(dir, 'al-agentura.json'), JSON.stringify(spec));
    await open('recorded app');
    await open('recorded app again');
    console.log('Projekt ergänzen from the project folder passed.');
  } finally {
    cockpit.close();
    cockpit.restore();
    vscode.window.showOpenDialog = dialog;
    vscode.window.showWarningMessage = warn;
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
