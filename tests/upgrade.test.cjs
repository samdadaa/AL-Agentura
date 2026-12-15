const test = require('node:test');
const assert = require('node:assert/strict');
const { planUpgrade, observedSpec, safeName } = require('../out/core/architecture/upgrade');
const { buildProjectIndex } = require('../out/core/intelligence/index');
const { templates, gitignore } = require('./generated.cjs');

const entry = (relativePath, kind = 'file') => ({ relativePath, kind, ...(kind === 'directory' ? { childrenKnown: true } : {}) });
const context = entries => ({ rootUri: 'file:///p', state: 'existing', appJsonStatus: 'valid', appJson: { name: 'Old App' }, existingEntries: entries,
  alFiles: entries.filter(e => e.relativePath.endsWith('.al')).map(e => e.relativePath), objectFolders: [], detectedModules: [], issues: [], scanComplete: true });
const index = buildProjectIndex({ complete: true, files: [], alSources: [], apps: [{ path: '', metadata: { name: 'Old App' } }], modules: [] });
const v1 = [entry('app.json'), entry('AGENTS.md'), entry('.gitignore'), entry('src', 'directory'), entry('src/Weird Folder', 'directory'), entry('src/Weird Folder/a.al')];
const upgrade = (features, extra = {}) => planUpgrade(context(v1), observedSpec('Old App', index), { features, modules: [], adapters: [], ...extra }, templates, gitignore,
  { 'AGENTS.md': 'my own rules', '.gitignore': 'mine' });

test('AL project gains a JS workspace without touching AL, app.json or existing files', () => {
  const plan = upgrade(['controladdin', 'harness']);
  const creates = plan.operations.filter(o => o.action === 'create').map(o => o.relativePath);
  assert.ok(creates.includes('docs/engineering/CONTROLADDIN_STANDARD.md'));
  assert.ok(creates.includes('src/ControlAddIn/OldAppWorkspace.ControlAddIn.al.template'));
  assert.ok(creates.includes('docs/al-agentura/AGENTS_ERGAENZUNG.md'));
  assert.ok(!creates.some(p => /\.al$|app\.json$|\.gitkeep$|Weird/.test(p)), creates.join());
  assert.equal(plan.operations.find(o => o.relativePath === 'AGENTS.md').action, 'skip');
  assert.deepEqual(plan.suggestions.map(s => s.path).sort(), ['.gitignore', 'AGENTS.md']);
  assert.ok(plan.openIssues.some(i => /harness\/evidence/.test(i)));
  assert.deepEqual(upgrade(['controladdin', 'harness']), plan);
});

test('A second application creates nothing new', () => {
  const first = upgrade(['controladdin']);
  const after = [...v1, ...first.operations.filter(o => o.action === 'create').map(o => entry(o.relativePath, o.kind))];
  const unique = [...new Map(after.map(e => [e.relativePath, e])).values()];
  const contents = Object.fromEntries(first.operations.filter(o => o.kind === 'file' && o.content !== undefined && o.action === 'create').map(o => [o.relativePath, o.content]));
  const second = planUpgrade(context(unique), observedSpec('Old App', index), { features: ['controladdin'], modules: [], adapters: [] }, templates, gitignore,
    { ...contents, 'AGENTS.md': 'my own rules' });
  assert.deepEqual(second.operations.filter(o => o.action === 'create'), []);
});

test('Nothing is deleted for deselected features and root apps get no nested test app', () => {
  const current = { ...observedSpec('Old App', index), features: ['harness'] };
  const plan = planUpgrade(context(v1), current, { features: ['test-app'], modules: ['Billing'], adapters: ['claude'] }, templates, gitignore, {});
  assert.ok(plan.openIssues.some(i => /Abgewählt: Harness/.test(i)));
  assert.ok(plan.openIssues.some(i => /Test-App/.test(i)));
  const creates = plan.operations.filter(o => o.action === 'create').map(o => o.relativePath);
  assert.ok(creates.includes('CLAUDE.md') && creates.includes('docs/modules/billing.md'));
  assert.ok(!creates.includes('.github/copilot-instructions.md') && !creates.some(p => p.startsWith('test/')));
  assert.equal(safeName('  ../Ä "x"  '), 'Ä x');
});

test('An existing ControlAddIn gets the rules but no second starter; new modules get their folder', () => {
  const plan = upgrade(['controladdin', 'harness', 'ui-tests'], { hasAddIn: true, modules: ['Billing'] });
  const creates = plan.operations.filter(o => o.action === 'create').map(o => o.relativePath);
  assert.ok(creates.includes('docs/engineering/CONTROLADDIN_STANDARD.md'));
  assert.ok(!creates.some(p => /ControlAddIn\/|\.js$|BRIDGE|core\.test/.test(p)), creates.join());
  assert.ok(creates.includes('src/Billing/.gitkeep'));
  const config = plan.operations.find(o => o.relativePath === 'harness/harness.config.json').content;
  assert.doesNotMatch(config, /ui-mock/);
  for (const operation of plan.operations) if (operation.content && operation.relativePath.endsWith('.md')) assert.doesNotMatch(operation.content, /\]\([^)]*CONTROLADDIN_BRIDGE/, operation.relativePath);
});
