// Regressions from the second SalesGuard run (FINAL-000 to FINAL-005).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setLanguage } = require('../out/core/locale');
const { composeArchitecture, templateSegments, TEMPLATE_FILES } = require('../out/core/architecture/generate');
const { validateSpec, FEATURES } = require('../out/core/architecture/spec');
const { projectLanguage } = require('../out/core/projectLanguage');

const resources = path.join(__dirname, '../resources/templates');
const templates = language => ({ version: '1.0', language,
  files: Object.fromEntries(TEMPLATE_FILES.map(id => [id, fs.readFileSync(path.join(resources, ...templateSegments(id, language)), 'utf8')])) });
const spec = () => validateSpec({ schemaVersion: 1, name: 'SalesGuard', layout: 'modular', modules: [{ name: 'Setup' }], features: [...FEATURES], distribution: 'pte' });
const compose = language => composeArchitecture(spec(), templates(language), 'out/\n').files;

test('FINAL-000: documents come out in the project language, whatever VS Code shows', () => {
  for (const [project, other] of [['de', 'en'], ['en', 'de']]) {
    try {
      setLanguage(project);
      const native = compose(project);
      setLanguage(other);
      const foreign = compose(project);
      assert.deepEqual(foreign.map(file => file.path), native.map(file => file.path));
      for (const [index, file] of foreign.entries()) assert.equal(file.content, native[index].content, `${project} project, ${other} VS Code: ${file.path}`);
    } finally { setLanguage('de'); }
  }
});

test('FINAL-000: the recorded choice, then the tickets, then the instructions decide the language', () => {
  const tickets = '## SGD-001 — a\n**Status:** Open\n\n### Anforderungen\n- [ ] a\n';
  const agents = 'Read the file before you change anything. Do not guess and keep the rules for the project.';
  assert.equal(projectLanguage({ spec: '{"language":"en"}', tickets }), 'en');
  assert.equal(projectLanguage({ spec: '{}', tickets, agents }), 'de', 'translated instructions do not flip a German project');
  assert.equal(projectLanguage({ tickets: '# Tickets\n', agents }), 'en');
  assert.equal(projectLanguage({ spec: 'broken', agents: 'x' }), undefined);
});

const { asksForUi, excludesUi, isTicketMaintenance } = require('../out/core/context/intent');
const { buildContextPackage } = require('../out/core/context/package');
const { testDefaults, approvalDefaults } = require('../out/core/tickets/templates');

// Reduced copies of the three SalesGuard tickets as they were handed to the agent.
const SGD011 = { title: 'Einheitliche Erkennung fehlender Verkaufsbeschreibungen', body: ['### Ausgangssituation',
  'Die Buchungsvalidierung erkennt leere Werte. Das Verkaufscockpit berücksichtigt nur leere Feldwerte.', '### Anforderungen',
  '- [ ] Bestehende AL-Datenabfrage des Verkaufscockpits lokalisieren.', '- [ ] Keine JavaScript-, CSS- oder Bridge-Änderungen durchführen.',
  '### Akzeptanzkriterien', '- [ ] Bestehende Kennzahlen und Drilldowns bleiben funktionsfähig.'].join('\n') };
const SGD013 = { title: 'Ticketbearbeitung und Nachweiszuordnung prüfen', body: ['### Ausgangssituation',
  'Dieses Ticket dient ausschließlich der technischen Prüfung des Agentura-Ticketworkflows.', '### Anforderungen',
  '- [ ] Ticketstatus auf „Zur Prüfung“ setzen.', '- [ ] Keinen AL-, JavaScript- oder CSS-Quellcode verändern.',
  '- [ ] Keine Projektdokumentationen oder Konfigurationsdateien verändern.', '### Akzeptanzkriterien',
  '- [ ] Sprache und Datumsformat entsprechen der bestehenden Ticketdatei.'].join('\n') };

test('FINAL-001: ruled out interface parts keep a backend change of an add-in feature free of UI rules', () => {
  assert.equal(asksForUi(SGD011.title, SGD011.body), false);
  assert.equal(excludesUi(SGD011.body), true);
  assert.equal(asksForUi('Cockpit erweitern', '- [ ] Neue Kachel im Cockpit anzeigen.'), true);
  assert.equal(asksForUi('Cockpit', '- [ ] JavaScript anpassen.\n- [ ] Keine CSS-Änderungen.'), true, 'another part is still asked for');
  assert.equal(asksForUi('Cockpit', '- [ ] Codeunit anpassen, ohne die Bridge zu ändern.'), false);
  assert.equal(asksForUi('Cockpit', '- [ ] Kennzahl korrigieren.\n## Nicht-Ziele\n- JavaScript und CSS'), false);
});

const documents = Object.fromEntries(['AGENTS.md', 'docs/engineering/AL_STANDARD.md', 'docs/CONVENTIONS.md', 'docs/engineering/al/UI_TEXT.md',
  'docs/engineering/CONTROLADDIN_STANDARD.md', 'docs/engineering/CONTROLADDIN_BRIDGE.md', 'docs/PROJECT.md', 'docs/ARCHITECTURE.md'].map(file => [file, `# ${file}\n\ncontent of ${file}\n`]));
const index = { apps: [{ path: '' }], objects: [{ type: 'codeunit', id: 50101, name: 'SGD Sales Cockpit Mgt', file: 'src/Analytics/Cockpit.Codeunit.al' }],
  modules: [], tests: [], issues: [], complete: true,
  addIns: [{ name: 'SGD Sales Cockpit', file: 'src/Analytics/Cockpit.ControlAddIn.al', resources: [{ path: 'src/Analytics/Scripts/core.js', exists: true }] }] };
const packaged = ticket => buildContextPackage({ ticket: { id: 'SGD-0', modules: [], ...ticket }, modules: [], documents, index,
  reference: { loaded: [] }, harness: { gates: gatesFor(spec()).gates, adaptive: true }, gaps: ['AL-Symbole fehlen.'],
  sections: { file: 'TODO.md', places: [{ id: 'SGD-0', from: 7, to: 20 }] } });
const { gatesFor } = require('../out/core/quality/gates');

test('FINAL-001: the package of SGD-011 names no add-in rules, scripts or interface gates', () => {
  const { text } = packaged(SGD011);
  assert.doesNotMatch(text, /CONTROLADDIN|core\.js|Manuell Pflicht/);
  assert.match(text, /--since/, 'the harness still decides from the real changes');
});

test('FINAL-002: ticket maintenance gets the ticket, its bounds and nothing about code', () => {
  assert.equal(isTicketMaintenance(SGD013.title, SGD013.body), true);
  assert.equal(isTicketMaintenance(SGD011.title, SGD011.body), false);
  assert.equal(isTicketMaintenance('Ticketstatus im Service', '- [ ] Nur den Ticket-Status in der Codeunit erstellen.'), false);
  const value = packaged(SGD013);
  assert.equal(value.ticketOnly, true);
  assert.deepEqual(value.included, ['AGENTS.md']);
  assert.match(value.text, /Zeile 7 bis 20/);
  assert.doesNotMatch(value.text, /AL_STANDARD|UI_TEXT|CONTROLADDIN|Symbole|Einstiegspunkte|AL-Ordner|Manuell Pflicht|git rev-parse/);
});

test('FINAL-002: new ticket maintenance tickets get matching checklists', () => {
  const facts = { al: true, testApp: true, controlAddIn: true, harness: true, ticketOnly: true };
  const lines = [...testDefaults(facts, 'de'), ...approvalDefaults(true, 'de', true)].join('\n');
  assert.doesNotMatch(lines, /kompiliert|Compiler|ControlAddIn|Architektur|harness/i);
});

const os = require('node:os');
const { execFileSync } = require('node:child_process');
const runner = () => import(require('node:url').pathToFileURL(path.join(resources, 'v2/harness/run.mjs')));

test('FINAL-003: a ticket baseline tells the changes of this ticket from what was uncommitted before', async () => {
  const { run, writeBaseline, readBaseline, changedSince } = await runner();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al baseline ')));
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { stdio: 'pipe' }).toString();
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  put('harness/harness.config.json', JSON.stringify({ schemaVersion: 1, allowedExecutables: [], gates: [
    { id: 'al', type: 'manual', required: true, appliesTo: { paths: '\\.al$' } },
    { id: 'rights', type: 'manual', required: true, appliesTo: { paths: 'permission', content: 'Permissions' } },
    { id: 'secrets', type: 'builtin', check: 'secrets', required: true }] }));
  put('.gitignore', 'harness/evidence/\n');
  put('src/A.al', 'codeunit 1 A { }'); put('src/B.al', 'codeunit 2 B { Permissions = tabledata 1 = r; }'); put('notes.md', 'n');
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base');
  // Uncommitted work of an earlier ticket, as in the SalesGuard run.
  put('src/A.al', 'codeunit 1 A { procedure X() begin end; }'); put('src/B.al', 'codeunit 2 B { Permissions = tabledata 1 = rm; }'); put('src/New.al', 'codeunit 3 C { }');
  const status = async options => Object.fromEntries((await run(root, options)).results.map(result => [result.id, result.status]));
  assert.equal((await status({ sinceBaseline: 'SGD-012' })).al, 'blocked', 'without a baseline every gate applies');
  writeBaseline(root, 'SGD-012');
  put('notes.md', 'documented');
  assert.deepEqual(await status({ sinceBaseline: 'SGD-012' }), { al: 'not_applicable', rights: 'not_applicable', secrets: 'pass' });
  const report = await run(root, { sinceBaseline: 'SGD-012' });
  assert.deepEqual(report.changed, ['notes.md']);
  assert.ok(report.preexisting.includes('src/A.al') && report.preexisting.includes('src/New.al'));
  assert.equal((await status({ since: 'HEAD' })).al, 'blocked', '--since keeps counting everything uncommitted');

  // A second call during the work keeps the first state; --fresh replaces it deliberately.
  assert.equal(writeBaseline(root, 'SGD-012').kept, true);
  assert.deepEqual(changedSince(root, readBaseline(root, 'SGD-012')), ['notes.md']);
  // Removing what a content gate looks for counts, also in a file that was dirty before.
  put('src/B.al', 'codeunit 2 B { }');
  assert.equal((await status({ sinceBaseline: 'SGD-012' })).rights, 'blocked');
  assert.deepEqual((await run(root, { sinceBaseline: 'SGD-012' })).overlapping, ['src/B.al']);
  fs.rmSync(path.join(root, 'src/New.al'));
  assert.ok((await run(root, { sinceBaseline: 'SGD-012' })).changed.includes('src/New.al'), 'deleted files count');
  assert.match(git('status', '--porcelain'), /src\/A\.al/, 'nothing is committed or reset');
  assert.equal(writeBaseline(root, 'SGD-012', { fresh: true }).kept, undefined);
  assert.throws(() => writeBaseline(root, '../x'));
});

test('FINAL-003: what a run does not judge keeps its last known result, and old baselines are removed', async () => {
  const { run, writeBaseline } = await runner();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al known ')));
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  put('harness/harness.config.json', JSON.stringify({ schemaVersion: 1, allowedExecutables: [], gates: [{ id: 'al', type: 'manual', required: true, appliesTo: { paths: '\\.al$' } }] }));
  put('a.md', 'a');
  put('harness/evidence/latest.json', JSON.stringify({ results: [{ id: 'al', status: 'fail' }] }));
  writeBaseline(root, 'A-1'); put('a.md', 'b');
  const [result] = (await run(root, { sinceBaseline: 'A-1' })).results;
  assert.deepEqual([result.status, result.lastKnown], ['not_applicable', 'fail']);
  for (let index = 0; index < 25; index++) writeBaseline(root, `B-${index}`);
  assert.ok(fs.readdirSync(path.join(root, 'harness/evidence')).filter(name => name.startsWith('baseline-')).length <= 20);
});

test('FINAL-003: the package asks for a baseline only when the runner of the project knows it', () => {
  const build = baseline => buildContextPackage({ ticket: { id: 'SGD-9', modules: [], title: 'x', body: '- [ ] y' }, modules: [], documents, index,
    harness: { gates: gatesFor(spec()).gates, adaptive: true, baseline } }).text;
  assert.match(build(true), /--baseline SGD-9[\s\S]*--since-baseline/);
  assert.doesNotMatch(build(false), /baseline/);
});

const { planHarnessUpdates, extendConfig } = require('../out/core/quality/harnessUpdate');

test('FINAL-004: unchanged harness files can be updated, own ones are protected, the configuration is only extended', () => {
  const expected = compose('de');
  const content = file => expected.find(item => item.path === file).content;
  const generated = JSON.parse(content('harness/harness.config.json'));
  // As in SalesGuard: one gate has no rule yet, a project test is registered and an own gate exists.
  const own = { ...generated, gates: [...generated.gates.map(gate => {
    if (gate.id === 'js-syntax') { const { appliesTo, ...older } = gate; return older; }
    return gate.id === 'ui-mock' ? { ...gate, command: [...gate.command, 'harness/ui/cockpit.test.mjs'] } : gate;
  }), { id: 'own-check', type: 'manual', required: true }] };
  const older = content('harness/run.mjs').replace(/^\/\/ al-agentura:generated.*\n/m, '');
  const actual = { 'harness/harness.config.json': JSON.stringify(own), 'harness/run.mjs': older, 'harness/README.md': '# own\n' };
  const updates = Object.fromEntries(planHarnessUpdates(expected, actual).map(update => [update.path, update]));
  assert.equal(updates['harness/run.mjs'].action, 'conflict', 'a removed marker alone proves nothing');
  assert.equal(updates['harness/README.md'].action, 'conflict');
  const config = JSON.parse(updates['harness/harness.config.json'].after);
  assert.equal(updates['harness/harness.config.json'].optIn, true);
  assert.ok(config.gates.find(gate => gate.id === 'js-syntax').appliesTo);
  assert.deepEqual(config.gates.find(gate => gate.id === 'ui-mock').command.at(-1), 'harness/ui/cockpit.test.mjs');
  assert.ok(config.gates.some(gate => gate.id === 'own-check'));
  assert.equal(extendConfig(JSON.stringify(config), content('harness/harness.config.json')), undefined, 'only once');

  // A marked runner that nobody touched is replaced; an edited one is not.
  const body = older.replace('LOG_LIMIT = 4000', 'LOG_LIMIT = 5000');
  const { markRunner } = require('../out/core/quality/harnessUpdate');
  const state = runner => planHarnessUpdates(expected, { ...actual, 'harness/run.mjs': runner }).find(update => update.path === 'harness/run.mjs').action;
  assert.equal(state(markRunner(body)), 'replace');
  assert.equal(state(markRunner(body).replace(/\n/g, '\r\n')), 'replace');
  assert.equal(state(markRunner(body) + '// own\n'), 'conflict');
  assert.equal(state(content('harness/run.mjs')), 'keep');
  assert.deepEqual(planHarnessUpdates(expected, {}), [], 'no harness, nothing to update');
});

test('FINAL-004: the harness of a published version is recognised as unchanged', () => {
  let shipped;
  try { shipped = execFileSync('git', ['-C', __dirname, 'show', '4175730:resources/templates/v2/harness/run.mjs'], { stdio: 'pipe' }).toString(); }
  catch { return; } // a checkout without history cannot tell
  const actual = { 'harness/harness.config.json': '{"gates":[]}', 'harness/run.mjs': shipped.replace("DEFAULT_LANGUAGE = 'de'", "DEFAULT_LANGUAGE = 'en'") };
  assert.equal(planHarnessUpdates(compose('de'), actual).find(update => update.path === 'harness/run.mjs').action, 'replace');
});
