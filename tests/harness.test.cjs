// Runner contract with real local processes; no mocks of the runner itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { gatesFor } = require('../out/core/quality/gates');
const { fixture, draft, write } = require('./generated.cjs');

const runner = path.resolve(__dirname, '../resources/templates/v2/harness/run.mjs');
const load = () => import('../resources/templates/v2/harness/run.mjs');
const command = (id, script, extra = {}) => ({ id, type: 'command', required: true, command: ['node', `${id}.js`], _script: script, ...extra });
function project(gates, files = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al gate ')));
  fs.mkdirSync(path.join(root, 'harness'));
  for (const gate of gates) if (gate._script !== undefined) fs.writeFileSync(path.join(root, `${gate.id}.js`), gate._script);
  fs.writeFileSync(path.join(root, 'harness/harness.config.json'), JSON.stringify({ schemaVersion: 1, allowedExecutables: ['node', 'al-missing-tool'],
    gates: gates.map(({ _script, ...gate }) => gate) }));
  for (const [name, content] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), content); }
  return root;
}
const cli = (root, ...args) => spawnSync(process.execPath, [runner, '--root', root, ...args], { encoding: 'utf8' });
const report = (root, ...args) => { const result = cli(root, '--json', ...args); return { code: result.status, ...JSON.parse(result.stdout) }; };
const clean = root => fs.rmSync(root, { recursive: true, force: true });

test('Real exit codes become pass and fail; overall follows required gates', () => {
  const root = project([command('ok', ''), command('bad', 'console.error("password=hunter2secret " + process.cwd()); process.exit(3)')]);
  try {
    const result = report(root);
    assert.equal(result.code, 1); assert.equal(result.status, 'fail');
    assert.deepEqual(result.results.map(r => [r.status, r.exitCode]), [['pass', 0], ['fail', 3]]);
    assert.doesNotMatch(result.results[1].log, /hunter2|al gate /, 'secrets and absolute paths are redacted');
    assert.equal(result.results[0].toolVersion, process.version);
    assert.ok(result.results[0].durationMs >= 0);
  } finally { clean(root); }
});

test('Missing tool, command, variable or prerequisite is blocked, never pass', () => {
  const root = project([
    { id: 'tool', type: 'command', required: true, command: ['al-missing-tool'] },
    { id: 'none', type: 'command', required: true, command: null },
    { id: 'variable', type: 'command', required: true, command: ['node', '${env:AL_NOT_SET_ANYWHERE}'] },
    { id: 'denied', type: 'command', required: true, command: ['sh', '-c', 'exit 0'] },
    { id: 'path', type: 'command', required: true, command: ['node', '-v'], requiresPaths: ['nope'] },
    { id: 'manual', type: 'manual', required: true }, { id: 'unknown', type: 'builtin', check: 'constructor', required: true }
  ]);
  try {
    const result = report(root);
    assert.equal(result.code, 2);
    assert.ok(result.results.every(r => r.status === 'blocked'), JSON.stringify(result.results));
  } finally { clean(root); }
});

test('Selecting single gates never turns the whole project green', () => {
  const root = project([command('a', ''), command('b', '')]);
  try {
    assert.equal(report(root).status, 'pass');
    const one = report(root, '--gate', 'a');
    assert.equal(one.status, 'blocked'); assert.equal(one.results[1].status, 'skipped');
    assert.equal(cli(root, '--gate', 'zzz').status, 4);
  } finally { clean(root); }
});

test('Timeout kills the process tree and fails', () => {
  const root = project([command('slow', 'setInterval(() => {}, 1000)', { timeoutSeconds: 1 })]);
  try {
    const result = report(root);
    assert.equal(result.results[0].status, 'fail'); assert.match(result.results[0].reason, /Zeitlimit/);
  } finally { clean(root); }
});

test('Cancel stops the running child and marks the rest cancelled', async () => {
  const root = project([command('slow', 'require("fs").writeFileSync("harness/evidence-pid", String(process.pid)); setInterval(() => {}, 1000)'), command('later', '')]);
  try {
    const { run, exitCode } = await load();
    const abort = new AbortController();
    const pending = run(root, { signal: abort.signal });
    const pidFile = path.join(root, 'harness/evidence-pid');
    for (let i = 0; i < 200 && !(fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf8')); i++) await new Promise(r => setTimeout(r, 25));
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    abort.abort();
    const result = await pending;
    assert.deepEqual(result.results.map(r => r.status), ['cancelled', 'cancelled']);
    assert.equal(exitCode(result.status), 3);
    await new Promise(r => setTimeout(r, 200));
    assert.throws(() => process.kill(pid, 0), 'child is gone');
  } finally { clean(root); }
});

test('Evidence is written only on request and becomes stale after changes', () => {
  const root = project([command('a', '')]);
  try {
    cli(root);
    assert.ok(!fs.existsSync(path.join(root, 'harness/evidence')));
    assert.equal(cli(root, '--evidence').status, 0);
    assert.equal(cli(root, '--status').status, 0);
    fs.writeFileSync(path.join(root, 'new.al'), 'codeunit 1 X {}');
    const stale = cli(root, '--status');
    assert.equal(stale.status, 2); assert.match(stale.stdout, /veraltet/);
  } finally { clean(root); }
});

test('Manual evidence counts only with the current fingerprint; --automated excludes it', async () => {
  const root = project([command('a', ''), { id: 'look', type: 'manual', required: true }]);
  try {
    assert.equal(report(root).status, 'blocked');
    assert.equal(report(root, '--automated').status, 'pass');
    const { fingerprint } = await load();
    fs.mkdirSync(path.join(root, 'harness/evidence'));
    fs.writeFileSync(path.join(root, 'harness/evidence/manual.json'), JSON.stringify({ look: { status: 'pass', fingerprint: fingerprint(root) } }));
    assert.equal(report(root).status, 'pass');
    fs.writeFileSync(path.join(root, 'changed.txt'), 'x');
    assert.equal(report(root).status, 'blocked');
  } finally { clean(root); }
});

test('Sandbox guard blocks unconfigured targets and fails production', () => {
  const gate = (id, sandbox) => ({ id, type: 'command', required: true, command: ['node', '-v'], sandbox });
  const root = project([gate('placeholder', { type: 'Sandbox', name: 'YOUR_SANDBOX_NAME' }), gate('production', { type: 'Production', name: 'Live' }),
    gate('prodname', { type: 'Sandbox', name: 'Production' }), gate('good', { type: 'Sandbox', name: 'dev-sandbox' })]);
  try { assert.deepEqual(report(root).results.map(r => r.status), ['blocked', 'fail', 'blocked', 'pass']); }
  finally { clean(root); }
});

test('Builtin checks detect broken bridge, resources, duplicate IDs, links and secrets', async () => {
  const { CHECKS } = await load();
  const root = write(draft(fixture('addin')));
  const script = path.join(root, 'src/ControlAddIn/Scripts/startup.js');
  try {
    const original = fs.readFileSync(script, 'utf8');
    fs.writeFileSync(script, original.replace('window.SetError =', 'window.Renamed ='));
    assert.match((await CHECKS.bridge(root)).reason, /SetError/);
    fs.writeFileSync(script, original.replace("invoke('ControlReady', []);", "invoke('Undeclared', []);"));
    assert.equal((await CHECKS.bridge(root)).status, 'fail');
    fs.rmSync(path.join(root, 'src/ControlAddIn/Styles/workspace.css'));
    assert.match((await CHECKS.references(root)).reason, /workspace\.css/);
    fs.writeFileSync(path.join(root, 'src/a.al'), 'codeunit 70001 A {}\n');
    fs.writeFileSync(path.join(root, 'src/b.al'), '// codeunit 1 X\ncodeunit 70001 B {}\n');
    assert.match((await CHECKS['al-ids'](root)).reason, /Doppelte/);
    fs.writeFileSync(path.join(root, 'src/b.al'), 'codeunit 90000 B {}\n');
    assert.match((await CHECKS['al-ids'](root)).reason, /außerhalb/);
    fs.writeFileSync(path.join(root, 'notes.json'), '{"client_secret": "abcdefgh12345"}');
    const secret = await CHECKS.secrets(root);
    assert.equal(secret.status, 'fail'); assert.doesNotMatch(JSON.stringify(secret), /abcdefgh12345/);
    fs.writeFileSync(path.join(root, 'broken.md'), '[x](missing.md) `[y](ignored.md)`');
    assert.match((await CHECKS.references(root)).reason, /missing\.md/);
  } finally { clean(root); }
});

test('Gate matrix follows capabilities and every gate is runnable by this runner', async () => {
  const { CHECKS } = await load();
  const ids = name => gatesFor(fixture(name)).gates.map(g => g.id);
  assert.ok(!ids('small').some(id => /^ui-|bridge|^js-|al-tests/.test(id)));
  assert.ok(ids('harness').includes('al-tests'));
  assert.ok(ids('multiapp').includes('al-build-ext'));
  for (const name of ['small', 'billing', 'addin', 'harness', 'multiapp']) {
    for (const gate of gatesFor(fixture(name)).gates) if (gate.type === 'builtin') assert.ok(CHECKS[gate.check], gate.check);
  }
});

test('A generated CI file exists only when selected and uses the same runner', () => {
  const has = name => draft(fixture(name)).operations.find(o => o.relativePath === '.github/workflows/quality.yml');
  assert.match(has('addin').content, /node harness\/run\.mjs --static[\s\S]*vars\.AL_BUILD_RUNNER[\s\S]*node harness\/run\.mjs --build/);
  assert.doesNotMatch(has('addin').content, /secrets\.|deploy:/);
  assert.equal(has('harness'), undefined);
});

test('Runner stays inside the project and honours the confirmed configuration', async () => {
  const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al outside ')));
  const root = project([command('a', '')]);
  try {
    assert.equal(cli(root, '--expect-config', '0'.repeat(64)).status, 4);
    const { configHash, CHECKS } = await load();
    assert.equal(cli(root, '--expect-config', configHash(root)).status, 0);
    fs.symlinkSync(outside, path.join(root, 'harness/evidence'), 'dir');
    assert.equal(cli(root, '--evidence').status, 4);
    assert.deepEqual(fs.readdirSync(outside), []);
    fs.writeFileSync(path.join(root, 'al-agentura.json'), JSON.stringify({ schemaVersion: 1, apps: [{ id: 'a', path: '../x' }] }));
    assert.throws(() => CHECKS['app-json'](root), /verlässt/);
  } finally { clean(root); clean(outside); }
});

test('Analyzers follow the distribution profile and the app is built before its test app', () => {
  const { gatesFor } = require('../out/core/quality/gates');
  const { validateSpec } = require('../out/core/architecture/spec');
  const al = { publisher: 'Synthetic', version: '1.0.0.0', runtime: '17.0', idFrom: 50100, idTo: 50149 };
  const cops = distribution => gatesFor(validateSpec({ schemaVersion: 1, name: 'Probe', features: ['test-app', 'harness'], distribution,
    apps: [{ id: 'test', name: 'Probe Test', path: 'test', role: 'test', dependsOn: ['app'], al: { ...al, idFrom: 50150, idTo: 50199 } }, { id: 'app', name: 'Probe', path: 'app', al }] })).gates;
  const pte = cops('pte');
  assert.deepEqual(pte.filter(gate => gate.kind === 'compiler').map(gate => gate.id), ['al-build-app', 'al-build-test']);
  assert.match(pte.find(gate => gate.id === 'al-build-test').command.join(' '), /packagecachepath:test\/\.alpackages,\.output\/build/);
  assert.match(pte.find(gate => gate.id === 'al-analyzers-app').command.at(-1), /PerTenantExtensionCop/);
  assert.match(cops('appsource').find(gate => gate.id === 'al-analyzers-app').command.at(-1), /AppSourceCop/);
  assert.doesNotMatch(cops('open').find(gate => gate.id === 'al-analyzers-app').command.at(-1), /PerTenant|AppSource/);
});

test('Eine in die App eingebettete zweite App (z. B. Test-App) wird als Fehler gemeldet', () => {
  const gate = { id: 'nested-app', type: 'builtin', check: 'nested-app', required: true };
  const manifest = JSON.stringify({ id: 'a', name: 'A', publisher: 'P', version: '1.0.0.0' });
  const nested = project([gate], { 'app.json': manifest, 'TestAPP/app.json': manifest, 'TestAPP/Hello.al': '// x' });
  const clear = project([gate], { 'app.json': manifest, 'src/Hello.al': '// x' });
  try {
    const bad = report(nested).results.find(item => item.id === 'nested-app');
    assert.equal(bad.status, 'fail');
    assert.match(JSON.stringify(bad), /TestAPP/);
    assert.equal(report(clear).results.find(item => item.id === 'nested-app').status, 'pass');
  } finally { clean(nested); clean(clear); }
});

test('A required gate outside the chosen scope stays required and is reported as not executed', () => {
  const root = project([command('ok', ''), { id: 'sandbox', type: 'manual', required: true }]);
  try {
    const result = report(root, '--static');
    const manual = result.results.find(item => item.id === 'sandbox');
    assert.deepEqual([manual.status, manual.required, manual.excluded], ['skipped', true, true]);
    assert.deepEqual(result.notExecutedRequired, ['sandbox']);
    const text = cli(root, '--static').stdout;
    assert.match(text, /SKIPPED\s+sandbox \[Pflicht\]/);
    assert.doesNotMatch(text, /\(optional\)/);
    assert.match(text, /Nicht ausgeführte Pflichtprüfungen \(1\): sandbox/);
  } finally { clean(root); }
});

test('Gates with a rule are not applicable only when the real changes prove it', async () => {
  const { run, applies } = await load();
  const { gatesFor } = require('../out/core/quality/gates');
  const gates = gatesFor(require('./generated.cjs').fixture('addin')).gates;
  const of = id => gates.find(gate => gate.id === id);
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al gates ')));
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  // Which gate applies to which kind of change.
  put('src/T.TableExt.al', 'tableextension 50100 "X" extends Item { }');
  put('src/P.Page.al', 'page 50101 "Y" { layout { area(Content) { usercontrol(C; W) { } } } }');
  put('src/Comment.Codeunit.al', 'codeunit 50102 "Z" { } // controladdin');
  assert.equal(applies(root, of('ui-dialogs'), ['src/T.TableExt.al']), false);
  assert.equal(applies(root, of('ui-dialogs'), ['src/Comment.Codeunit.al']), false, 'a comment is not a use');
  assert.equal(applies(root, of('ui-dialogs'), ['src/P.Page.al']), true);
  assert.equal(applies(root, of('ui-mock'), ['src/scripts/core.js']), true);
  assert.equal(applies(root, of('ui-dialogs'), ['src/Deleted.Page.al']), true, 'a deleted file cannot be judged');
  assert.equal(applies(root, of('bc-permissions'), ['src/R.PermissionSet.al']), true);
  const build = gates.find(gate => gate.id.startsWith('al-build-'));
  assert.equal(applies(root, build, ['docs/a.md']), false);
  assert.equal(applies(root, build, ['src/T.TableExt.al']), true);
  for (const file of ['src/scripts/core.js', 'Resources/logo.png', 'app.json', 'docs/Sample.al', 'harness/run.mjs', 'unbekannt.xyz'])
    assert.equal(applies(root, build, [file]), true, file);
  assert.equal(applies(root, build, ['docs/flow.png', 'LICENSE', 'CHANGELOG.md']), false);
  assert.equal(applies(root, of('bc-permissions'), ['app.json']), true);
  assert.equal(applies(root, of('ui-theme'), ['docs/screenshot.png']), false);
  assert.equal(applies(root, of('secrets'), ['docs/a.md']), true, 'a gate without a rule always applies');
  assert.equal(applies(root, of('ui-dialogs'), []), true);
  assert.equal(applies(root, of('ui-dialogs'), undefined), true);
  assert.equal(applies(root, of('ui-dialogs'), ['docs/a.md', 'harness/harness.config.json']), true);
});

test('Removing a permission from AL is still a rights change', async () => {
  const { applies } = await load();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al removed ')));
  const git = (...args) => require('node:child_process').execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { stdio: 'pipe' }).toString().trim();
  fs.writeFileSync(path.join(root, 'C.al'), 'codeunit 1 A { Permissions = tabledata Item = r; }');
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD'), gate = { appliesTo: { paths: 'entitlement', content: '\\bpermissions\\b' } };
  fs.writeFileSync(path.join(root, 'C.al'), 'codeunit 1 A { }');
  assert.equal(applies(root, gate, ['C.al'], base), true);
  fs.writeFileSync(path.join(root, 'N.al'), 'codeunit 2 B { }');
  assert.equal(applies(root, gate, ['N.al'], base), false, 'a new file has no earlier version');
});

test('--since judges committed, uncommitted and new files; an unknown commit keeps every gate', async () => {
  const { run } = await load();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al since ')));
  const git = (...args) => require('node:child_process').execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { stdio: 'pipe' }).toString().trim();
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  put('harness/harness.config.json', JSON.stringify({ schemaVersion: 1, allowedExecutables: [], gates: [
    { id: 'ui', type: 'manual', required: true, appliesTo: { paths: '\\.js$' } }, { id: 'secrets', type: 'builtin', check: 'secrets', required: true }] }));
  put('a.md', 'a');
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  const status = async since => Object.fromEntries((await run(root, { since })).results.map(result => [result.id, result.status]));
  put('a.md', 'b');
  assert.deepEqual(await status(base), { ui: 'not_applicable', secrets: 'pass' });
  assert.equal((await run(root, { since: base })).status, 'pass');
  assert.equal((await run(root, {})).status, 'blocked', 'without --since nothing is waived');
  put('new.js', 'x');
  assert.equal((await status(base)).ui, 'blocked', 'an untracked file counts');
  git('add', '-A'); git('commit', '-qm', 'change');
  assert.equal((await status(base)).ui, 'blocked', 'a committed file counts');
  for (const since of ['nope', '--output=x', '']) assert.equal((await status(since)).ui, 'blocked', since);
});
