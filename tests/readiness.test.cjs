const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { evaluateReadiness, parseDoctor } = require('../out/core/readiness');
const load = () => import('../resources/templates/v2/harness/run.mjs');

const temp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ala-ready-')));
function write(root, file, content = '') {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), typeof content === 'string' ? content : JSON.stringify(content));
}
const APP = { id: '11111111-1111-1111-1111-111111111111', name: 'Probe', publisher: 'Synthetic', version: '1.0.0.0', runtime: '17.0',
  idRanges: [{ from: 50100, to: 50149 }], application: '29.0.0.0', platform: '1.0.0.0' };
/** A fake AL extension and .NET installation below a synthetic home directory. */
function tools(home, { major = 10, version = '18.1.1', dotnet = 10 } = {}) {
  const bin = `.vscode/extensions/ms-dynamics-smb.al-${version}/bin`;
  write(home, `${bin}/alc.dll`);
  write(home, `${bin}/alc.runtimeconfig.json`, { runtimeOptions: { framework: { name: 'Microsoft.NETCore.App', version: `${major}.0.0` } } });
  for (const name of ['CodeCop', 'UICop', 'AppSourceCop', 'PerTenantExtensionCop']) write(home, `${bin}/Microsoft.Dynamics.Nav.${name}.dll`);
  const runtime = `.config/Code/User/globalStorage/ms-dotnettools.vscode-dotnet-runtime/.dotnet/${dotnet}.0.1`;
  write(home, `${runtime}/${process.platform === 'win32' ? 'dotnet.exe' : 'dotnet'}`);
  write(home, `${runtime}/shared/Microsoft.NETCore.App/${dotnet}.0.1/x`);
  return home;
}

test('Tools are found below the home directory without settings; a wrong .NET major is not used', async () => {
  const { detectTools } = await load();
  const home = tools(temp()), project = temp();
  write(home, '.vscode/extensions/ms-dynamics-smb.al-9.0.0/bin/alc.dll');
  const found = detectTools(project, { PATH: '' }, home);
  assert.equal(found.extensionVersion, '18.1.1');
  assert.ok(found.alc.startsWith(home) && found.dotnet.startsWith(home));
  assert.deepEqual(Object.keys(found.analyzers), ['CodeCop', 'UICop', 'AppSourceCop', 'PerTenantExtensionCop']);
  assert.equal(detectTools(project, { PATH: '' }, tools(temp(), { dotnet: 8 })).dotnet, undefined);
  // A dotnet inside the project is never executed.
  write(project, 'dotnet');
  write(project, 'shared/Microsoft.NETCore.App/10.0.0/x');
  assert.ok(!detectTools(project, { PATH: project }, home).dotnet.startsWith(project));
});

test('Stages follow the missing piece; app.json alone is never ready', async () => {
  const { doctor, run } = await load();
  const home = tools(temp()), root = temp();
  const stage = (installed = true) => evaluateReadiness(parseDoctor(JSON.stringify(doctor(root, { PATH: '' }, home))), installed).stage;
  assert.equal(stage(), 'no-project');
  write(root, 'al-agentura.json', { schemaVersion: 1, name: 'Probe', apps: [{ id: 'app', path: '', role: 'app' }] });
  assert.equal(stage(false), 'al-missing');
  assert.equal(stage(), 'config-pending');
  write(root, 'app.json', APP);
  assert.equal(stage(), 'connection-pending');
  write(root, '.vscode/launch.json', '{"configurations":[{"type":"al","environmentName":"YOUR_SANDBOX_NAME"}]}');
  assert.equal(stage(), 'connection-pending');
  write(root, '.vscode/launch.json', '{"configurations":[{"type":"al","environmentName":"Entwicklung"}]}');
  assert.equal(stage(), 'symbols-missing');
  write(root, '.alpackages/Microsoft_System_29.0.1.0.app');
  write(root, '.alpackages/Microsoft_Application_29.0.1.0.app');
  assert.equal(stage(), 'compile-ready');
  // Build evidence counts only while the content is unchanged.
  write(root, 'harness/harness.config.json', { schemaVersion: 1, allowedExecutables: ['node'], gates: [
    { id: 'al-build-app', type: 'command', kind: 'compiler', required: true, command: ['node', '-e', ''] }] });
  fs.mkdirSync(path.join(root, 'harness/evidence'));
  write(root, 'harness/evidence/latest.json', await run(root));
  assert.equal(stage(), 'build-verified');
  write(root, 'app.json', { ...APP, version: '1.0.0.1' });
  assert.equal(stage(), 'compile-ready');
});

test('Build scope skips sandbox tests without claiming them; a failed build blocks its dependents', async () => {
  const { run, analyzerOutcome } = await load();
  const root = temp();
  write(root, 'harness/harness.config.json', { schemaVersion: 1, allowedExecutables: ['node'], gates: [
    { id: 'build', type: 'command', kind: 'compiler', required: true, command: ['node', '-e', 'process.exit(1)'] },
    { id: 'analyze', type: 'command', kind: 'analyzer', required: true, dependsOn: ['build'], command: ['node', '-e', ''] },
    { id: 'tests', type: 'command', kind: 'test', required: true, command: ['node', '-e', ''] }] });
  const report = await run(root, { scope: 'build' });
  assert.deepEqual(report.results.map(result => result.status), ['fail', 'blocked', 'skipped']);
  assert.match(report.results[2].reason, /nicht nachgewiesen/);
  assert.equal((await run(root, { scope: 'static' })).status, 'blocked');
  assert.equal(analyzerOutcome('a.al(1,1): warning AA0137: x\nwarning PTE0001: y').warnings, 2);
  assert.equal(analyzerOutcome('warning AD0001: analyzer crashed').status, 'blocked');
});
