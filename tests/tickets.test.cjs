const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { nextId, externalTicketId, duplicateIds, resolvePrefix } = require('../out/core/tickets/numbering');
const { parseItems, safeBlock, unescapeBlock, itemsToInput } = require('../out/core/tickets/input');
const { isoDate, formatDate, DEFAULT_CONVENTIONS, statusOf, priorityOf } = require('../out/core/tickets/model');
const { TICKET_SCHEMA, validateTicket } = require('../out/core/tickets/schema');
const { renderTicket, appendTicket } = require('../out/core/tickets/markdown');
const { parseTicketFile, detectConventions, sectionInput } = require('../out/core/tickets/parser');
const { editTicket, removeTickets, replaceTicket, tickTicket } = require('../out/core/tickets/edit');
const { rebase, ticketInputs } = require('../out/core/tickets/merge');
const { checkLines, ticketSections } = require('../out/core/tickets/view');
const { testDefaults, approvalDefaults } = require('../out/core/tickets/templates');
const { parseTickets } = require('../out/core/context/ticket');
const { ticketDetailPage, ticketFormPage, ticketListPage, filterTickets, emptyForm } = require('../out/core/ui/tickets');
const { parseClientMessage } = require('../out/core/ui/protocol');

const items = (...texts) => texts.map(text => ({ text, completed: false }));
const ticket = (patch = {}) => ({
  schemaVersion: 1, id: 'AL-021', numberingMode: 'local', externalId: null, title: 'Kundenverwaltung erweitern', status: 'open', priority: 'normal',
  createdAt: '2026-12-16', updatedAt: '2026-12-16', context: '', requirements: items('Neue Kundentabelle erstellen', 'Kundenkarte implementieren'),
  acceptanceCriteria: [], dependencies: '', tests: items(...testDefaults({ al: true }, 'de')), approval: items(...approvalDefaults(false, 'de')), ...patch
});
const render = (patch, conventions = DEFAULT_CONVENTIONS) => renderTicket(ticket(patch), conventions);
const full = () => render({ context: 'Erste Zeile\n\nZweiter Absatz', acceptanceCriteria: items('Nummern sind eindeutig.'), dependencies: 'Ticket AL-018' });

test('Local numbering: first, consecutive, prefixes, gaps and leading zeros', () => {
  assert.equal(nextId('AL', []), 'AL-001');
  assert.equal(nextId('AL', ['AL-001', 'AL-002', 'AL-003']), 'AL-004');
  assert.equal(nextId('AL', ['AL-001', 'AL-007', 'AL-003']), 'AL-008', 'gaps are not refilled');
  assert.equal(nextId('CRO', ['AL-009', 'CRO-002']), 'CRO-003');
  assert.equal(nextId('AL', ['AL-0009']), 'AL-0010');
  assert.equal(nextId('AB', ['AB-9', 'AB-10']), 'AB-11', 'unpadded series stays unpadded');
  assert.equal(nextId('al', ['AL-099']), 'AL-100');
  assert.equal(nextId('V2', ['V2-083']), 'V2-084');
  assert.equal(resolvePrefix('SET', 'AFX', ['T-001']), 'SET');
  assert.equal(resolvePrefix(undefined, 'AFX', ['T-001']), 'AFX');
  assert.equal(resolvePrefix(undefined, undefined, ['EXT-001', 'T-002']), 'T');
  assert.equal(resolvePrefix('bad prefix', undefined, []), 'AL');
});

test('External numbers are taken over, never counted up', () => {
  assert.deepEqual(externalTicketId(' 4821 ', 'AL'), { id: 'AL-4821', externalId: '4821' });
  assert.equal(externalTicketId('AB#4821', 'AL').id, 'AL-4821');
  assert.equal(externalTicketId('CRM-77', 'AL').id, 'CRM-77', 'a complete number gets no second prefix');
  assert.equal(externalTicketId('007', 'AL').id, 'AL-007');
  for (const bad of ['', 'abc', 'AL-', '12 34', 'AL-1-2', '1'.repeat(13)]) assert.equal(externalTicketId(bad, 'AL'), undefined, bad);
});

test('Duplicate numbers are found, also with different padding, as after a Git merge', () => {
  const merged = '## AL-002 — Branch A\n\n---\n\n## al-2 — Branch B\n\n## AL-003 — C\n';
  assert.deepEqual(duplicateIds(parseTicketFile(merged)), [{ id: 'AL-002', lines: [0, 4] }]);
  assert.deepEqual(duplicateIds(parseTicketFile('## AL-001 — a\n```\n## AL-001 — in a code block\n```\n')), []);
});

test('Each non-empty line is one requirement; pasted markers are normalised', () => {
  const pasted = 'Neue Kundentabelle erstellen\r\n\r\n  - Primärschlüssel   definieren  \n* [ ]\tKundenkarte implementieren\n- [x] Erledigt gemeldet\n• Punkt\n1. Nummeriert\n2) Auch\n☐ Kästchen\n- - doppelt\n- [ ]\n-\n-5 Grad bleiben\n3.5 Versionen';
  assert.deepEqual(parseItems(pasted).map(item => item.text), ['Neue Kundentabelle erstellen', 'Primärschlüssel definieren', 'Kundenkarte implementieren',
    'Erledigt gemeldet', 'Punkt', 'Nummeriert', 'Auch', 'Kästchen', 'doppelt', '-5 Grad bleiben', '3.5 Versionen']);
  assert.ok(parseItems(pasted).every(item => !item.completed), 'new items are never done');
  assert.equal(parseItems('[x] fertig', true)[0].completed, true);
  assert.equal(itemsToInput([{ text: 'a', completed: true }, { text: 'b', completed: false }]), '[x] a\nb');
  assert.deepEqual(parseItems('  \n\n'), []);
});

test('Free text cannot create sections or tickets and is restored for editing', () => {
  const text = '## Kein Ticket\n### Kein Abschnitt\n---\nTitel\n===\n```al\n## auch nicht\n```\n#Hashtag bleibt';
  const safe = safeBlock(text);
  assert.equal(parseTicketFile(render({ context: text })).length, 1);
  assert.equal(parseTickets(render({ context: text })).length, 1, 'the context package sees one ticket too');
  assert.match(safe, /^\\## Kein Ticket\n\\### Kein Abschnitt\n\\---\nTitel\n\\===/);
  assert.match(safeBlock('```\noffen'), /offen\n```$/, 'an open fence is closed');
  assert.equal(unescapeBlock(safeBlock('## A\n---')), '## A\n---');
  assert.equal(safeBlock('#### Unterpunkt'), '#### Unterpunkt', 'deeper headings are harmless and stay');
});

test('Generator: structure, metadata, optional sections and templates', () => {
  const minimal = render();
  assert.ok(minimal.startsWith('## AL-021 — Kundenverwaltung erweitern\n**Status:** Open  \n**Priorität:** Normal  \n**Erstellt am:** 16.12.2026  \n**Zuletzt geändert:** 16.12.2026\n\n### Anforderungen\n- [ ] Neue Kundentabelle erstellen\n'));
  assert.ok(minimal.endsWith('\n\n---\n'));
  for (const absent of ['Ausgangssituation', 'Akzeptanzkriterien', 'Abhängigkeiten', 'Alle Akzeptanzkriterien erfüllt']) assert.ok(!minimal.includes(absent), absent);
  assert.deepEqual([...full().matchAll(/^### (.+)$/gm)].map(m => m[1]), ['Ausgangssituation', 'Anforderungen', 'Akzeptanzkriterien', 'Abhängigkeiten', 'Tests', 'Abnahme']);
  assert.ok(!full().includes('[x]'));
  assert.ok(!full().includes('```'), 'no JSON in the file');
  assert.equal(testDefaults({ al: true }, 'de').length, 8);
  assert.match(testDefaults({ al: true }, 'de')[0], /AL-Projekt erfolgreich kompiliert/);
  assert.doesNotMatch(testDefaults({ al: false }, 'de').join(), /AL-Projekt/);
  assert.equal(testDefaults({ al: true, testApp: true, controlAddIn: true, harness: true }, 'en').length, 11);
  assert.equal(approvalDefaults(true, 'de').length, 9);
  assert.equal(approvalDefaults(false, 'de').length, 8);
});

test('JSON schema rejects what the model does not allow', () => {
  assert.deepEqual(validateTicket(ticket()), []);
  assert.equal(TICKET_SCHEMA.properties.schemaVersion.const, 1);
  for (const patch of [{ title: '' }, { title: 'a\nb' }, { requirements: [] }, { requirements: [{ text: '', completed: false }] }, { status: 'fertig' },
    { priority: 'P0' }, { createdAt: '16.12.2026' }, { id: 'AL' }, { schemaVersion: 2 }, { tests: [{ text: 'x' }] }, { externalId: 7 }, { extra: 1 }])
    assert.ok(validateTicket(ticket(patch)).length, JSON.stringify(patch));
  const missing = { ...ticket() }; delete missing.approval;
  assert.ok(validateTicket(missing).length);
});

test('Dates and vocabulary follow the file', () => {
  assert.equal(isoDate(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(formatDate('2026-12-16', 'de'), '16.12.2026');
  assert.equal(statusOf('zur prüfung'), 'in-review'); assert.equal(priorityOf('P1'), 'high'); assert.equal(priorityOf('Mittel'), 'normal');
  assert.deepEqual(detectConventions(''), DEFAULT_CONVENTIONS);
  const german = '## EXT-001 — Alt\n\n**Status:** Erledigt · **Priorität:** P0 · **Abhängigkeiten:** Keine\n\n### Konkrete TODOs\n- [x] a\n';
  assert.deepEqual(detectConventions(german), { ...DEFAULT_CONVENTIONS, status: 'de', priority: 'p' });
  assert.match(render({ status: 'open', priority: 'critical' }, detectConventions(german)), /\*\*Status:\*\* Offen {2}\n\*\*Priorität:\*\* P0/);
  const english = '## T-1 - x\nStatus: In Progress\nCreated: 2026-01-01\n\n### Requirements\n- [ ] a\n';
  assert.deepEqual(detectConventions(english), { language: 'en', status: 'en', priority: 'en', date: 'iso', separator: '-' });
});

test('Appending keeps every existing byte, the line endings and a byte order mark', () => {
  const block = render();
  for (const existing of ['', '# Tickets\n', '# T\n\n## AL-001 — a\n\ntext', '\uFEFF# T\r\n\r\n## AL-001 — a\r\n', '## AL-001 — a\n\n---\n', 'x\n\n\n']) {
    const next = appendTicket(existing, block);
    assert.ok(next.startsWith(existing), JSON.stringify(existing));
    assert.ok(parseTicketFile(next).some(item => item.id === 'AL-021'));
    if (existing.includes('\r\n')) assert.doesNotMatch(next, /(?<!\r)\n/);
    assert.doesNotMatch(next, /---\s+---/);
  }
  assert.ok(appendTicket('', block).startsWith('# Tickets\n\n<!--') && appendTicket('', block).includes('-->\n\n## AL-021'));
  assert.throws(() => appendTicket('```\noffen\n', block), /Codeblock/);
});

test('Progress counts requirement checkboxes only; without them there is no percentage', () => {
  const file = full().replace('- [ ] Neue Kundentabelle', '- [x] Neue Kundentabelle').replace('- [ ] AL-Projekt', '- [x] AL-Projekt').replace('- [ ] Nummern', '- [x] Nummern');
  assert.deepEqual(parseTicketFile(file)[0].progress, { done: 1, total: 2 });
  assert.equal(parseTicketFile('## V2-001 — alt\n\n- [x] irgendwas\n')[0].progress, undefined);
});

test('Editing changes only what differs, keeps checkbox states and unknown content', () => {
  const file = `# T\n\nVorwort bleibt.\n\n${full().replace('- [ ] Neue Kundentabelle', '- [x] Neue Kundentabelle')
    .replace('### Abhängigkeiten', '### Notizen des Agenten\nfrei  formatiert\n\n### Abhängigkeiten')}\n## AL-022 — Anderes\n\n### Anforderungen\n- [ ] x\n`;
  const [first, second] = parseTicketFile(file);
  const conventions = detectConventions(file);
  const save = changes => replaceTicket(file, first, current => editTicket(current, changes, '2027-01-02', conventions));
  const same = { title: first.title, sections: Object.fromEntries(['context', 'requirements', 'acceptance', 'dependencies', 'tests', 'approval'].map(key => [key, sectionInput(first, key)])) };
  assert.equal(save(same), file, 'no change, no new date');
  assert.equal(sectionInput(first, 'requirements'), '[x] Neue Kundentabelle erstellen\nKundenkarte implementieren');

  const status = save({ status: 'in-progress', priority: 'high' });
  assert.equal(status, file.replace('**Status:** Open', '**Status:** In Progress').replace('**Priorität:** Normal', '**Priorität:** High')
    .replace('**Zuletzt geändert:** 16.12.2026', '**Zuletzt geändert:** 02.01.2027'));

  const edited = save({ sections: { requirements: '[x] Neue Kundentabelle erstellen\nKundenkarte implementieren\nDrittes', acceptance: '', dependencies: 'neu' } });
  assert.match(edited, /- \[x\] Neue Kundentabelle erstellen\n- \[ \] Kundenkarte implementieren\n- \[ \] Drittes\n\n### Notizen des Agenten\nfrei {2}formatiert\n\n### Abhängigkeiten\nneu\n\n### Tests/);
  assert.ok(!edited.includes('### Akzeptanzkriterien'));
  assert.ok(edited.includes('**Erstellt am:** 16.12.2026') && edited.includes('## AL-021 — '));
  assert.ok(edited.endsWith(second.raw) && edited.startsWith('# T\n\nVorwort bleibt.\n\n'));
});

test('Editing an older one-line metadata ticket and adding missing sections', () => {
  const file = '## EXT-009 — Alt\r\n\r\n**Status:** Offen · **Priorität:** P1 · **Abhängigkeiten:** Keine\r\n\r\n### Beschreibung\r\nText\r\n\r\n---\r\n';
  const [old] = parseTicketFile(file);
  const next = replaceTicket(file, old, current => editTicket(current, { status: 'done', title: 'Neu', sections: { requirements: 'a', context: 'k' } }, '2026-12-16', detectConventions(file)));
  assert.ok(next.startsWith('## EXT-009 — Neu\r\n\r\n**Status:** Erledigt · **Priorität:** P1 · **Abhängigkeiten:** Keine\r\n'));
  assert.ok(next.includes('### Beschreibung\r\nText\r\n') && next.includes('**Zuletzt geändert:** 16.12.2026') && next.endsWith('---\r\n'));
  assert.doesNotMatch(next, /(?<!\r)\n/);
  const [parsed] = parseTicketFile(next);
  assert.equal(sectionInput(parsed, 'context'), 'k'); assert.equal(sectionInput(parsed, 'requirements'), 'a');
});

test('An untouched title with unusual spacing does not count as a change', () => {
  const file = '## AL-001 — Zwei  Leerzeichen\n\n### Anforderungen\n- [ ] a\n';
  const [found] = parseTicketFile(file);
  assert.equal(editTicket(found, { title: found.title }, '2027-01-01', DEFAULT_CONVENTIONS), found.raw);
});

test('Sections the form cannot rewrite stay with the editor; missing or doubled tickets are not written', () => {
  const file = '## AL-001 — a\n\n### Anforderungen\n- [ ] a\n  - [ ] Unterpunkt\n';
  const [found] = parseTicketFile(file);
  assert.equal(sectionInput(found, 'requirements'), undefined);
  assert.equal(editTicket(found, { sections: { requirements: 'x' } }, '2026-12-16', DEFAULT_CONVENTIONS), found.raw);
  assert.equal(replaceTicket(file.replace('[ ] a', '[x] a'), found, current => current.raw), file.replace('[ ] a', '[x] a'), 'the file as it is now is the base');
  assert.throws(() => replaceTicket('', found, () => ''), /nicht mehr/);
  assert.throws(() => replaceTicket('## AL-001 — x\n\n## AL-001 — y\n', found, () => ''), /mehrfach/);
  assert.throws(() => replaceTicket(`${file}\n\`\`\`\n`, found, () => ''), /Codeblock/);
});

test('Deleting removes exactly the chosen tickets and refuses anything unclear', () => {
  const head = '# Liste\n\nVorwort\n\n', one = '## AL-001 — a\n**Status:** Open\n\n---\n\n', two = '## AL-002 — b\ntext\n\n', notes = '## Notizen\nbleibt\n\n', three = '## AL-003 — c\n';
  const file = head + one + two + notes + three;
  const [a, b, c] = parseTicketFile(file);
  assert.equal(removeTickets(file, [b]), head + one + notes + three);
  assert.equal(removeTickets(file, [c, a]), head + two + notes);
  const crlf = file.replace(/\n/g, '\r\n');
  assert.equal(removeTickets(crlf, [parseTicketFile(crlf)[1]]), (head + one + notes + three).replace(/\n/g, '\r\n'));
  assert.throws(() => removeTickets(file.replace('text', 'neu'), [a, b]), /inzwischen geändert/);
  assert.throws(() => removeTickets(head + one, [b]), /nicht mehr/);
  assert.throws(() => removeTickets(`${file}\n${two}`, [b]), /mehrfach/);
  assert.throws(() => removeTickets(`${file}\n\`\`\`\n`, [a]), /Codeblock/);
});

test('Status column: a drop-down that only accepts its own values', () => {
  const rows = [{ key: '0:AL-001', id: 'AL-001', title: 'a', status: 'blocked', statusText: 'Blockiert' }, { key: '3:AL-002', id: 'AL-002', title: 'b', statusText: 'Wartet' }];
  const data = { scope, tickets: rows, search: '', statusFilter: '', priorityFilter: '', duplicates: [] };
  const page = ticketListPage(data);
  const [second, first] = page.blocks.find(block => block.kind === 'rows').rows.map(row => row.cells[0].choice);
  assert.equal(first.id, 'rowStatus:0:AL-001');
  assert.equal(first.options.find(option => option.selected).id, 'blocked');
  assert.deepEqual(second.options.find(option => option.selected), { id: '', label: 'Wartet', selected: true });
  const S = 'abcdef0123456789abcdef0123456789', set = (id, value) => parseClientMessage({ session: S, type: 'set', id, value }, page, S);
  assert.ok(set(first.id, 'done'));
  assert.equal(set(first.id, 'gelöscht'), undefined);
  assert.equal(set('rowStatus:9:AL-009', 'done'), undefined);
  const locked = ticketListPage({ ...data, unclosed: true }).blocks.find(block => block.kind === 'rows').rows;
  assert.ok(locked.every(row => !row.cells[0].choice), 'no drop-down while nothing may be written');
});

test('The real ticket files of this repository are read without loss', () => {
  for (const [name, id] of [['TODO.md', 'EXT-001'], ['TODO2.md', 'V2-001'], ['resources/templates/agent-docs/TODO.md', 'AL-001']]) {
    const text = fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
    const tickets = parseTicketFile(text);
    assert.ok(tickets.some(item => item.id === id), name);
    for (const item of tickets) {
      assert.ok(text.includes(item.raw));
      assert.equal(editTicket(item, { title: item.title }, '2027-01-01', detectConventions(text)), item.raw, item.id);
    }
    assert.ok(appendTicket(text, render()).startsWith(text));
  }
});

const scope = { projects: [], project: 'p', folders: [{ id: '', label: '(Projektstamm)' }], folder: '', files: ['TODO.md'], file: 'TODO.md' };
const form = (patch = {}) => ticketFormPage({ scope, values: emptyForm(), errors: {}, revision: 1, mode: 'local', nextId: 'AL-001', prefix: 'AL',
  defaults: { tests: ['t'], approval: ['a'] }, preview: 'P', ...patch });
const walk = blocks => blocks.flatMap(block => [block, ...(block.kind === 'group' ? walk(block.blocks) : [])]);

test('Form: one page, required marks, collapsed extras, external field only in external mode', () => {
  const page = form();
  const fields = walk(page.blocks).filter(block => block.kind === 'field');
  assert.deepEqual(fields.map(block => block.id), ['title', 'requirements', 'context', 'acceptance', 'dependencies', 'tests', 'approval']);
  assert.deepEqual(fields.filter(block => block.required).map(block => block.id), ['title', 'requirements']);
  assert.ok(walk(page.blocks).filter(block => block.kind === 'group').every(group => group.collapsed));
  assert.equal(page.steps, undefined);
  assert.equal(page.actions[0].label, 'Create Ticket');
  assert.ok(walk(form({ mode: 'external' }).blocks).some(block => block.id === 'externalId'));
  const S = 'abcdef0123456789abcdef0123456789';
  const long = 'x'.repeat(20000);
  assert.ok(parseClientMessage({ session: S, type: 'set', id: 'requirements', value: long }, page, S), 'large pasted input is accepted');
  assert.equal(parseClientMessage({ session: S, type: 'set', id: 'title', value: long }, page, S), undefined);
});

test('Overview: search, status and priority filter, progress and actions', () => {
  const rows = [
    { key: '0:AL-001', id: 'AL-001', title: 'Kunden', status: 'open', priority: 'high', statusText: 'Open', priorityText: 'High', progress: { done: 1, total: 3 } },
    { key: '9:AL-002', id: 'AL-002', title: 'Berichte', status: 'done', priority: 'low', statusText: 'Done' }
  ];
  assert.deepEqual(filterTickets(rows, 'al-002', '', '').map(row => row.id), ['AL-002']);
  assert.deepEqual(filterTickets(rows, 'kund', 'open', 'high').map(row => row.id), ['AL-001']);
  assert.deepEqual(filterTickets(rows, '', 'done', 'high'), []);
  const page = ticketListPage({ scope, tickets: rows, search: '', statusFilter: '', priorityFilter: '', duplicates: [] });
  const list = page.blocks.find(block => block.kind === 'rows');
  assert.equal(list.rows[1].cells[2].progress, 33);
  assert.equal(list.rows[0].cells[2].progress, undefined);
  assert.equal(list.rows[1].cells[1].text, 'High');
  const S = 'abcdef0123456789abcdef0123456789';
  assert.ok(parseClientMessage({ session: S, type: 'action', id: 'view:0:AL-001' }, page, S), 'one click on the row');
  assert.equal(parseClientMessage({ session: S, type: 'action', id: 'view:0:AL-999' }, page, S), undefined);
});

const agentFile = '## AL-001 — T\n**Status:** Open  \n**Zuletzt geändert:** 16.12.2026\nModul: kunden\n\n### Anforderungen\n- [ ] a\n  - [ ] unter\n- [x] b\n\n### Notizen\n```\n- [ ] im Code\n```\n- [ ] a\n\n---\n\n## AL-002 — U\n\n### Anforderungen\n- [ ] a\n';

test('Detail view: every section, every checkbox outside code blocks', () => {
  const [first] = parseTicketFile(agentFile);
  const sections = ticketSections(first);
  assert.deepEqual(sections.map(section => section.title), ['', 'Anforderungen', 'Notizen']);
  assert.equal(sections[0].parts[0].text, 'Modul: kunden', 'metadata is not repeated');
  assert.deepEqual(checkLines(first).map(item => [item.text, item.checked, item.depth]), [['a', false, 0], ['unter', false, 1], ['b', true, 0], ['a', false, 0]]);
  assert.equal(new Set(checkLines(first).map(item => item.key)).size, 4);
});

test('Ticking changes one box and the date; a repeated or outdated click does nothing wrong', () => {
  const [first] = parseTicketFile(agentFile);
  const unter = checkLines(first)[1];
  const next = tickTicket(first, unter.key, true, '2027-01-01', DEFAULT_CONVENTIONS);
  assert.equal(next, first.raw.replace('  - [ ] unter', '  - [x] unter').replace('16.12.2026', '01.01.2027'));
  assert.equal(tickTicket(first, unter.key, false, '2027-01-01', DEFAULT_CONVENTIONS), first.raw);
  assert.throws(() => tickTicket(first, '0:unbekannt', true, '2027-01-01', DEFAULT_CONVENTIONS), /geändert oder entfernt/);
  // Lines added above by an agent do not move the click to another box.
  const [shifted] = parseTicketFile(agentFile.replace('- [ ] a\n', '- [ ] neu\n- [ ] a\n'));
  assert.ok(tickTicket(shifted, unter.key, true, '2027-01-01', DEFAULT_CONVENTIONS).includes('  - [x] unter'));
});

const base = '## AL-001 — T\n**Status:** Open\n\n### Anforderungen\n- [ ] a\n- [ ] b\n\n### Abhängigkeiten\nalt\n';
const inputs = text => ticketInputs(parseTicketFile(text)[0]);
const merge = (mine, file) => {
  const before = inputs(base);
  return rebase(before.values, { ...before.values, ...mine }, before.fields, inputs(file));
};

test('Three-way merge: foreign changes are taken over, own input stays, real conflicts are named', () => {
  const ticked = base.replace('- [ ] b', '- [x] b');
  let result = merge({ title: 'Mein Titel' }, ticked.replace('**Status:** Open', '**Status:** Done'));
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.values.title, 'Mein Titel');
  assert.equal(result.values.requirements, 'a\n[x] b');
  assert.equal(result.values.status, 'done');

  result = merge({ requirements: 'a\nb\nc' }, ticked);
  assert.deepEqual(result.conflicts, [], 'a ticked box merges into an extended list');
  assert.equal(result.values.requirements, 'a\n[x] b\nc');

  result = merge({ requirements: 'a\nb umformuliert' }, ticked);
  assert.deepEqual(result.conflicts, ['requirements'], 'ticked item was reworded here');
  assert.equal(result.values.requirements, 'a\nb umformuliert');

  result = merge({ dependencies: 'meins', title: 'Gleich' }, base.replace('alt', 'fremd').replace('— T', '— Gleich'));
  assert.deepEqual(result.conflicts, ['dependencies']);
  assert.equal(result.values.dependencies, 'meins');
  assert.equal(result.before.dependencies, 'alt', 'still counts as not yet saved');

  result = merge({ requirements: 'a' }, base.replace('- [ ] b', '  - [ ] b'));
  assert.deepEqual(result.conflicts, ['requirements'], 'no longer representable in the form');
});

test('Detail page: option sets for status and priority, checkbox ids ask for the other state', () => {
  const [first] = parseTicketFile(agentFile);
  const data = { ticket: { key: '0:AL-001', id: 'AL-001', title: 'T', status: 'open', statusText: 'Open' }, file: 'TODO.md', sections: ticketSections(first) };
  const page = ticketDetailPage(data);
  const S = 'abcdef0123456789abcdef0123456789';
  const box = walk(page.blocks).find(block => block.kind === 'checks').items[0];
  assert.match(box.id, /^check:1:0:/);
  assert.ok(parseClientMessage({ session: S, type: 'action', id: box.id }, page, S));
  assert.ok(parseClientMessage({ session: S, type: 'set', id: 'setStatus', value: 'done' }, page, S));
  assert.equal(parseClientMessage({ session: S, type: 'set', id: 'setStatus', value: 'Fast fertig' }, page, S), undefined, 'no free text');
  assert.equal(parseClientMessage({ session: S, type: 'set', id: 'setPriority', value: 'P1' }, page, S), undefined);
  const locked = ticketDetailPage({ ...data, unclosed: true });
  assert.equal(parseClientMessage({ session: S, type: 'action', id: box.id }, locked, S), undefined);
});

test('Ticket format: the file hint is no ticket, the documented example is one, instructions are only appended', () => {
  const { fileHint, formatSection, appendFormat, hasTicketFormat } = require('../out/core/tickets/format');
  assert.equal(fileHint().split('\n').filter(line => /^(#|- \[)/.test(line)).length, 0);
  assert.equal(parseTicketFile(appendTicket('', render())).length, 1);
  const example = formatSection().split('```markdown\n')[1].split('\n```')[0];
  const [parsed] = parseTicketFile(example);
  assert.deepEqual([parsed.id, parsed.status, parsed.priority, parsed.createdText, parsed.updatedText], ['AL-012', 'open', 'normal', '31.01.2027', '31.01.2027']);
  for (const existing of ['', '# A\n', 'ohne Zeilenende', '# A\r\n\r\nText\r\n']) {
    const next = appendFormat(existing);
    assert.ok(next.startsWith(existing) && hasTicketFormat(next), existing);
    assert.equal(appendFormat(next), next, 'only once');
    if (existing.includes('\r')) assert.ok(!/[^\r]\n/.test(next));
  }
});

test('Dates of a ticket file and the date filter', () => {
  const { parseDate } = require('../out/core/tickets/model');
  assert.equal(parseDate('16.12.2026'), '2026-12-16');
  assert.equal(parseDate('2026-12-16 14:00'), '2026-12-16');
  for (const bad of [undefined, '', 'gestern', '16.13.2026', '1.2.26']) assert.equal(parseDate(bad), undefined, String(bad));
  const row = (id, created, updated) => ({ key: id, id, title: id, ...(created ? { created } : {}), ...(updated ? { updated } : {}) });
  const rows = [row('A-1', '2026-01-10', '2026-02-01'), row('A-2', '2026-03-01'), row('A-3')];
  const none = { createdFrom: '', createdTo: '', updatedFrom: '', updatedTo: '' };
  const ids = dates => filterTickets(rows, '', '', '', { ...none, ...dates }).map(item => item.id);
  assert.deepEqual(ids({}), ['A-1', 'A-2', 'A-3']);
  assert.deepEqual(ids({ createdFrom: '2026-01-10', createdTo: '2026-01-10' }), ['A-1'], 'limits included');
  assert.deepEqual(ids({ updatedFrom: '2026-01-01' }), ['A-1']);
  const page = ticketListPage({ scope: { projects: [], project: '', folders: [], folder: '', files: ['TODO.md'], file: 'TODO.md' }, tickets: rows, search: '', statusFilter: '', priorityFilter: '', duplicates: [] });
  const set = value => parseClientMessage({ type: 'set', id: 'createdFrom', value, session: 's' }, page, 's');
  assert.ok(set('2026-01-01') && set(''));
  assert.equal(set('1.1.2026'), undefined);
  assert.equal(parseClientMessage({ type: 'action', id: 'view:A-1', session: 's' }, page, 's').id, 'view:A-1');
});
