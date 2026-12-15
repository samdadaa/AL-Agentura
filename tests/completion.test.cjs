const test = require('node:test');
const assert = require('node:assert/strict');
const { placement, completionSpec } = require('../out/core/completion');
const { stableEntries } = require('../out/core/volatileEntries');
const { standardSpec } = require('../out/core/architecture/presets');
const { validateSpec } = require('../out/core/architecture/spec');

// Shape written by AL: Go! (AL Language 18.1).
const appJson = JSON.stringify({ id: '44444444-4444-4444-8444-444444444444', name: 'Billing', publisher: 'Default publisher', version: '1.0.0.0',
  platform: '1.0.0.0', application: '29.0.0.0', idRanges: [{ from: 50100, to: 50149 }], runtime: '17.0', dependencies: [] });
const wanted = validateSpec({ schemaVersion: 1, name: 'Billing', features: ['test-app', 'harness'], layout: 'modular', modules: [{ name: 'Sales' }] });

test('Files that AL tools write during a preview do not count as a project change', () => {
  const entry = relativePath => ({ relativePath, kind: 'file' });
  const paths = ['app.json', '.alpackages', '.snapshots', '.altestrunner/config.json', '.vscode/launch.json', 'test/.alpackages/x.app',
    'Translations/A.g.xlf', 'src/A.al', '.vscode/settings.json', 'AGENTS.md'];
  assert.deepEqual(stableEntries(paths.map(entry)).map(item => item.relativePath), ['app.json', 'src/A.al', '.vscode/settings.json', 'AGENTS.md']);
});

test('Microsoft values are taken over; the test app gets its own folder, id and range', () => {
  const place = placement(wanted, 'Billing', true);
  assert.deepEqual([place.appPath, place.testApp], ['Billing', true]);
  const spec = completionSpec(wanted, appJson, place);
  const [app, testApp] = spec.apps;
  assert.equal(app.al.appId, '44444444-4444-4444-8444-444444444444');
  assert.deepEqual([app.al.runtime, app.al.application, app.al.idFrom], ['17.0', '29.0.0.0', 50100]);
  assert.deepEqual([testApp.path, testApp.al.idFrom, testApp.al.idTo, testApp.dependsOn], ['Test', 50150, 50199, ['app']]);
  assert.notEqual(testApp.al.appId, app.al.appId);
  assert.equal(completionSpec(wanted, appJson, place).apps[1].al.appId, testApp.al.appId, 'stable between preview and write');
});

test('Without a clean parent folder no test app is nested into the app', () => {
  const place = placement(wanted, 'Billing', false);
  assert.equal(place.testApp, false);
  assert.match(place.notes[0], /nicht angelegt/);
  const spec = completionSpec(wanted, appJson, place);
  assert.deepEqual(spec.apps.map(a => a.path), ['']);
  assert.ok(!spec.features.includes('test-app'));
  const partial = completionSpec(standardSpec('P'), '{"name":"X"}', placement(standardSpec('P'), 'X', false));
  assert.equal(partial.apps[0].al, undefined);
  assert.match(partial.unknowns.at(-1), /IDs und Runtime/);
});

test('A wizard draft is validated, ages out and takes the newly entered name', () => {
  const Module = require('node:module');
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'vscode' ? {} : load(request, ...rest));
  try {
    const { readDraft } = require('../out/commands/draft');
    const stored = { savedAt: 1000, spec: standardSpec('Alt') };
    assert.equal(readDraft(stored, 'Neu', 2000).name, 'Neu');
    assert.equal(readDraft(stored, 'Neu', 2000).apps[0].name, 'Neu');
    for (const bad of [undefined, { savedAt: 'x' }, { savedAt: 1000, spec: { schemaVersion: 9 } }]) assert.equal(readDraft(bad, 'Neu', 2000), undefined);
    assert.equal(readDraft(stored, 'Neu', 1000 + 8 * 24 * 3600_000), undefined);
  } finally { Module._load = load; }
});

test('Publisher and ID range of the test app are proposed, editable and checked', () => {
  const { proposeTestApp, validateTestApp } = require('../out/core/completion');
  const proposal = proposeTestApp(appJson);
  assert.deepEqual(proposal, { publisher: 'Default publisher', idFrom: 50150, idTo: 50199 });
  const place = placement(wanted, 'Billing', true);
  const chosen = { publisher: ' Contoso ', idFrom: 60000, idTo: 60099 };
  assert.equal(validateTestApp(chosen, appJson), undefined);
  const test = completionSpec(wanted, appJson, place, chosen).apps[1];
  assert.deepEqual([test.al.publisher, test.al.idFrom, test.al.idTo], ['Contoso', 60000, 60099]);
  const app = completionSpec(wanted, appJson, place, chosen).apps[0];
  assert.equal(app.al.publisher, 'Default publisher', 'the app itself stays as Microsoft wrote it');
  for (const [bad, pattern] of [[{ ...chosen, publisher: ' ' }, /Publisher/], [{ ...chosen, idFrom: 60100 }, /größer/], [{ ...chosen, idFrom: 1.5 }, /ganze/],
    [{ ...chosen, idFrom: 50140, idTo: 50160 }, /überschneidet/], [{ ...chosen, idFrom: 0 }, /zwischen/]]) assert.match(validateTestApp(bad, appJson), pattern);
});
