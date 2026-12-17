// Regression for a real 25,000 character package: a small field ticket with the standard checklists.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildContextPackage } = require('../out/core/context/package');
const { compactTicket, openContradictions, standardObjects, subjectText } = require('../out/core/context/focus');
const { carriesNothing } = require('../out/core/context/documents');
const { marked, composeArchitecture } = require('../out/core/architecture/generate');
const { buildProjectIndex } = require('../out/core/intelligence/index');
const { testDefaults, approvalDefaults } = require('../out/core/tickets/templates');
const { fixture, templates, gitignore } = require('./generated.cjs');

const facts = { al: true, testApp: true, controlAddIn: true, harness: true };
const boxes = (lines, ticked = []) => lines.map(line => `- [${ticked.includes(line) ? 'x' : ' '}] ${line}`).join('\n');
const tests = testDefaults(facts, 'de');
const body = ['**Status:** Blocked  ', '**Priorität:** Low  ', '**Erstellt am:** 16.12.2026  ', '', '### Anforderungen',
  '- [x] Zusätzliches Beschreibungsfeld in der Artikeltabelle erstellen', '- [x] Feld auf der Artikelkarte anzeigen', '- [ ] Feld in Verkaufsbelege übernehmen', '',
  '### Tests', boxes(tests, tests.slice(0, 2)), '', '### Abnahme', boxes(approvalDefaults(false, 'de')), '', '---'].join('\n');
// Like the reported project: nothing was stated about goal or processes, so the generated documents are placeholders.
const spec = { ...fixture('addin'), goal: '', description: '', processes: [], interfaces: [], decisions: [] };
const documents = Object.fromEntries(composeArchitecture(spec, templates, gitignore).files.filter(file => file.path.endsWith('.md')).map(file => [file.path, file.content]));
const index = buildProjectIndex({ complete: true, files: ['src/w.al'], apps: [{ path: '' }], modules: [], alSources: [{ path: 'src/w.al', text: 'controladdin W\n{}' }] });
const ticket = { id: 'AL-004', title: 'Artikelbeschreibung erweitern', body, modules: [] };
const build = (extra = {}) => buildContextPackage({ ticket, modules: [], documents, index, spec, reference: { loaded: [] }, ...extra });

test('Standard checklists do not choose the topics; document and posting words do', () => {
  assert.doesNotMatch(subjectText(ticket.title, body), /Compilerfehler|Codequalität|Erstellt am/);
  const included = build().included.join(' ');
  assert.match(included, /EVENTS\.md/);
  assert.match(included, /DATA_UPGRADE\.md/);
  assert.doesNotMatch(included, /ERROR_HANDLING|PERFORMANCE|INTEGRATION|ANALYZERS|CONTROLADDIN/);
});

test('Every open line stays word for word; what is ticked is named once', () => {
  const short = compactTicket(body);
  for (const line of body.split('\n').filter(line => line.startsWith('- [ ]'))) assert.ok(short.includes(line), line);
  assert.match(short, /Laut Ticket erledigt: Zusätzliches Beschreibungsfeld in der Artikeltabelle erstellen; Feld auf der Artikelkarte anzeigen\./);
  assert.doesNotMatch(short, /- \[x\]|Erstellt am|---/);
  assert.match(short, /Status:\*\* Blocked/);
});

test('German terms name standard objects; a blocked ticket and unfounded ticks are reported', () => {
  assert.deepEqual(standardObjects('Artikelkarte und Verkaufszeile'), ['Item Card', 'Item', 'Sales Header', 'Sales Line']);
  assert.equal(openContradictions(body, [], true).length, 2);
  assert.equal(openContradictions(body, [{ extends: 'Item' }], true).length, 1);
  assert.equal(openContradictions(body, [], false).length, 1, 'an incomplete scan proves nothing');
});

test('Untouched placeholder documents are left out, edited ones never', () => {
  const content = marked('# Projekt\n\n_Offen: Ziel_\n');
  assert.ok(carriesNothing('docs/PROJECT.md', content));
  assert.ok(!carriesNothing('docs/PROJECT.md', content + 'Eigene Aussage.\n'));
  assert.ok(!carriesNothing('docs/PROJECT.md', content, { goal: 'x', description: '', processes: [], interfaces: [], decisions: [] }));
  assert.ok(!carriesNothing('docs/PROJECT.md', '# Von Hand\n_Offen_\n'));
});

test('The package stays small and names every required gate once', () => {
  const value = build();
  assert.ok(value.text.length < 4500, `${value.text.length} characters`);
  assert.ok(value.included.length <= 9 && !value.included.includes('docs/PROJECT.md'), value.included.join(' '));
  assert.equal(value.text.split('ui-dialogs').length, 2);
  assert.match(value.text, /Manuell Pflicht/);
  assert.match(value.text, /nie als bestanden/);
});

test('With an adaptive harness, area checks that the ticket does not touch are left to the harness', () => {
  const gates = require('../out/core/quality/gates').gatesFor(spec).gates;
  const value = build({ harness: { gates, adaptive: true } });
  assert.match(value.text, /--since <dieser Commit>/);
  assert.doesNotMatch(value.text, /ui-dialogs|bc-bridge-lifecycle/);
  const own = build({ harness: { gates: [...gates, { id: 'own-check', type: 'manual', required: true }], adaptive: true } });
  assert.match(own.text, /Manuell Pflicht: own-check/, 'a gate without a rule is always named');
  const older = build({ harness: { gates, adaptive: false } });
  assert.match(older.text, /ui-dialogs/, 'an older runner runs everything, so nothing is left out');
});

const { guidelineSelection } = require('../out/core/guidelines');
const { broadReading } = require('../out/core/context/conflicts');
const names = items => items.map(item => (item.path ?? item).split('/').pop().replace('.md', ''));

test('Scenarios: only the rules a change clearly needs are mandatory', () => {
  const choose = text => guidelineSelection(text);
  const field = choose('Neues Feld auf der Tabelle Item');
  assert.deepEqual(names(field.required), []);
  assert.ok(names(field.optional).includes('DATA_UPGRADE'));
  assert.deepEqual(names(choose('Page Extension der Kundenkarte mit Tooltip').required), ['UI_TEXT']);
  assert.ok(names(choose('Event Subscriber ergänzen').required).includes('EVENTS'));
  for (const topic of ['EVENTS', 'ERROR_HANDLING', 'DATA_UPGRADE']) assert.ok(names(choose('Buchung stornieren beim Posting').required).includes(topic), topic);
  assert.ok(names(choose('REST API mit Token').required).includes('SECURITY') && names(choose('REST API mit Token').required).includes('INTEGRATION'));
  assert.deepEqual(names(choose('Tippfehler in der Dokumentation korrigieren').required), []);
});

test('Broad reading rules of a project are reported, the generated replacement clause is honoured', () => {
  const old = '# R\n\n## Pflichtlektüre vor jeder Änderung\n1. docs/engineering/AL_STANDARD.md\n3. [docs/PROJECT.md](docs/PROJECT.md)\n- Bei Daten: docs/TESTS.md\n\n## Ablauf\nTODO.md\n';
  assert.deepEqual(broadReading(old), ['docs/PROJECT.md']);
  assert.deepEqual(broadReading(old + '\n## Liegt ein Kontextpaket vor\nx\n'), []);
  const value = build({ documents: { ...documents, 'AGENTS.md': old } });
  assert.match(value.text, /Diese Projektregel gilt weiterhin/);
  assert.doesNotMatch(value.text, /ersetzt/);
  assert.ok(value.warnings.some(warning => warning.startsWith('AGENTS.md verlangt')));
  assert.match(build().text, /ersetzt laut AGENTS\.md/, 'the current template authorises it');
  assert.deepEqual(broadReading(documents['AGENTS.md']), []);
});

test('Dependencies appear as one line; old test ticks are marked as old', () => {
  const value = build({ prerequisites: [{ id: 'AL-003', title: 'Grundlage', status: 'Done' }] });
  assert.match(value.text, /## Abhängigkeiten\n\n- AL-003 Grundlage \(Done\)/);
  assert.match(value.text, /erledigt \(damaliger Stand; nach Änderungen erneut ausführen\): AL-Projekt/);
});

const { BASE_APPLICATION, isBaseObject, linkingEvents, standardObject, symbolHits } = require('../out/core/context/standard');

test('A standard object needs name, kind and the Base Application; only linking publishers are listed', () => {
  const line = standardObject('Sales Line');
  const hit = (name, signature = '', kind = 'Table', app = BASE_APPLICATION) => ({ id: `:${app}:${kind}:${name}`, name, kind, signature });
  assert.ok(isBaseObject(hit('Sales Line'), line));
  assert.ok(!isBaseObject(hit('Sales Line', '', 'Table', 'other-app'), line));
  assert.ok(!isBaseObject(hit('Sales Line Archive'), line));
  assert.deepEqual(standardObject('Item Card').kinds, ['page']);
  for (const answer of ['kein JSON', '{}', '{"success":false}', '{"success":true,"result":{"symbols":[{"name":1}]}}', 'null'])
    assert.equal(symbolHits(answer), undefined, answer);
  const events = linkingEvents([
    hit('OnAfterCopyFromItem', 'local procedure OnAfterCopyFromItem(var SalesLine: Record "Sales Line"; Item: Record Item)', 'Method'),
    hit('OnAfterAssignItemChargeValues', 'local procedure OnAfterAssignItemChargeValues()', 'Method'),
    hit('OnAfterCopyItem', 'procedure OnAfterCopyItem()', 'Method')], ['Item']);
  assert.deepEqual(events, ['OnAfterCopyFromItem(var SalesLine: Record "Sales Line"; Item: Record Item)']);
  const value = build({ confirmed: [{ name: line.name, kind: 'table', events }], unconfirmedBecause: 'Grund' });
  assert.match(value.text, /In den Symbolen bestätigt\n- table "Sales Line"[\s\S]*Event OnAfterCopyFromItem/);
  assert.match(value.text, /nicht bestätigt \(Grund\): Item Card, Item, Sales Header\./);
});

test('Old generated instructions are replaceable only while untouched; own text is never overwritten', () => {
  const { planDocumentUpdates } = require('../out/core/context/update');
  const { marked } = require('../out/core/architecture/generate');
  const expected = [{ path: 'AGENTS.md', content: marked('# neu\nAL_STANDARD.md\n') }];
  const plan = text => planDocumentUpdates(expected, { 'AGENTS.md': text }).find(item => item.path === 'AGENTS.md');
  const old = marked('# alt\nAL_STANDARD.md\n');
  assert.equal(plan(old).action, 'replace');
  assert.equal(plan(`${old}Teamregel\n`).action, 'conflict');
  const own = plan('# Teamregeln\n');
  assert.equal(own.action, 'keep');
  assert.equal(own.after, undefined);
});

test('The ticket list scrolls on its own; a created ticket is reported in a green box that can open it', () => {
  const { ticketListPage, ticketFormPage, emptyForm } = require('../out/core/ui/tickets');
  const { parseClientMessage } = require('../out/core/ui/protocol');
  const scope = { projects: [], project: '', folders: [], folder: '', files: ['TODO.md'], file: 'TODO.md' };
  const list = ticketListPage({ scope, tickets: [{ key: '0:T-1', id: 'T-1', title: 'A' }], search: '', statusFilter: '', priorityFilter: '', duplicates: [] });
  assert.equal(list.scrollLast, true);
  assert.equal(list.blocks.at(-1).kind, 'rows');
  const form = ticketFormPage({ scope, values: emptyForm(), errors: {}, revision: 1, mode: 'local', nextId: 'T-2', prefix: 'T', defaults: { tests: [], approval: [] }, preview: '',
    notice: { tone: 'ok', title: 'T-1 erstellt', text: 'gespeichert', ticket: 'T-1' } });
  const box = form.blocks[0];
  assert.deepEqual([box.kind, box.tone, box.action.id], ['callout', 'ok', 'show:T-1']);
  assert.deepEqual(parseClientMessage({ type: 'action', id: 'show:T-1', session: 's' }, form, 's'), { type: 'action', id: 'show:T-1' });
});
