// DOM behaviour of the ControlAddIn starter (CA-03..CA-10) with a BC host mock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAddIn } from './dom.mjs';

const BASE = '{{SCRIPTS}}';
const app = options => { const value = loadAddIn(BASE, options); value.start(); return value; };
const one = (node, match) => { const found = node.find(match); assert.equal(found.length, 1); return found[0]; };
const byClass = (node, name) => one(node, item => item.classList.contains(name));
const button = (node, label) => one(node, item => item.tagName === 'BUTTON' && item.textContent === label);
const requests = value => value.calls.filter(call => call.name === 'RequestData');
const payload = (rows, extra = {}) => JSON.stringify({ version: 1, page: 1, pageSize: 50, total: rows.length, columns: ['Name'], rows: rows.map(id => ({ id, cells: [id] })), ...extra });
const answer = (value, rows, extra) => value.window.SetData(requests(value).at(-1).args[0], payload(rows, extra));

test('Ready handshake comes before the first request with a versioned filter context', () => {
  const value = app();
  assert.deepEqual(value.calls.map(call => call.name), ['ControlReady', 'RequestData']);
  assert.deepEqual(JSON.parse(requests(value)[0].args[1]), { version: 1, page: 1, filters: {} });
  assert.equal(byClass(value.root, 'ala-status').getAttribute('data-state'), 'loading');
});

test('Success and empty states; row opens by click and keyboard with the same filter context', () => {
  const value = app();
  answer(value, ['A', 'B']);
  assert.equal(byClass(value.root, 'ala-status').textContent, '2 von 2 Datensätzen');
  const rows = value.root.find(node => node.tagName === 'TR' && node.tabIndex === 0);
  rows[0].fire('click');
  rows[0].fire('click');
  assert.equal(value.calls.filter(call => call.name === 'OpenRecord').length, 1, 'double click opens once');
  value.advance(1000);
  rows[1].fire('keydown', { key: 'Enter' });
  assert.deepEqual([...value.calls.at(-1).args], ['B', requests(value)[0].args[1]]);
  button(value.root, 'Aktualisieren').fire('click');
  answer(value, []);
  assert.equal(byClass(value.root, 'ala-status').getAttribute('data-state'), 'empty');
  assert.equal(value.root.find(node => node.tagName === 'TABLE').length, 0);
});

test('Stale answers are ignored and a running request cannot be doubled', () => {
  const value = app();
  const first = requests(value)[0].args[0];
  assert.equal(button(value.root, 'Aktualisieren').disabled, true);
  button(value.root, 'Aktualisieren').fire('click');
  assert.equal(requests(value).length, 1);
  const search = byClass(value.root, 'ala-search');
  search.value = 'x';
  search.fire('input');
  value.advance(300);
  value.window.SetData(first, payload(['OLD']));
  assert.doesNotMatch(value.root.textContent, /OLD/);
  answer(value, ['NEW']);
  assert.match(value.root.textContent, /NEW/);
});

test('Errors, invalid payloads and timeouts show a retry instead of a frozen screen', () => {
  const value = app();
  value.window.SetError(requests(value)[0].args[0], 'Keine Berechtigung');
  assert.match(byClass(value.root, 'ala-status').textContent, /Keine Berechtigung/);
  button(value.root, 'Erneut versuchen').fire('click');
  value.window.SetData(requests(value).at(-1).args[0], '{"version":2}');
  assert.match(byClass(value.root, 'ala-status').textContent, /Bridge-Vertrag/);
  button(value.root, 'Erneut versuchen').fire('click');
  value.advance(31000);
  assert.match(byClass(value.root, 'ala-status').textContent, /Keine Antwort/);
  assert.equal(button(value.root, 'Aktualisieren').disabled, false);
  assert.match(app({ host: false }).root.textContent, /Kein Business-Central-Host/);
});

test('Search is debounced, reset clears the filter, paging requests the chosen page', () => {
  const value = app();
  answer(value, ['A'], { total: 120 });
  button(value.root, 'Weiter').fire('click');
  assert.equal(JSON.parse(requests(value).at(-1).args[1]).page, 2);
  const search = byClass(value.root, 'ala-search');
  for (const text of ['a', 'ab']) { search.value = text; search.fire('input'); value.advance(100); }
  const before = requests(value).length;
  value.advance(300);
  assert.equal(requests(value).length, before + 1);
  assert.deepEqual(JSON.parse(requests(value).at(-1).args[1]), { version: 1, page: 1, filters: { search: 'ab' } });
  button(value.root, 'Filter zurücksetzen').fire('click');
  assert.deepEqual(JSON.parse(requests(value).at(-1).args[1]).filters, {});
  assert.equal(search.value, '');
});

test('Unsaved input is protected on every navigation path', () => {
  let asked = 0;
  const value = app({ confirm: () => { asked += 1; return false; } });
  answer(value, ['A'], { total: 120 });
  value.window.ALAApp.setDirtyCheck(() => true);
  const before = value.calls.length;
  button(value.root, 'Aktualisieren').fire('click');
  button(value.root, 'Filter zurücksetzen').fire('click');
  button(value.root, 'Weiter').fire('click');
  value.root.find(node => node.tagName === 'TR' && node.tabIndex === 0)[0].fire('click');
  assert.equal(value.calls.length, before);
  assert.equal(asked, 4);
});

test('Dialog closes by X, Escape and outside click, guards dirty input and submits once', () => {
  let discard = false, submits = 0, finish;
  const value = app({ confirm: () => discard });
  const { ALAUI } = value.window;
  const open = extra => {
    const opener = button(value.root, 'Hell/Dunkel');
    opener.focus();
    ALAUI.openDialog(value.root, { title: 'Bearbeiten', body: ALAUI.el('div'), ...extra });
    return opener;
  };
  const dialogs = () => value.root.find(node => node.classList.contains('ala-backdrop'));
  for (const close of [() => button(value.root, '✕').fire('click'), () => dialogs()[0].fire('keydown', { key: 'Escape' }), () => dialogs()[0].fire('mousedown')]) {
    const opener = open({});
    assert.equal(value.document.activeElement.textContent, '✕');
    close();
    assert.equal(dialogs().length, 0);
    assert.equal(value.document.activeElement, opener, 'focus returns');
  }
  open({ isDirty: () => true, onSubmit: done => { submits += 1; finish = done; } });
  dialogs()[0].fire('keydown', { key: 'Escape' });
  dialogs()[0].fire('mousedown');
  assert.equal(dialogs().length, 1, 'dirty dialog stays');
  const save = button(value.root, 'Speichern');
  save.fire('click');
  save.fire('click');
  assert.equal(submits, 1);
  const trap = dialogs()[0].fire('keydown', { key: 'Tab', shiftKey: false });
  assert.equal(typeof trap.defaultPrevented, 'boolean');
  finish(true);
  assert.equal(dialogs().length, 0);
});

test('Focus mode keeps state and leaves by Escape; theme and resize adapt', () => {
  const value = app();
  answer(value, ['A']);
  const shell = byClass(value.root, 'ala-shell');
  button(value.root, 'Fokusmodus').fire('click');
  assert.ok(shell.classList.contains('ala-focus'));
  assert.equal(button(value.root, 'Fokusmodus verlassen').getAttribute('aria-pressed'), 'true');
  shell.fire('keydown', { key: 'Escape' });
  assert.ok(!shell.classList.contains('ala-focus'));
  assert.match(value.root.textContent, /1 von 1/);
  button(value.root, 'Hell/Dunkel').fire('click');
  assert.equal(shell.getAttribute('data-theme'), 'dark');
  value.observers[0].callback([{ contentRect: { width: 320 } }]);
  assert.ok(shell.classList.contains('ala-narrow'));
});

test('Re-initialisation and destroy leave no second shell, handlers or timers behind', () => {
  const value = app();
  value.start();
  assert.equal(value.root.find(node => node.classList.contains('ala-shell')).length, 1);
  assert.equal(value.observers[0].disconnected, true);
  assert.equal((value.window.listeners.beforeunload || []).length, 1);
  value.window.ALAApp.destroy();
  assert.equal(value.window.SetData, undefined);
  assert.equal((value.window.listeners.beforeunload || []).length, 0);
});

test('A declined navigation restores the search box and leaves the applied filter unchanged', () => {
  let keep = false;
  const value = app({ confirm: () => keep });
  answer(value, ['A']);
  const search = byClass(value.root, 'ala-search');
  search.value = 'neu';
  search.fire('input');
  value.advance(300);
  assert.equal(requests(value).length, 2, 'applied once');
  answer(value, ['B']);
  value.window.ALAApp.setDirtyCheck(() => true);
  search.value = 'anders';
  search.fire('input');
  value.advance(300);
  assert.equal(search.value, 'neu', 'the box shows the applied filter again');
  assert.equal(requests(value).length, 2, 'no request for a declined change');
  assert.equal(JSON.parse(requests(value).at(-1).args[1]).filters.search, 'neu');
  keep = true;
  search.value = 'anders';
  search.fire('input');
  value.advance(300);
  assert.equal(JSON.parse(requests(value).at(-1).args[1]).filters.search, 'anders');
});

test('Bridge failures are shown, do not leave a timer behind and an open record may be retried', () => {
  const value = app();
  answer(value, ['A']);
  const original = value.window.Microsoft.Dynamics.NAV.InvokeExtensibilityMethod;
  value.window.Microsoft.Dynamics.NAV.InvokeExtensibilityMethod = () => { throw new Error('boom'); };
  button(value.root, 'Aktualisieren').fire('click');
  assert.match(byClass(value.root, 'ala-status').textContent, /fehlgeschlagen/);
  assert.equal(button(value.root, 'Aktualisieren').disabled, false);
  value.advance(31000);
  assert.match(byClass(value.root, 'ala-status').textContent, /fehlgeschlagen/, 'no late timeout message');
  value.window.Microsoft.Dynamics.NAV.InvokeExtensibilityMethod = original;
  button(value.root, 'Aktualisieren').fire('click');
  answer(value, ['A']);
  value.window.Microsoft.Dynamics.NAV.InvokeExtensibilityMethod = () => { throw new Error('boom'); };
  value.root.find(node => node.tagName === 'TR' && node.tabIndex === 0)[0].fire('click');
  value.window.Microsoft.Dynamics.NAV.InvokeExtensibilityMethod = original;
  value.root.find(node => node.tagName === 'TR' && node.tabIndex === 0)[0].fire('click');
  assert.equal(value.calls.filter(call => call.name === 'OpenRecord').length, 1, 'second click is not blocked by the failed first one');
});

test('A running submit blocks closing; a throwing or repeated answer cannot corrupt the dialog', () => {
  const value = app({ confirm: () => true });
  const { ALAUI } = value.window;
  const dialogs = () => value.root.find(node => node.classList.contains('ala-backdrop'));
  let finish;
  ALAUI.openDialog(value.root, { title: 'A', body: ALAUI.el('div'), onSubmit: done => { finish = done; } });
  button(value.root, 'Speichern').fire('click');
  button(value.root, '✕').fire('click');
  dialogs()[0].fire('keydown', { key: 'Escape' });
  assert.equal(dialogs().length, 1, 'cannot be closed while the result is open');
  finish(false);
  assert.equal(button(value.root, 'Speichern').disabled, false, 'failure allows another attempt');
  button(value.root, 'Speichern').fire('click');
  finish(true);
  finish(true);
  assert.equal(dialogs().length, 0);
  ALAUI.openDialog(value.root, { title: 'B', body: ALAUI.el('div'), onSubmit: () => { throw new Error('x'); } });
  button(value.root, 'Speichern').fire('click');
  assert.equal(button(value.root, 'Speichern').disabled, false, 'a throwing handler ends the submit state');
  const dirtyBroken = ALAUI.confirmDiscard(() => { throw new Error('x'); });
  assert.equal(dirtyBroken, true, 'a broken dirty check asks and the mock confirm accepts');
});
