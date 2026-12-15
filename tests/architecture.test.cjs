const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseSpec, validateSpec, serializeSpec } = require('../out/core/architecture/spec');
const { recommendFeatures } = require('../out/core/architecture/recommend');
const { orderEntries } = require('../out/core/architecture/planner');
const { fixture, draft, specText, write } = require('./generated.cjs');

const paths = plan => plan.operations.map(o => o.relativePath);
const names = ['small', 'billing', 'addin', 'harness', 'multiapp'];
const spec = extra => validateSpec({ schemaVersion: 1, name: 'P', ...extra });

test('Same input yields byte-identical spec and plan; normalized specs round-trip', () => {
  for (const name of names) {
    const first = fixture(name);
    assert.deepEqual(parseSpec(serializeSpec(first)), first);
    assert.equal(serializeSpec(parseSpec(serializeSpec(first))), serializeSpec(first));
    assert.deepEqual(draft(first), draft(fixture(name)));
  }
});

test('Golden plan: a small app is flat and has nothing nobody asked for', () => {
  assert.deepEqual(paths(draft(fixture('small'))), [
    '.vscode', 'docs', 'src', 'docs/engineering', 'docs/engineering/al',
    '.gitignore', 'AGENTS.md', 'GETTING_STARTED.md', 'README.md', 'Small Extension.code-workspace', 'TODO.md', 'al-agentura.json',
    '.vscode/settings.json', 'docs/AGENT_START.md', 'docs/ARCHITECTURE.md', 'docs/CONVENTIONS.md', 'docs/PROJECT.md', 'docs/QUALITY.md', 'docs/SECURITY.md', 'src/.gitkeep',
    'docs/engineering/AL_STANDARD.md', ...['ANALYZERS', 'ARCHITECTURE', 'CODE_STYLE', 'DATA_UPGRADE', 'ERROR_HANDLING', 'EVENTS', 'INTEGRATION', 'PERFORMANCE', 'SECURITY', 'TESTING', 'UI_TEXT']
      .map(name => `docs/engineering/al/${name}.md`)]);
});

test('Golden plan: modules use their own layout and only selected object types', () => {
  const all = paths(draft(fixture('billing')));
  assert.deepEqual(all.filter(p => p.startsWith('src/') || p === 'tools' || p.startsWith('tools/')).sort(), [
    'src/Billing', 'src/Metering', 'src/Payments', 'src/Shared', 'tools',
    'src/Billing/Codeunits', 'src/Billing/Pages', 'src/Billing/Tables', 'src/Metering/Import', 'src/Metering/Validation', 'src/Payments/Codeunits',
    'src/Shared/.gitkeep', 'tools/.gitkeep',
    'src/Billing/Codeunits/.gitkeep', 'src/Billing/Pages/.gitkeep', 'src/Billing/Tables/.gitkeep', 'src/Metering/Import/.gitkeep', 'src/Metering/Validation/.gitkeep', 'src/Payments/Codeunits/.gitkeep'].sort());
  assert.ok(!all.some(p => /ControlAddIn|harness|^test|app\.json|CONTROLADDIN/i.test(p)));
});

test('Unselected capabilities produce no files; pure AL gets no JavaScript duty', () => {
  const plan = draft(fixture('small'));
  assert.ok(!paths(plan).some(p => /\.(js|css|mjs)$|harness|CONTROLADDIN/.test(p)));
  assert.doesNotMatch(plan.operations.find(o => o.relativePath === 'AGENTS.md').content, /ControlAddIn|JavaScript|CONTROLADDIN/i);
});

test('ControlAddIn selection adds standard, mandatory reading, starter and gates', () => {
  const plan = draft(fixture('addin'));
  const all = paths(plan);
  for (const file of ['docs/engineering/CONTROLADDIN_STANDARD.md', 'docs/engineering/CONTROLADDIN_BRIDGE.md', 'src/ControlAddIn/ReadingWorkspaceWorkspace.ControlAddIn.al',
    'src/ControlAddIn/Scripts/ui.js', 'src/ControlAddIn/Styles/workspace.css', 'harness/run.mjs', 'harness/ui/core.test.mjs', '.github/workflows/quality.yml']) assert.ok(all.includes(file), file);
  assert.match(plan.operations.find(o => o.relativePath === 'AGENTS.md').content, /Pflicht vor UI[\s\S]*CONTROLADDIN_STANDARD\.md/);
  const gates = JSON.parse(plan.operations.find(o => o.relativePath === 'harness/harness.config.json').content).gates.map(g => g.id);
  for (const gate of ['bridge', 'js-syntax', 'ui-mock', 'ui-theme', 'ui-filter-drilldown', 'bc-bridge-lifecycle', 'ui-performance']) assert.ok(gates.includes(gate), gate);
  const small = draft(validateSpec({ ...fixture('addin'), features: ['controladdin'], recommended: [], controlAddIn: { interactive: false } }));
  assert.ok(!paths(small).some(p => /ui\.js|core\.js|BRIDGE/.test(p)));
});

test('Test app and multi app stay separated with consistent dependencies and workspace', () => {
  const plan = draft(fixture('multiapp'));
  const workspace = JSON.parse(plan.operations.find(o => o.relativePath === 'Multi Solution.code-workspace').content);
  assert.deepEqual(workspace.folders.map(f => f.path), ['core', 'ext', 'test', '.']);
  assert.ok(!paths(plan).some(p => p.endsWith('app.json') || p.endsWith('.al')), 'no invented IDs or runtimes');
  const harness = draft(fixture('harness'));
  const app = JSON.parse(harness.operations.find(o => o.relativePath === 'test/app.json').content);
  assert.deepEqual(app.dependencies, [{ id: '22222222-2222-4222-8222-222222222222', name: 'Scenario Harness', publisher: 'Synthetic', version: '1.0.0.0' }]);
  assert.match(harness.operations.find(o => o.relativePath === 'test/src/RunnerSmokeTest.Codeunit.al').content, /codeunit 70150[\s\S]*Subtype = Test/);
  const added = spec({ features: ['test-app'] });
  assert.deepEqual(added.apps.map(a => [a.path, a.role]), [['app', 'app'], ['test', 'test']]);
});

test('Invalid specifications are rejected, never repaired', () => {
  const cases = [
    { schemaVersion: 2 }, { folders: ['../x'] }, { folders: ['/abs'] }, { folders: ['.git/hooks'] }, { folders: ['a/b/c/d/e/f/g/h/i'] },
    { modules: [{ name: '..' }] }, { layout: 'modular', modules: [{ name: 'A' }, { name: 'a' }] },
    { layout: 'modular', modules: [{ name: 'A', dependsOn: ['b'] }, { name: 'B', dependsOn: ['a'] }] },
    { layout: 'modular', modules: [{ name: 'A', dependsOn: ['missing'] }] },
    { layout: 'modular', modules: [{ name: 'A', objectTypes: ['Tables'] }] },
    { modules: [{ name: 'A' }] }, { objectTypes: ['Tables'] }, { layout: 'by-object-type', objectTypes: ['Widgets'] },
    { apps: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B', path: 'b' }] },
    { apps: [{ id: 'a', name: 'A', path: 'x' }, { id: 'b', name: 'B', path: 'x/y' }] },
    { features: ['ci'] }, { features: ['unknown'] }, { unexpected: true }, { description: 'x'.repeat(8001) }
  ];
  for (const extra of cases) assert.throws(() => validateSpec({ schemaVersion: 1, name: 'P', ...extra }), JSON.stringify(extra));
  assert.throws(() => parseSpec('{"schemaVersion":1,"name":"P","name":"Q"}'));
  assert.throws(() => parseSpec(' '.repeat(300000)));
  assert.throws(() => orderEntries({ directories: ['a'], files: [{ path: 'a', content: '' }] }));
  assert.throws(() => orderEntries({ directories: ['A/x', 'a/y'], files: [] }));
  assert.throws(() => draft(spec({ folders: ['AGENTS.md'] })), /gleichem Pfad/);
});

test('Recommendations only come from keywords and carry their reason', () => {
  assert.deepEqual(recommendFeatures('Buchhaltung'), []);
  const found = recommendFeatures('Ein Dashboard mit API-Schnittstelle und Job Queue');
  assert.deepEqual(found.map(f => f.feature), ['controladdin', 'api', 'background']);
  assert.match(found[0].reason, /Dashboard/);
});

test('Every fixture yields resolvable links, valid JSON and passing automatic structure gates', async () => {
  for (const name of names) {
    const root = write(draft(fixture(name)));
    try {
      const { CHECKS, walk } = await import('../resources/templates/v2/harness/run.mjs');
      for (const check of ['spec', 'references', 'secrets', 'al-ids']) assert.equal((await CHECKS[check](root)).status, 'pass', `${name} ${check} ${JSON.stringify(await CHECKS[check](root))}`);
      for (const file of walk(root).filter(f => /\.(json|code-workspace)$/.test(f))) JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
      if (name === 'addin') assert.equal((await CHECKS.bridge(root)).status, 'pass', JSON.stringify(await CHECKS.bridge(root)));
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
  assert.ok(specText('billing'));
});
