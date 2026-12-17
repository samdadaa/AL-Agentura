const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let state;
const stub = {
  extensions: { getExtension: () => state.al },
  Uri: { from: parts => ({ ...parts }), joinPath: (root, ...parts) => ({ scheme: root.scheme, path: [root.path, ...parts].join('/') }) },
  Position: class { },
  workspace: { openTextDocument: uri => state.open(uri) },
  commands: { executeCommand: () => state.references() }
};
const load = Module._load;
Module._load = (request, ...rest) => (request === 'vscode' ? stub : load(request, ...rest));
const { confirmStandardObjects } = require('../out/analysis/standardObjects');
const { relatedFiles } = require('../out/analysis/relatedFiles');
Module._load = load;

const active = { isActive: true };
const document = text => ({ getText: () => text, lineAt: () => ({ text }) });
const salesLine = 'table 37 "Sales Line"\n{\n[IntegrationEvent(false, false)]\nlocal procedure OnAfterCopyFromItem(Item: Record Item)\nbegin end;\n}';

test('Without an active AL extension nothing is asked and nothing is confirmed', async () => {
  for (const al of [undefined, { isActive: false }]) {
    state = { al, open: () => assert.fail('asked'), references: () => assert.fail('asked') };
    assert.deepEqual(await confirmStandardObjects(['NoAl'], ['Sales Line']), []);
    assert.deepEqual(await relatedFiles({ scheme: 'file', path: '/p' }, [{ name: 'A', file: 'a.al', line: 1 }]), []);
  }
});

test('Missing symbols and wrong content confirm nothing; a later attempt asks again after a failure', async () => {
  let calls = 0;
  state = { al: active, open: async () => { calls++; throw new Error('Unable to resolve'); } };
  assert.deepEqual(await confirmStandardObjects(['NoSymbols'], ['Sales Line']), []);
  assert.deepEqual(await confirmStandardObjects(['NoSymbols'], ['Sales Line']), []);
  assert.equal(calls, 2);
  state.open = async () => document('table 27 Item\n{}');
  assert.deepEqual(await confirmStandardObjects(['WrongHeader'], ['Sales Line']), []);
});

test('With several AL projects the first one that has the symbols answers, and is remembered', async () => {
  const asked = [];
  state = { al: active, open: async uri => { asked.push(uri.path); if (uri.path.startsWith('/Test/')) throw new Error('no'); return document(salesLine); } };
  const [found] = await confirmStandardObjects(['Test', 'App'], ['Sales Line', 'Item']);
  assert.equal(found.name, 'Sales Line');
  assert.deepEqual(found.events, ['OnAfterCopyFromItem(Item: Record Item)']);
  asked.length = 0;
  await confirmStandardObjects(['App'], ['Sales Line']);
  assert.deepEqual(asked, []);
});

test('A failing reference provider leaves the package without related files', async () => {
  state = { al: active, open: async () => document('table 50100 "A"'), references: async () => { throw new Error('server'); } };
  assert.deepEqual(await relatedFiles({ scheme: 'file', path: '/p' }, [{ name: 'A', file: 'a.al', line: 1 }]), []);
});
