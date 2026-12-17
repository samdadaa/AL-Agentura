const test = require('node:test');
const assert = require('node:assert/strict');
const { relevantObjects, folderMap } = require('../out/core/context/relevance');
const { buildContextPackage } = require('../out/core/context/package');
const { buildProjectIndex } = require('../out/core/intelligence/index');
const { workingRules } = require('../out/core/agents/dispatch');

const object = (type, id, name, file) => ({ type, id, name, file, line: 1, app: '', method: 'al-header' });
const objects = [
  object('table', 1, 'SW FA Setup', 'src/Assets/SWFASetup.Table.al'),
  object('codeunit', 2, 'SW FA Book Values', 'src/Assets/SWFABookValues.Codeunit.al'),
  object('page', 3, 'SW Role Center', 'src/UI/SWRoleCenter.Page.al'),
  ...Array.from({ length: 20 }, (_, n) => object('codeunit', 100 + n, `SW Other ${n}`, `src/Other/SWOther${n}.Codeunit.al`))
];
const names = text => relevantObjects(text, objects).map(item => item.name);

test('Objects are chosen by name, id, path and rare words; the common prefix says nothing', () => {
  assert.deepEqual(names('Die FA Buchwerte: "SW FA Book Values" prüfen.')[0], 'SW FA Book Values');
  assert.equal(names('Bitte codeunit 2 anpassen')[0], 'SW FA Book Values');
  assert.deepEqual(names('Alles unter `src/UI/` prüfen.'), ['SW Role Center']);
  assert.equal(names('src/Assets/SWFASetup.Table.al erweitern')[0], 'SW FA Setup');
  assert.deepEqual(names('SW Abnahme durchführen'), []);
  assert.equal(relevantObjects('other', objects, 5).length, 0, 'a word shared by most objects is ignored');
});

const files = ['src/Assets/SWFASetup.Table.al', 'src/UI/SWRoleCenter.Page.al'];
const index = buildProjectIndex({ complete: true, files, apps: [{ path: '' }], modules: [],
  alSources: [{ path: files[0], text: 'table 1 "SW FA Setup"\n{}' }, { path: files[1], text: 'page 3 "SW Role Center"\n{}' }] });
const build = (title, body) => buildContextPackage({ ticket: { id: 'T-1', title, body, modules: [] }, modules: [], documents: {}, index });

test('The package lists only related files, once each, and a folder map', () => {
  const value = build('Role Center', 'Neue Kachel.');
  assert.deepEqual(value.sourcePaths, ['src/UI/SWRoleCenter.Page.al']);
  assert.equal(value.text.split('src/UI/SWRoleCenter.Page.al').length, 2);
  assert.match(value.text, /page 3 "SW Role Center"/);
  assert.match(value.text, /- src\/Assets\/ \(1\)/);
  assert.doesNotMatch(value.text, /SWFASetup/);
});

test('A ticket that names nothing gets a starting point instead of an arbitrary list', () => {
  const value = build('Allgemein', 'Aufräumen.');
  assert.deepEqual(value.sourcePaths, []);
  assert.match(value.text, /Kein Objekt eindeutig zugeordnet/);
  assert.deepEqual(folderMap(['a/b/c/d.al', 'a/b/c/e.al', 'x.al']), ['a/b/c/ (2)', './ (1)']);
});

test('AL tools are named only when the agent has them', () => {
  assert.doesNotMatch(workingRules(false, 'TODO.md'), /al_symbol/);
  assert.match(workingRules(false, 'TODO.md', ['al_symbolsearch']), /al_symbolsearch/);
});

test('Users reported by the language service are listed once, apart from the entry points', () => {
  const value = buildContextPackage({ ticket: { id: 'T-1', title: 'Role Center', body: '', modules: [] }, modules: [], documents: {}, index,
    related: [{ file: files[0], uses: ['SW Role Center'] }, { file: files[1], uses: ['SW Role Center'] }] });
  assert.match(value.text, /Verwendet Einstiegsobjekte[\s\S]*- src\/Assets\/SWFASetup\.Table\.al \(nutzt "SW Role Center"\)/);
  assert.equal(value.text.split(files[1]).length, 2);
});

test('The working rules name the ticket line instead of asking to read the whole file', () => {
  const text = workingRules(false, 'TODO.md', [], { tickets: [{ id: 'T-7', line: 41 }], loaded: ['AGENTS.md'] });
  assert.match(text, /nicht als Ganzes lesen.*T-7 ab Zeile 42/);
  assert.match(text, /nicht erneut lesen: AGENTS\.md/);
});
