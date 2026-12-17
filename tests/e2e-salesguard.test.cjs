// Regressions from the SalesGuard end-to-end run; the fixtures are reduced copies of its tickets.
const test = require('node:test');
const assert = require('node:assert/strict');
const { setLanguage } = require('../out/core/locale');
const { asksForUi, changeText, isDocumentationOnly } = require('../out/core/context/intent');
const { guidelineSelection } = require('../out/core/guidelines');
const { missingSymbols, prerequisiteGaps } = require('../out/core/context/gaps');
const { ticketFindings } = require('../out/core/tickets/integrity');
const { parseTicketFile, detectConventions } = require('../out/core/tickets/parser');
const { editTicket } = require('../out/core/tickets/edit');
const { workingRules } = require('../out/core/agents/dispatch');
const { testDefaults } = require('../out/core/tickets/templates');
const { gatesFor } = require('../out/core/quality/gates');
const { entryObjects } = require('../out/core/context/relevance');

const german = '## SGD-001 — a\n**Status:** Erledigt\n**Erstellt am:** 17.12.2026\n\n### Anforderungen\n- [x] a\n\n## SGD-002 — b\n**Status:** In Review\n**Erstellt am:** 17.12.2026\n\n## SGD-003 — c\n**Status:** Blockiert\n';

test('A German ticket file keeps its language and spellings in an English VS Code', () => {
  setLanguage('en');
  try {
    const conventions = detectConventions(german);
    assert.deepEqual([conventions.language, conventions.status, conventions.date], ['de', 'de', 'de']);
    assert.equal(detectConventions('## A-1 — x\n\n### Anforderungen\n- [ ] a\n').date, 'de');
    const edited = editTicket(parseTicketFile(german)[1], { status: 'done', priority: 'high' }, '2026-12-18', conventions);
    assert.match(edited, /\*\*Status:\*\* Erledigt[\s\S]*\*\*Priorität:\*\* High[\s\S]*\*\*Zuletzt geändert:\*\* 18\.12\.2026/);
    assert.doesNotMatch(edited, /Last updated|Priority/);
    const rules = workingRules(false, 'TODO.md', [], { conventions });
    assert.ok(rules.includes('"In Arbeit"') && rules.includes('"Zur Prüfung"') && rules.includes('### Nachweise ('));
    assert.ok(rules.includes('never at the end of the file'));
  } finally { setLanguage('de'); }
});

test('Filters of an API, a documented bridge and excluded changes pick no rules for them', () => {
  assert.equal(asksForUi('Lesende API', '- [ ] Filter auf Artikelnummer sind möglich.'), false);
  assert.equal(asksForUi('Verkaufscockpit', '- [ ] Ein JavaScript ControlAddIn erstellen.'), true);
  const docs = 'Doku vervollständigen\n- [ ] ControlAddIn-Bridge dokumentieren.\n- [ ] Ausschließlich Dokumentationsdateien bearbeiten.';
  assert.equal(isDocumentationOnly('Doku vervollständigen', docs), true);
  assert.equal(asksForUi('Doku vervollständigen', docs), false);
  assert.equal(isDocumentationOnly('API', '- [ ] Technische API-Dokumentation ergänzen.\n- [ ] Eine API-Page erstellen.'), false);
  const excluded = changeText('- [ ] Leerzeichen entfernen.\n- [ ] Keine bestehenden AL-Feldtypen oder Objekt-IDs ändern.');
  assert.ok(!guidelineSelection(excluded).required.some(path => path.endsWith('DATA_UPGRADE.md')));
});

test('Permission sets are entry points only when rights are asked for, and the list stays short', () => {
  const object = (type, name) => ({ type, name, file: `src/${name.replace(/ /g, '')}.al`, app: '', method: 'al-header' });
  const objects = [object('permissionset', 'Item Text Rights'), ...Array.from({ length: 9 }, (_, i) => object('codeunit', `Item Text ${i}`))];
  assert.ok(entryObjects('Item Text übernehmen', objects).length <= 6);
  assert.ok(!entryObjects('Item Text übernehmen', objects).some(item => item.type === 'permissionset'));
  assert.ok(entryObjects('Berechtigungen für Item Text Rights', objects).some(item => item.type === 'permissionset'));
});

test('Misplaced evidence and contradicting ticks are named, nothing else is judged', () => {
  const file = '## A-1 — x\n**Status:** In Review\n\n### Anforderungen\n- [x] a\n\n## A-2 — y\n**Status:** Blockiert\n\n### Nachweise (1)\n- von A-1\n\n### Nachweise (2)\n- eigene\n\n'
    + '## A-3 — z\n**Status:** Erledigt\n\n### Akzeptanzkriterien\n- [ ] k\n\n### Abnahme\n- [x] Alle Akzeptanzkriterien erfüllt.\n\n## A-4 — w\n**Status:** Offen\n\n### Anforderungen\n- [x] Codeunit erstellt.\n';
  const found = ticketFindings(parseTicketFile(file));
  assert.deepEqual(found.map(item => `${item.id}:${item.kind}:${item.confirmed}`), ['A-2:evidence:false', 'A-3:criteria:true', 'A-3:done-open:true', 'A-4:unproven:false']);
  assert.match(found[0].text, /A-1 keinen/);
});

test('Missing symbols and a missing test app are stated only where the ticket depends on them', () => {
  const app = { folder: '', manifest: { platform: '1.0.0.0', application: '28.0.0.0' }, packages: ['Microsoft_System_28.0.1.app'] };
  assert.deepEqual(missingSymbols(app), ['Microsoft Application']);
  const facts = { documentationOnly: false, symbols: ['Microsoft Application'], hasTests: false, subject: 'Die Test-App erhält Regressionstests' };
  assert.equal(prerequisiteGaps(facts).length, 2);
  assert.equal(prerequisiteGaps({ ...facts, subject: 'Feld ergänzen', hasTests: true }).length, 1);
  assert.deepEqual(prerequisiteGaps({ ...facts, documentationOnly: true }), []);
});

test('New tickets get fitting checks; the symbol gate applies only to code changes', () => {
  const facts = { al: true, testApp: false, controlAddIn: false, harness: true };
  const docs = testDefaults({ ...facts, documentationOnly: true }, 'de').join(' ');
  assert.ok(!/kompiliert|ControlAddIn/.test(docs) && /Dokumentation/.test(docs));
  const spec = { apps: [{ id: 'app', name: 'A', path: '', role: 'app', al: {} }], features: [], controlAddIn: { interactive: false }, distribution: 'pte' };
  const symbols = gatesFor(spec).gates.find(gate => gate.id === 'symbols');
  const paths = new RegExp(symbols.appliesTo.paths, 'i');
  assert.ok(paths.test('src/A.al') && paths.test('app.json') && !paths.test('TODO.md') && !paths.test('docs/x.png'));
});
