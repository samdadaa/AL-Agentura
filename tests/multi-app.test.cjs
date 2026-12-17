const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { diskVscode, withVscode, uriPath } = require('./helpers/diskVscode.cjs');

const repo = path.resolve(__dirname, '..');
function tree(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al multi ')));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return root;
}
const app = (id, name, dependencies = []) => ({ id, name, publisher: 'P', version: '1.0.0.0', application: '28.0.0.0', dependencies: dependencies.map(item => ({ id: item })) });
const spec = paths => ({ schemaVersion: 1, name: 'P', layout: 'modular', modules: [], apps: paths.map((value, index) => ({ id: `a${index}`, name: value, path: value, role: value === 'Test' ? 'test' : 'app' })) });
const gates = { schemaVersion: 1, allowedExecutables: [], gates: [{ id: 'secrets', type: 'builtin', check: 'secrets', required: true }] };
const ticket = (status, body = '- [ ] Feld in der Debitorenliste ergänzen', title = 'Aufgabe') => `# Tickets\n\n## T-001 — ${title}\n**Status:** ${status}\n\n${body}\n`;
const codeunit = name => `codeunit 50100 "${name}"\n{\n}\n`;

/** Both ways a package is made: the panel flow (copied to the clipboard) and the hand-over to an agent. */
async function packages(folders, opened, loaded = []) {
  const stub = diskVscode(folders);
  stub.vscode.window.picked = stub.vscode.workspace.workspaceFolders.find(folder => folder.uri.path === uriPath(opened));
  const [context] = withVscode(stub.vscode, [path.join(repo, 'out/commands/context.js')]);
  const data = new Map();
  const state = { get: key => data.get(key), update: async (key, value) => { data.set(key, value); } };
  let flow;
  const cockpit = { open: make => { flow = make({ refresh() { }, close() { } }); return flow; } };
  context.registerContextCommand(stub.uri(repo), state, { info() { }, warn() { }, error: message => assert.fail(message) }, cockpit);
  await stub.vscode.commands.registered[context.CONTEXT_COMMAND]();
  await flow.onEvent({ type: 'set', id: 'tickets', value: ['T-001'] });
  await flow.onEvent({ type: 'action', id: 'next' });
  await flow.onEvent({ type: 'action', id: 'create' });
  await flow.onEvent({ type: 'action', id: 'copy-package' });
  const agent = await context.agentPackage(stub.uri(repo), stub.uri(opened), 'TODO.md', ['T-001'], state, loaded);
  return { manual: stub.clipboard.at(-1), agent };
}

const project = extra => tree({
  'al-agentura.json': spec(['App', 'Test']), 'AGENTS.md': 'Gemeinsame Regeln', 'TODO.md': '# Tickets\n\n## P-1 — Projekt\n',
  'docs/engineering/AL_STANDARD.md': '# Kern', 'docs/CONVENTIONS.md': 'Projektkonvention',
  'harness/harness.config.json': gates, 'harness/run.mjs': '// runner',
  'App/app.json': app('11111111-0000-0000-0000-000000000000', 'App'), 'App/TODO.md': ticket('Open'), 'App/src/Mine.al': codeunit('Debitorenliste Mine'),
  'Test/app.json': app('22222222-0000-0000-0000-000000000000', 'App Test', ['11111111-0000-0000-0000-000000000000']), 'Test/src/MineTest.al': codeunit('Debitor Mine Test'), ...extra
});

test('An app folder with its own tickets inherits the shared rules and harness of the declared project', async () => {
  const root = project();
  const { manual, agent } = await packages([`${root}/App`, `${root}/Test`, root], `${root}/App`);
  for (const text of [manual, agent.text]) {
    assert.doesNotMatch(text, /Fehlend\/unbekannt/);
    for (const file of ['- AGENTS.md', '- docs/engineering/AL_STANDARD.md', '- docs/CONVENTIONS.md']) assert.ok(text.includes(file), file);
    assert.match(text, /relativ zum Projektstamm[^\n]*gewählter Ordner: `App\/`/);
    assert.match(text, /Harness liegt im Projektstamm[\s\S]*node harness\/run\.mjs/);
    assert.ok(!text.includes(root) && !text.includes(uriPath(root)), 'no absolute local path');
  }
  assert.equal(agent.ticketFile, 'App/TODO.md');
});

test('App instructions apply in addition; unrelated apps and sibling customers stay out', async () => {
  const root = project({ 'App/AGENTS.md': 'App-Regel', 'App/docs/CONVENTIONS.md': 'App-Konvention',
    'al-agentura.json': spec(['App', 'Test', 'Other']), 'Other/app.json': app('33333333-0000-0000-0000-000000000000', 'Other'),
    'Other/src/Theirs.al': codeunit('Debitorenliste Theirs'), 'Other/AGENTS.md': 'fremd' });
  const { manual } = await packages([root, `${root}/App`], `${root}/App`, []);
  assert.ok(manual.includes('- App/AGENTS.md') && manual.includes('- App/docs/CONVENTIONS.md'));
  assert.match(manual, /näher an der App liegende Regel/);
  assert.match(manual, /App\/src\/Mine\.al/);
  assert.doesNotMatch(manual, /Theirs|Other\//);
});

test('Without a declaration, repository or opened parent nothing above the chosen folder is used', async () => {
  const parent = tree({ 'AGENTS.md': 'fremd', 'docs/CONVENTIONS.md': 'fremd', 'harness/harness.config.json': gates, 'harness/run.mjs': '//',
    'A/app.json': app('11111111-0000-0000-0000-000000000000', 'A'), 'A/TODO.md': ticket('Open'), 'B/AGENTS.md': 'B', 'B/app.json': app('2', 'B') });
  const { manual } = await packages([`${parent}/A`, `${parent}/B`], `${parent}/A`);
  assert.doesNotMatch(manual, /Projektstamm|Harness liegt|Vor der ersten Änderung lesen/);
  assert.match(manual, /Fehlend\/unbekannt:\n- AGENTS\.md/);
  assert.match(manual, /Kein anwendbares Harness/);
  assert.doesNotMatch(manual, /führe die Pflichtgates aus/i);
});

test('A repository root passes its instructions on to a project below it, not its neighbours', async () => {
  const root = tree({ '.git/HEAD': 'ref', 'AGENTS.md': 'Teamregel', 'Kunde/AGENTS.md': 'Kundenregel', 'Kunde/docs/CONVENTIONS.md': 'K',
    'Kunde/app/app.json': app('11111111-0000-0000-0000-000000000000', 'app'), 'Kunde/app/TODO.md': ticket('Open'),
    'Nachbar/docs/CONVENTIONS.md': 'N', 'Nachbar/AGENTS.md': 'N' });
  const { manual } = await packages([`${root}/Kunde/app`], `${root}/Kunde/app`);
  assert.ok(manual.includes('- ../AGENTS.md') && manual.includes('- AGENTS.md') && manual.includes('- docs/CONVENTIONS.md'));
  assert.doesNotMatch(manual, /Nachbar/);
});

test('An app with its own harness uses that one', async () => {
  const root = project({ 'App/harness/harness.config.json': gates, 'App/harness/run.mjs': '//' });
  const { manual } = await packages([`${root}/App`], `${root}/App`);
  assert.match(manual, /Harness liegt in `App\/`/);
});

test('The task follows the ticket status', async () => {
  for (const [status, expected] of [['Open', /setze die Anforderungen um/], ['In Progress', /offenen Anforderungen fort/], ['Blocked', /zuerst die Blockade prüfen/],
    ['In Review', /nicht erneut implementieren/], ['Done', /ohne ausdrücklichen Auftrag nichts/]]) {
    const root = project({ 'App/TODO.md': ticket(status) });
    const { manual, agent } = await packages([`${root}/App`], `${root}/App`);
    for (const text of [manual, agent.text]) assert.match(text, expected, status);
    assert.equal(/Führe die Pflichtgates aus/.test(manual), !['In Review', 'Done'].includes(status), status);
  }
});

test('Earlier evidence widens nothing; named dependencies are listed without inventing objects', async () => {
  const history = ticket('In Review', '- [x] Ticket abhaken\n\n### Umsetzung und Prüfnachweis (17.12.2026)\n- UI-Mock-Tests und Bridge geprüft, `CustomerListExt` ohne Affix.\n\n### Abhängigkeiten\nSales-Post Codeunit, Dimension Management, General Ledger', 'testticket');
  const root = project({ 'App/TODO.md': history, 'App/src/HelloWorld.al': 'pageextension 50101 CustomerListExt extends "Customer List"\n{\n}\n',
    'App/src/UI.al': 'controladdin "X UI"\n{\n    Scripts = \'src/ui.js\';\n}\n', 'App/src/ui.js': '//', 'docs/engineering/CONTROLADDIN_STANDARD.md': '# CA' });
  const { manual } = await packages([`${root}/App`], `${root}/App`);
  const scope = manual.slice(manual.indexOf('## Einstiegspunkte'), manual.indexOf('## Prüfungen'));
  assert.doesNotMatch(scope, /HelloWorld|ui\.js/);
  assert.doesNotMatch(manual, /CONTROLADDIN_STANDARD/);
  assert.match(manual, /früherer Stand, kein zusätzlicher Auftrag/);
  assert.match(manual, /Abhängigkeit genannt, keinem Symbol zugeordnet[^\n]*: Sales-Post Codeunit, Dimension Management, General Ledger\./);
  assert.doesNotMatch(manual, /In den Symbolen bestätigt|OnAfter/);
});

test('A ticket file of an app narrows the project even when the project root was chosen', () => {
  const { appFolderOf, relatedApps, scopeIndex } = require('../out/core/context/scope');
  const entry = (folder, id, dependencies = []) => ({ path: folder, source: 'x', metadata: { id, dependencies: dependencies.map(value => ({ id: value })) } });
  const apps = [entry('Lib', 'l'), entry('Sales', 's', ['l']), entry('SalesTest', 't', ['s']), entry('Rental', 'r', ['l'])];
  assert.equal(appFolderOf(apps, 'Sales/TODO.md', ''), 'Sales');
  assert.equal(appFolderOf(apps, 'TODO.md', ''), '');
  assert.deepEqual([...relatedApps(apps, 'Sales')].sort(), ['Lib', 'Sales', 'SalesTest']);
  assert.deepEqual([...relatedApps(apps, 'Rental')].sort(), ['Lib', 'Rental']);
  const index = { apps, objects: apps.map(app => ({ file: `${app.path}/a.al` })), addIns: [], modules: [], tests: ['Rental/t.al'], harness: [], documentation: [], issues: [] };
  assert.deepEqual(scopeIndex(index, 'Sales').objects.map(item => item.file), ['Lib/a.al', 'Sales/a.al', 'SalesTest/a.al']);
  assert.equal(scopeIndex(index, '').objects.length, 4);
});

test('Independent customer projects in one window never share context', async () => {
  const one = project({ 'AGENTS.md': 'Kunde Eins' }), two = project({ 'AGENTS.md': 'Kunde Zwei', 'App/src/Zwei.al': codeunit('Debitorenliste Zwei'), 'docs/PROJECT.md': 'Zwei' });
  const { manual } = await packages([`${one}/App`, one, `${two}/App`, two], `${one}/App`);
  assert.doesNotMatch(manual, /Zwei|docs\/PROJECT\.md/);
});

test('Hand-over wording never asks to build a finished ticket again', () => {
  const { handoffPrompt } = require('../out/core/context/handoff');
  const { workingRules } = require('../out/core/agents/dispatch');
  assert.match(handoffPrompt('T-1', 'App/TODO.md', '**Status:** In Review'), /nicht erneut implementieren/);
  assert.match(handoffPrompt('T-1', 'TODO.md', 'Status: offen'), /führe die passenden Gates aus/);
  assert.match(workingRules(false, 'TODO.md', [], { finished: true }), /nicht zurücksetzen/);
  assert.doesNotMatch(workingRules(false, 'TODO.md', [], { finished: true }), /beim Beginn/);
});
