const test = require('node:test');
const assert = require('node:assert/strict');
const { detectAgents, defaultAgent, sendLabel, agentOption } = require('../out/core/agents/model');
const { dependencyIds, planSelection, codexComment, workingRules } = require('../out/core/agents/dispatch');
const { parseTicketFile } = require('../out/core/tickets/parser');
const { buildContextPackage, shareSections } = require('../out/core/context/package');
const { combineTickets, parseTickets } = require('../out/core/context/ticket');
const { buildProjectIndex } = require('../out/core/intelligence/index');
const { ticketListPage, ticketDetailPage } = require('../out/core/ui/tickets');
const { parseClientMessage } = require('../out/core/ui/protocol');

const COMMANDS = ['chatgpt.implementTodo', 'workbench.action.chat.newChat', 'workbench.action.chat.open', 'claude-vscode.primaryEditor.open'];
const facts = (patch = {}) => ({ commands: new Set(COMMANDS), vscodeVersion: '1.147.0', chatDisabled: false,
  extensions: new Map([['openai.chatgpt', '26.1'], ['github.copilot-chat', '0.75'], ['anthropic.claude-code', '2.1']]), ...patch });

test('Agents: only installed ones; a missing interface is named; detection never invents support', () => {
  assert.deepEqual(detectAgents(facts({ extensions: new Map() })), []);
  assert.deepEqual(detectAgents(facts()).map(agent => [agent.id, agent.level, agent.verified, agent.problem]),
    [['codex', 'auto', true, undefined], ['copilot', 'auto', true, undefined], ['claude', 'prefill', true, undefined]]);
  const old = detectAgents(facts({ commands: new Set(['claude-vscode.primaryEditor.open']), vscodeVersion: '1.90.0' }));
  assert.match(old[0].problem, /26\.1 bietet die benötigte Schnittstelle nicht/);
  assert.ok(old[1].problem && !old[2].problem, 'one broken agent does not block another');
  assert.match(detectAgents(facts({ chatDisabled: true }))[1].problem, /abgeschaltet/);
});

test('Agent choice: last successful one, else one that starts by itself; a prefill agent is never silent', () => {
  const all = detectAgents(facts());
  assert.equal(defaultAgent(all).id, 'codex');
  assert.equal(defaultAgent(all, '', 'copilot').id, 'copilot');
  assert.equal(defaultAgent(all, 'claude', 'copilot').id, 'claude');
  assert.equal(defaultAgent(all, '', 'gone').id, 'codex');
  const claude = detectAgents(facts({ extensions: new Map([['anthropic.claude-code', '2']]) }));
  assert.equal(sendLabel(defaultAgent(claude)), 'In Claude Code vorbereiten');
  assert.doesNotMatch(agentOption(all[1]), /erprobt/);
  assert.match(agentOption({ ...all[1], verified: false }), /noch nicht erprobt/);
});

const file = [
  '## AL-001 — Basis\n**Status:** Open\n\n### Anforderungen\n- [ ] a\n',
  '## AL-002 — Aufbau\n**Status:** Open\n**Abhängigkeiten:** AL-001, AL-099\n\n### Anforderungen\n- [ ] b\n',
  '## AL-003 — Fertig\n**Status:** Done\n',
  '## AL-004 — Liste\n**Status:** Open\n\n### Abhängigkeiten\nAL-003 und Tabelle Customer 18\n'
].join('\n---\n\n');

test('Selection: dependencies first, unmet ones and finished tickets stop the hand-over', () => {
  const tickets = parseTicketFile(file);
  assert.deepEqual(dependencyIds(tickets[1]), ['AL-1', 'AL-99']);
  assert.deepEqual(planSelection(tickets, ['AL-002', 'AL-001']).tickets.map(item => item.id), ['AL-001', 'AL-002']);
  assert.deepEqual(planSelection(tickets, ['AL-002', 'AL-001']).problems, []);
  assert.match(planSelection(tickets, ['AL-002']).problems[0], /AL-002 benötigt AL-001/);
  assert.deepEqual(planSelection(tickets, ['AL-004']).problems, [], 'a finished prerequisite is met');
  assert.match(planSelection(tickets, ['AL-003']).problems[0], /erledigt/);
  assert.equal(planSelection(tickets, []).problems.length, 1);
  const circle = parseTicketFile('## A-1 — x\nDependencies: A-2\n\n## A-2 — y\nDependencies: A-1\n');
  assert.equal(planSelection(circle, ['A-1', 'A-2']).tickets.length, 2);
});

const list = '\n\n### Tests\n- [ ] AL-Projekt erfolgreich kompiliert.\n- [ ] Regressionen geprüft.';
const two = parseTickets(`## AL-001 — Eins\n**Status:** Open\n\n### Akzeptanzkriterien\n- [ ] nur eins${list}\n\n---\n\n## AL-002 — Zwei\n\n### Akzeptanzkriterien\n- [ ] nur zwei${list}\n\n---\n`);
const input = (patch = {}) => ({ ticket: combineTickets(two), modules: [], index: buildProjectIndex({ files: [], alSources: [], apps: [], modules: [], complete: true, issues: [] }),
  documents: { 'AGENTS.md': 'AGENTS-INHALT '.repeat(200), 'docs/CONVENTIONS.md': 'KONVENTION '.repeat(200), 'docs/PROJECT.md': 'PROJEKT '.repeat(200) }, ...patch });

test('Context: identical lists of several tickets appear once, criteria stay complete', () => {
  const shared = shareSections(combineTickets(two).body);
  assert.equal(shared.shared, 1);
  assert.equal(shared.text.match(/Regressionen geprüft/g).length, 1);
  for (const part of ['nur eins', 'nur zwei', 'Für jedes dieser Tickets gleich', 'AL-001: Eins', 'AL-002: Zwei']) assert.ok(shared.text.includes(part), part);
  const different = shareSections(combineTickets(parseTickets('## A-1 — a\n### Tests\n- [ ] x\n\n## A-2 — b\n### Tests\n- [x] x\n')).body);
  assert.equal(different.shared, 0, 'a ticked box is not the same');
});

test('Context for an agent: documents are referenced, self-loaded instructions not repeated', () => {
  const full = buildContextPackage(input()), lean = buildContextPackage(input({ reference: { loaded: ['AGENTS.md'] } }));
  assert.ok(full.text.includes('AGENTS-INHALT') && full.text.includes('KONVENTION'));
  assert.ok(!/AGENTS-INHALT|KONVENTION|PROJEKT /.test(lean.text));
  assert.ok(!lean.text.includes('- AGENTS.md'));
  assert.match(lean.text, /Pflicht\):\n- docs\/CONVENTIONS\.md/);
  assert.match(lean.text, /Nur bei Bedarf lesen:\n- docs\/PROJECT\.md/);
  for (const part of ['nur eins', 'nur zwei', 'Regressionen geprüft', 'Auftrag:']) assert.ok(lean.text.includes(part), part);
  assert.ok(lean.text.length < full.text.length / 3);
  assert.ok(buildContextPackage(input({ reference: { loaded: [] } })).text.includes('- AGENTS.md'));
});

test('Prompt additions keep the ticket file and never ask for Done', () => {
  assert.match(codexComment('X'), /Ticketdatei und Tickets bleiben erhalten[\s\S]*\n\nX$/);
  assert.match(workingRules(true, 'App/TODO.md'), /App\/TODO\.md[\s\S]*„Done“ setzt nur der Mensch/);
});

test('Ticket list: choosing and sending exists only as offered on the page', () => {
  const scope = { projects: [], project: 'p', folders: [], folder: '', files: ['TODO.md'], file: 'TODO.md' };
  const rows = [{ key: '0:AL-001', id: 'AL-001', title: 'a', status: 'open' }, { key: '3:AL-002', id: 'AL-002', title: 'b', status: 'done' }];
  const agents = detectAgents(facts());
  const base = { scope, tickets: rows, search: '', statusFilter: '', priorityFilter: '', duplicates: [] };
  const page = selected => ticketListPage({ ...base, send: { agents, agent: agents[0], selected } });
  const S = 'abcdef0123456789abcdef0123456789', act = (on, id) => parseClientMessage({ session: S, type: 'action', id }, on, S);
  assert.ok(act(page([]), 'pick:1:AL-001'));
  assert.ok(act(page([]), 'pick:1:AL-002'), 'a finished ticket can be chosen, for deleting');
  assert.equal(act(page([]), 'delete'), undefined, 'nothing chosen, nothing to delete');
  assert.equal(act(page(['AL-002']), 'send'), undefined, 'a finished ticket is not handed over');
  assert.ok(act(page(['AL-002']), 'delete'));
  assert.equal(page(['AL-001', 'AL-002']).actions[0].label, 'Send to Agent · Codex', 'only the open ticket counts for sending');
  assert.ok(page(['AL-001', 'AL-002']).actions.some(action => action.label === 'Löschen (2)'));
  assert.equal(act(page([]), 'send'), undefined, 'nothing chosen, nothing to send');
  assert.ok(act(page(['AL-001']), 'send'));
  const chosen = page(['AL-001']);
  assert.equal(chosen.actions[0].label, 'Send to Agent · Codex');
  assert.equal(chosen.blocks.find(block => block.id === 'agent').options.length, 3);
  assert.equal(ticketListPage({ ...base, send: { agents: [agents[0]], agent: agents[0], selected: ['AL-001'] } }).blocks.find(block => block.id === 'agent'), undefined);
  assert.equal(ticketListPage({ ...base, send: { agents: [], selected: ['AL-001'] } }).actions[0].disabled, true);
  assert.equal(ticketListPage(base).blocks.find(block => block.kind === 'rows').rows[0].pick, undefined);
  const detail = ticketDetailPage({ ticket: rows[0], file: 'TODO.md', sections: [], send: { agents, agent: agents[0], selected: ['AL-001'] } });
  assert.ok(act(detail, 'send'));
});
