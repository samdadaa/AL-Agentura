const assert = require('node:assert/strict');
const test = require('node:test');
const { assessProject } = require('../out/core/assessment');
const { validateSpec } = require('../out/core/architecture/spec');

const spec = validateSpec({ schemaVersion: 1, name: 'Legacy' });
const index = { apps: [{ path: '' }], objects: [], addIns: [{ name: 'Old AddIn' }], modules: [], tests: [], harness: [], documentation: [], issues: [], complete: true };

test('A bare project gets reasoned findings; each points to a remedy', () => {
  const findings = assessProject({ spec, index, files: ['app.json'], alInstalled: false });
  const ids = findings.map(item => item.id);
  for (const id of ['guidelines', 'agents', 'analyzers', 'ca-standard', 'harness', 'tests', 'al-language']) assert.ok(ids.includes(id), id);
  assert.ok(findings.every(item => item.reason && item.remedy));
  assert.equal(findings.find(item => item.id === 'ca-standard').feature, 'controladdin');
});

test('A complete project has no findings', () => {
  const files = ['AGENTS.md', 'docs/engineering/AL_STANDARD.md', 'docs/engineering/CONTROLADDIN_STANDARD.md', '.vscode/settings.json'];
  assert.deepEqual(assessProject({ spec, index: { ...index, tests: ['test/a.al'], harness: ['harness/run.mjs'] }, files, documents: [],
    doctor: { apps: [{ path: '', appJson: 'ok', missingSymbols: [] }] }, alInstalled: true }), []);
});
