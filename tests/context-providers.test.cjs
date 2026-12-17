const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let state;
const uri = path => ({ scheme: 'file', path, toString: () => `file://${path}` });
const stub = {
  extensions: { getExtension: () => state.al },
  get lm() { return state.lm; },
  CancellationTokenSource: class { constructor() { this.token = {}; } cancel() { } dispose() { } },
  Uri: { joinPath: (root, ...parts) => uri([root.path, ...parts].join('/')) },
  Position: class { },
  workspace: { get workspaceFolders() { return state.folders.map(path => ({ uri: uri(path) })); }, openTextDocument: async () => ({ lineAt: () => ({ text: 'table 50100 "A"' }) }) },
  commands: { executeCommand: () => state.references() }
};
const load = Module._load;
Module._load = (request, ...rest) => (request === 'vscode' ? stub : load(request, ...rest));
const { confirmStandardObjects, cachedQueries, SYMBOL_LIMITS, warmSymbols } = require('../out/analysis/standardObjects');
const { relatedFiles } = require('../out/analysis/relatedFiles');
Module._load = load;
const { BASE_APPLICATION } = require('../out/core/context/standard');

const extension = { isActive: true, activate: async () => { } };
const answer = symbols => ({ content: [{ value: JSON.stringify({ success: true, result: { symbols } }) }] });
const hit = (name, kind = 'Table') => ({ id: `:${BASE_APPLICATION}:${kind}:${name}`, name, kind, signature: '' });
const tool = invoke => ({ tools: [{ name: 'al_symbolsearch' }], invokeTool: invoke });
const found = tool(async (_name, { input }) => answer(input.filters.memberKinds
  ? [{ ...hit('OnAfterCopyFromItem', 'Method'), signature: 'local procedure OnAfterCopyFromItem(Item: Record Item)' }] : [hit(input.query)]));
const run = (project, names = ['Sales Line'], apps = [uri('/p')]) => confirmStandardObjects(apps, project, names);
const setup = values => { state = { al: extension, lm: found, folders: ['/p'], ...values }; };

test('Missing extension, unsupported layout and missing tool are reported, not thrown', async () => {
  setup({ al: undefined });
  assert.match((await run('a')).unavailable, /nicht installiert/);
  setup({ folders: ['/parent'] });
  assert.match((await run('b', ['Sales Line'], [uri('/parent/App')])).unavailable, /Workspace-Ordner/);
  for (const lm of [undefined, {}, { tools: [], invokeTool: () => assert.fail('called') }]) {
    setup({ lm });
    assert.match((await run('c')).unavailable, /Symbolsuche nicht an/);
  }
  setup({ al: { isActive: false, activate: async () => { throw new Error('broken'); } } });
  assert.match((await run('d')).unavailable, /nicht verwendbar/);
});

test('A failing or changed interface and missing symbols confirm nothing and are asked again', async () => {
  let calls = 0;
  for (const invoke of [async () => { throw new Error('changed'); }, async () => ({ content: [{ value: '<xml/>' }] }), async () => answer([])]) {
    setup({ lm: tool((...args) => { calls++; return invoke(...args); }) });
    assert.deepEqual((await run('broken')).objects, []);
  }
  assert.equal(calls, 3, 'nothing unusable stays cached');
});

test('Confirmed objects carry their events; answers are reused and the cache stays bounded', async () => {
  setup({});
  const value = await run('e', ['Sales Line', 'Item']);
  assert.deepEqual(value.objects.map(item => [item.name, item.events.length]), [['Sales Line', 1], ['Item', 0]]);
  assert.equal(value.unavailable, undefined);
  state.lm = tool(() => assert.fail('asked again'));
  assert.equal((await run('e', ['Sales Line', 'Item'])).objects.length, 2);
  state.lm = found;
  for (let i = 0; i < SYMBOL_LIMITS.entries + 5; i++) await run(`many-${i}`);
  assert.equal(cachedQueries(), SYMBOL_LIMITS.entries);
});

test('A slow language service does not hold up the hand-over', async () => {
  const wait = SYMBOL_LIMITS.wait;
  SYMBOL_LIMITS.wait = 20;
  setup({ lm: tool(() => new Promise(() => { })) });
  assert.match((await run('slow')).unavailable, /noch nicht fertig/);
  SYMBOL_LIMITS.wait = wait;
});

test('Warming asks only a running AL extension', () => {
  let calls = 0;
  const lm = tool(async () => { calls++; return answer([hit('Item')]); });
  setup({ lm, al: { isActive: false, activate: () => assert.fail('activated') } });
  warmSymbols([uri('/p')], 'w');
  setup({ lm });
  warmSymbols([uri('/p')], 'w');
  assert.equal(calls, 1);
});

test('A failing reference provider leaves the package without related files', async () => {
  setup({ references: async () => { throw new Error('server'); } });
  assert.deepEqual(await relatedFiles(uri('/p'), [{ name: 'A', file: 'a.al', line: 1 }]), []);
});
