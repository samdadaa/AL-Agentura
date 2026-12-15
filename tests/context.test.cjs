const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTickets, combineTickets, ticketLabel } = require('../out/core/context/ticket');
const { buildContextPackage, STANDARD_PATH } = require('../out/core/context/package');
const { detectDrift, inputFingerprint } = require('../out/core/context/drift');
const { ADAPTERS, handoffPrompt } = require('../out/core/context/handoff');
const { composeArchitecture, marked } = require('../out/core/architecture/generate');
const { buildProjectIndex } = require('../out/core/intelligence/index');
const { validateSpec } = require('../out/core/architecture/spec');
const { fixture, templates, gitignore } = require('./generated.cjs');

const documents = spec => Object.fromEntries(composeArchitecture(spec, templates, gitignore).files.filter(f => f.path.endsWith('.md')).map(f => [f.path, f.content]));
const index = (spec, files = []) => buildProjectIndex({ complete: true, files, apps: [{ path: '' }], modules: spec.modules.map(m => ({ name: m.name, path: `src/${m.name}` })),
  alSources: files.filter(f => f.endsWith('.al')).map(path => ({ path, text: 'codeunit 1 X {}' })) });
const tickets = parseTickets('# T\n\nintro\n\n## T-001 — Abrechnung\n\nModul: billing\nBetrag prüfen.\n\n## T-002: Messung\n\nModul: metering\n');

test('Tickets are separate and carry their modules', () => {
  assert.deepEqual(tickets.map(t => [t.id, t.title, t.modules]), [['T-001', 'Abrechnung', ['billing']], ['T-002', 'Messung', ['metering']]]);
});

test('Two tickets of different modules get different context with all mandatory rules', () => {
  const spec = fixture('billing'), files = ['src/Billing/a.al', 'src/Metering/b.al', 'src/Payments/c.al', 'src/Shared/d.al'];
  const build = (ticket, modules) => buildContextPackage({ ticket, modules, documents: documents(spec), index: index(spec, files), spec });
  const one = build(tickets[0], ['billing']), two = build(tickets[1], ['metering']);
  assert.ok(one.included.includes('AGENTS.md') && two.included.includes('AGENTS.md'));
  assert.ok(one.included.includes('docs/modules/billing.md') && one.included.includes('docs/modules/shared.md'));
  assert.ok(!two.included.includes('docs/modules/billing.md') && two.included.includes('docs/modules/metering.md'));
  assert.deepEqual(one.sourcePaths, ['src/Billing/a.al', 'src/Metering/b.al', 'src/Shared/d.al']);
  assert.deepEqual(two.sourcePaths, ['src/Metering/b.al', 'src/Shared/d.al']);
  assert.doesNotMatch(one.text, /Payments\/c\.al|## Ticket T-002/);
  assert.equal(build(tickets[0], ['billing']).text, one.text, 'stable');
});

test('UI tickets of ControlAddIn projects include the standard; budget never cuts mandatory content', () => {
  const spec = fixture('addin');
  const addInIndex = buildProjectIndex({ complete: true, files: ['src/w.al'], apps: [{ path: '' }], modules: [], alSources: [{ path: 'src/w.al', text: 'controladdin W\n{}' }] });
  const ui = { id: 'T-1', title: 'Dashboard-Filter', body: 'UI anpassen', modules: [] };
  const value = buildContextPackage({ ticket: ui, modules: [], documents: documents(spec), index: addInIndex, spec, budget: 100 });
  assert.ok(value.included.includes(STANDARD_PATH) && value.included.includes('AGENTS.md'));
  assert.match(value.text, /CA-07/);
  assert.ok(value.warnings.some(w => /Budget/.test(w)));
  assert.ok(value.omitted.length > 0 && value.text.includes('Ausgelassen:'));
  const backend = buildContextPackage({ ticket: { ...ui, title: 'Buchungslogik', body: 'AL' }, modules: [], documents: documents(spec), index: addInIndex, spec });
  assert.ok(!backend.included.includes(STANDARD_PATH));
  const pure = buildContextPackage({ ticket: ui, modules: [], documents: documents(fixture('small')), index: index(fixture('small')) });
  assert.doesNotMatch(pure.text, /CA-0/);
});

test('Duplicates, secrets, unknown modules and missing sources are visible', () => {
  const spec = fixture('small');
  const docs = { 'AGENTS.md': 'rules', 'docs/CONVENTIONS.md': 'rules', 'docs/PROJECT.md': 'api_key: "abcdefghij"' };
  const value = buildContextPackage({ ticket: tickets[0], modules: ['ghost'], documents: docs, index: index(spec) });
  assert.deepEqual(value.omitted.map(o => o.path), ['docs/CONVENTIONS.md', 'docs/PROJECT.md']);
  assert.doesNotMatch(value.text, /abcdefghij/);
  assert.deepEqual(value.missing, ['Modul ghost', 'docs/engineering/AL_STANDARD.md']);
  assert.equal(value.measurement.files, 1);
  assert.match(value.measurement.tokens.method, /Schätzung/);
});

test('Drift distinguishes current, stale, edited, unmanaged and missing', () => {
  const file = (path, body) => ({ path, content: marked(body) });
  const expected = [file('a.md', 'A'), file('b.md', 'B2'), file('c.md', 'C'), file('d.md', 'D'), file('e.md', 'E'), { path: 'x.json', content: '{}' }];
  const states = detectDrift(expected, { 'a.md': marked('A').replace(/\n/g, '\r\n'), 'b.md': marked('B1'), 'c.md': marked('C') + 'mine', 'd.md': 'own' });
  assert.deepEqual(states.map(s => s.state), ['current', 'stale', 'edited', 'unmanaged', 'missing']);
  assert.equal(inputFingerprint({ b: '2', a: '1' }), inputFingerprint({ a: '1', b: '2' }));
  assert.notEqual(inputFingerprint({ a: '1' }), inputFingerprint({ a: '2' }));
  const before = validateSpec({ schemaVersion: 1, name: 'P', layout: 'modular', modules: [{ name: 'A' }] });
  const after = validateSpec({ ...before, modules: [{ name: 'A' }, { name: 'B' }] });
  const changed = detectDrift(composeArchitecture(after, templates, gitignore).files, documents(before)).filter(d => !['current', 'unmanaged'].includes(d.state)).map(d => d.path);
  assert.deepEqual(changed.sort(), ['docs/ARCHITECTURE.md', 'docs/modules/INDEX.md', 'docs/modules/b.md']);
});

test('Hand-off is vendor neutral; adapters only point to AGENTS.md', () => {
  assert.match(handoffPrompt('T-007'), /ausschließlich Ticket T-007/);
  for (const adapter of ADAPTERS) { assert.ok(adapter.content.length < 200 && adapter.content.includes('AGENTS.md')); assert.match(adapter.note, /nicht geprüft/); }
});

test('The usage report separates mandatory, optional, duplicate and dropped content without claiming savings', () => {
  const { buildContextPackage, describeContext } = require('../out/core/context/package');
  const documents = { 'AGENTS.md': 'A'.repeat(400), 'docs/engineering/AL_STANDARD.md': 'B'.repeat(400), 'docs/QUALITY.md': 'C'.repeat(5000),
    'docs/PROJECT.md': 'A'.repeat(400) };
  const value = buildContextPackage({ ticket: { id: 'T-1', title: 'Export', body: 'AL', modules: [] }, modules: [], documents, budget: 1000,
    index: { addIns: [], modules: [], objects: [], tests: [], issues: [] } });
  assert.deepEqual(value.usage.mandatory, { files: 2, characters: 800 });
  assert.deepEqual([value.usage.optional.files, value.usage.duplicates, value.usage.droppedForBudget.characters], [0, 1, 5000]);
  assert.ok(value.usage.overflow > 0);
  const text = describeContext(value).join('\n');
  assert.match(text, /nie gekürzt[\s\S]*überschritten um[\s\S]*unbekannt[\s\S]*keine nachgewiesene Einsparung/);
});

test('Several chosen tickets become one package with one order and one prompt', () => {
  const chosen = combineTickets(tickets);
  assert.deepEqual(chosen.ids, tickets.map(ticket => ticket.id));
  assert.equal(ticketLabel(chosen.ids), `${tickets.length} Tickets (${tickets[0].id} … ${tickets.at(-1).id})`);
  assert.ok(tickets.every(ticket => chosen.body.includes(`### ${ticket.id}:`)));
  assert.equal(combineTickets([tickets[0]]), tickets[0], 'one ticket stays as it is');
  assert.match(handoffPrompt(chosen.ids), /diese Tickets aus TODO\.md.*ohne Zwischenabnahmen/);
  assert.match(handoffPrompt(Array.from({ length: 40 }, (_, i) => `T-${String(i + 1).padStart(3, '0')}`)), /T-001 bis T-040, 40 Stück/);
  const spec = fixture('billing'), files = ['src/Billing/a.al', 'src/Metering/b.al'];
  const value = buildContextPackage({ ticket: chosen, modules: ['billing', 'metering'], documents: documents(spec), index: index(spec, files), spec });
  assert.match(value.text, /Bearbeite ausschließlich diese 2 Tickets, in dieser Reihenfolge und selbstständig ohne Zwischenabnahmen: T-001, T-002/);
  assert.match(value.text, /### T-001: Abrechnung[\s\S]*### T-002: Messung/);
});
