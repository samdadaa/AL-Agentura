const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAl } = require('../out/core/intelligence/alParser');
const { buildProjectIndex } = require('../out/core/intelligence/index');

test('AL parser reports headers with position and ignores comments and strings', () => {
  const result = parseAl(`// codeunit 1 Commented
/* table 2 Hidden */
tableextension 50100 "Cust // Ext" extends Customer
{ }
codeunit 50101 Worker
{
    procedure X() begin Message('page 3 Fake {'); end;
}
interface "IThing"
{ }`);
  assert.deepEqual(result.objects.map(o => [o.type, o.id, o.name, o.extends, o.line]), [
    ['tableextension', 50100, 'Cust // Ext', 'Customer', 3], ['codeunit', 50101, 'Worker', undefined, 5], ['interface', undefined, 'IThing', undefined, 9]]);
  assert.deepEqual(result.uncertainties, []);
});

test('Broken or partial AL stays uncertain instead of being guessed', () => {
  assert.ok(parseAl('codeunit 1 A {').uncertainties.some(u => /unvollständig/.test(u)));
  assert.ok(parseAl('/* open').uncertainties.length);
  assert.deepEqual(parseAl('this is not AL').objects, []);
  assert.ok(parseAl('this is not AL').uncertainties.length);
});

test('Index covers apps, add-in resources, duplicates per type and app, tests and harness', () => {
  const addIn = 'controladdin "W"\n{\n  Scripts = \'src/a.js\', \'src/missing.js\';\n}';
  const index = buildProjectIndex({ complete: true,
    files: ['app/src/a.js', 'app/src/w.al', 'app/src/x.al', 'app/src/y.al', 'test/src/t.al', 'harness/run.mjs', 'README.md'],
    alSources: [{ path: 'app/src/w.al', text: addIn }, { path: 'app/src/x.al', text: 'codeunit 1 A {}' }, { path: 'app/src/y.al', text: 'codeunit 1 B {}\ntable 1 B {}' },
      { path: 'test/src/t.al', text: 'codeunit 1 T\n{\n  Subtype = Test;\n}' }],
    apps: [{ path: 'app' }, { path: 'test' }], modules: [{ name: 'src', path: 'app/src' }] });
  assert.deepEqual(index.addIns[0].resources, [{ path: 'src/a.js', exists: true }, { path: 'src/missing.js', exists: false }]);
  assert.equal(index.issues.filter(i => /Doppelte ID 1 für codeunit/.test(i.message)).length, 1, 'same ID in another app or type is fine');
  assert.deepEqual(index.tests, ['test/src/t.al']);
  assert.deepEqual(index.harness, ['harness/run.mjs']);
  assert.ok(index.objects.every(o => o.method === 'al-header' && o.file));
});

test('Names in a permission list are references, not object declarations', () => {
  const result = parseAl('permissionset 50100 "App UI"\n{\n    Permissions =\n        page "App Page" = X,\n        codeunit "App Mgt" = X,\n        tabledata Customer = R;\n}\n');
  assert.deepEqual(result.objects.map(object => [object.type, object.name]), [['permissionset', 'App UI']]);
});
