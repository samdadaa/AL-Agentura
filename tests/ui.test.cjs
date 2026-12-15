const test = require('node:test');
const assert = require('node:assert/strict');
const { parseClientMessage, MAX_FIELD } = require('../out/core/ui/protocol');
const { homePage, nextStep, HOME_COMMANDS } = require('../out/core/ui/home');
const { renderShell } = require('../out/core/ui/shell');

const page = {
  id: 'p', title: 'T', steps: [{ id: 'one', title: 'Eins', state: 'current' }],
  blocks: [
    { kind: 'choice', id: 'mode', label: 'Art', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }] },
    { kind: 'group', title: 'G', blocks: [
      { kind: 'multi', id: 'f', label: 'F', options: [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }, { id: 'z', label: 'Z', disabled: true }] },
      { kind: 'field', id: 'goal', label: 'Ziel', value: '' },
      { kind: 'cards', cards: [{ id: 'module.up:billing', icon: 'list', title: 'Hoch', text: '' }, { id: 'locked', icon: 'list', title: 'L', text: '', disabled: true }] }] }
  ],
  actions: [{ id: 'next', label: 'Weiter' }, { id: 'off', label: 'Aus', disabled: true }]
};
const S = 'abcdef0123456789abcdef0123456789';
const parse = (message, current = page) => parseClientMessage({ session: S, ...message }, current, S);

test('Client messages are accepted only when they match the page on screen', () => {
  assert.deepEqual(parse({ type: 'set', id: 'mode', value: 'a' }), { type: 'set', id: 'mode', value: 'a' });
  assert.deepEqual(parse({ type: 'set', id: 'f', value: ['x', 'y'] }), { type: 'set', id: 'f', value: ['x', 'y'] }, 'inside a group');
  assert.deepEqual(parse({ type: 'set', id: 'f', value: [] }), { type: 'set', id: 'f', value: [] });
  assert.deepEqual(parse({ type: 'set', id: 'goal', value: 'Zeile 1\nZeile 2\täß' }), { type: 'set', id: 'goal', value: 'Zeile 1\nZeile 2\täß' });
  assert.deepEqual(parse({ type: 'action', id: 'next' }), { type: 'action', id: 'next' });
  assert.deepEqual(parse({ type: 'action', id: 'module.up:billing' }), { type: 'action', id: 'module.up:billing' }, 'card inside a group');
  assert.deepEqual(parse({ type: 'step', id: 'one' }), { type: 'step', id: 'one' });
});

test('Unknown, disabled, malformed, oversized or stale messages are dropped', () => {
  const bad = [
    { type: 'set', id: 'mode', value: 'b' }, { type: 'set', id: 'mode', value: 'zzz' }, { type: 'set', id: 'mode', value: ['a'] }, { type: 'set', id: 'nope', value: 'a' },
    { type: 'set', id: 'f', value: ['x', 'x'] }, { type: 'set', id: 'f', value: ['z'] }, { type: 'set', id: 'f', value: ['q'] }, { type: 'set', id: 'f', value: 'x' }, { type: 'set', id: 'f', value: [1] },
    { type: 'set', id: 'goal', value: 'a'.repeat(MAX_FIELD + 1) }, { type: 'set', id: 'goal', value: 'a\u0000b' }, { type: 'set', id: 'goal', value: 5 },
    { type: 'action', id: 'off' }, { type: 'action', id: 'locked' }, { type: 'action', id: 'x' }, { type: 'step', id: 'two' },
    { type: 'delete', id: 'next' }, { type: 'action' }, { type: 'action', id: '' }, { type: 'action', id: 'a'.repeat(121) }
  ];
  for (const message of bad) assert.equal(parse(message), undefined, JSON.stringify(message).slice(0, 80));
  assert.equal(parseClientMessage({ type: 'action', id: 'next', session: 'other' }, page, S), undefined, 'wrong session');
  assert.equal(parseClientMessage({ type: 'action', id: 'next' }, page, S), undefined, 'no session');
  for (const raw of [null, undefined, 'x', 5, [], [{ type: 'action', id: 'next', session: S }]]) assert.equal(parseClientMessage(raw, page, S), undefined);
  assert.equal(parse({ type: 'action', id: 'next' }, { ...page, busy: 'Läuft' }), undefined, 'nothing is accepted while busy');
  assert.equal(parse({ type: 'set', id: 'mode', value: 'a' }, { ...page, blocks: [] }), undefined, 'the option vanished with the page');
});

test('The overview names the next step and locks what cannot work yet', () => {
  const state = { folder: true, project: 'Demo', structure: false, trusted: true, alInstalled: true };
  assert.equal(nextStep({ ...state, folder: false, project: undefined }), 'open-folder');
  assert.equal(nextStep({ ...state, project: undefined }), 'create-project');
  assert.equal(nextStep(state), 'complete');
  assert.equal(nextStep({ ...state, structure: true }), 'context');
  const cards = status => homePage(status).blocks.find(block => block.kind === 'cards').cards;
  const complete = cards(state).find(card => card.id === 'complete');
  assert.equal(complete.primary, true); assert.equal(complete.disabled, undefined);
  const restricted = cards({ ...state, trusted: false });
  assert.equal(restricted.find(card => card.id === 'gates').disabled, true);
  assert.match(restricted.find(card => card.id === 'gates').reason, /eingeschränkten Modus/);
  const none = cards({ folder: false, structure: false, trusted: true, alInstalled: true });
  assert.ok(none.find(card => card.id === 'open-folder'));
  assert.ok(['complete', 'improve', 'context', 'drift', 'gates'].every(id => none.find(card => card.id === id).disabled));
  assert.equal(homePage({ ...state, alInstalled: false }).blocks.some(block => block.kind === 'callout' && block.title === 'AL Language fehlt'), true);
  // Every card id maps to a command; the client cannot name one.
  for (const card of [...none, ...cards(state)]) assert.ok(HOME_COMMANDS[card.id], card.id);
  assert.ok(Object.values(HOME_COMMANDS).every(command => /^(alAgentura\.|workbench\.action\.files\.openFolder$)/.test(command)));
});

test('The shell allows scripts only with the nonce, no inline styles, and keeps page data out of the HTML', () => {
  const raw = renderShell({ cspSource: 'https://file+.vscode-resource.vscode-cdn.net', scriptUri: 'https://x/cockpit.js', styleUri: 'https://x/cockpit.css', nonce: S, session: S, title: 'A <b>' });
  // The policy sits in an attribute, so its quotes are escaped; the browser reads them back.
  const html = raw.replace(/&#39;/g, "'");
  assert.match(html, /script-src 'nonce-abcdef0123456789abcdef0123456789'/);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/);
  assert.doesNotMatch(html, /<style|style="|<script>(?!<)/);
  assert.match(html, /<title>A &lt;b&gt;<\/title>/);
  assert.match(html, new RegExp(`data-session="${S}"`));
  for (const bad of ['', 'short', 'has space aaaaaaaaaaaaaaaa', "x'\"><script>aaaaaaaaaaaaaaaaaaaaaa"]) {
    assert.throws(() => renderShell({ cspSource: 'c', scriptUri: 's', styleUri: 'c', nonce: bad, session: S, title: 't' }));
    assert.throws(() => renderShell({ cspSource: 'c', scriptUri: 's', styleUri: 'c', nonce: S, session: bad, title: 't' }));
  }
});
