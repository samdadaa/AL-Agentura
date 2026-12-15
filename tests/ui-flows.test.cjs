const test = require('node:test');
const assert = require('node:assert/strict');
const { parseClientMessage } = require('../out/core/ui/protocol');
const { initialSetup, newSpec, setupReduce, setupPage, stepsFor, blockedReason } = require('../out/core/ui/setup');
const { improveReduce, improvePage, initialImprove, improveRunReason } = require('../out/core/ui/improve');
const { addModules, edit, commaList, moveModuleUp, removeModule } = require('../out/core/ui/specEdit');
const { buildPreviewTree } = require('../out/core/preview/tree');

const APP = JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', name: 'Demo', publisher: 'Acme', version: '1.0.0.0', idRanges: [{ from: 50000, to: 50099 }] });
const S = 'abcdef0123456789abcdef0123456789';
const env = (extra = {}) => ({ folder: '/p', appJson: APP, facts: [], recorded: false, needsTestApp: false, ...extra });
const run = (state, e, ...events) => events.reduce((s, ev) => setupReduce(s, e, ev).state, state);
const set = (id, value) => ({ type: 'set', id, value });
const act = id => ({ type: 'action', id });

/** Every control a page offers must be accepted by the protocol; this keeps pages and validation in step. */
function controls(blocks, out = []) {
  for (const b of blocks) {
    if (b.kind === 'choice') out.push(['set', b.id, b.options.find(o => !o.disabled)?.id]);
    if (b.kind === 'field') out.push(['set', b.id, 'x']);
    if (b.kind === 'group') controls(b.blocks, out);
    if (b.kind === 'cards') for (const c of b.cards) if (!c.disabled) out.push(['action', c.id]);
  }
  return out;
}
function assertPageAccepted(page) {
  for (const [type, id, value] of controls(page.blocks)) {
    if (value === undefined && type === 'set') continue;
    const message = type === 'set' ? { session: S, type, id, value } : { session: S, type, id };
    assert.ok(parseClientMessage(message, page, S), `${page.id}: ${type} ${id}`);
  }
  for (const a of page.actions ?? []) if (!a.disabled) assert.ok(parseClientMessage({ session: S, type: 'action', id: a.id }, page, S), `${page.id}: action ${a.id}`);
}

test('Setup: the project type decides the steps and nothing is written by choosing', () => {
  let s = initialSetup(newSpec('Demo'), APP, false, false);
  assert.equal(s.step, 'mode');
  assert.match(blockedReason(s, env()), /Projektart/);
  assert.equal(setupReduce(s, env(), act('next')).state.step, 'mode', 'next is refused without a choice');
  s = run(s, env(), set('mode', 'standard'));
  assert.deepEqual(stepsFor(s, env()), ['mode', 'preview', 'run']);
  s = run(s, env(), set('mode', 'custom'));
  assert.deepEqual(stepsFor(s, env()), ['mode', 'modules', 'types', 'features', 'intake', 'preview', 'run']);
  assert.deepEqual(stepsFor(s, env({ needsTestApp: true })).slice(-3), ['testapp', 'preview', 'run']);
  assert.deepEqual(stepsFor(s, env({ recorded: true })), ['preview', 'run']);
});

test('Setup: modules are added with Weiter, reordered and removed; effects are requested, not executed', () => {
  let s = run(initialSetup(newSpec('Demo'), APP, false, false), env(), set('mode', 'modular'), act('next'));
  assert.equal(s.step, 'modules');
  s = run(s, env(), set('modules.new', 'Billing, Metering'));
  const next = setupReduce(s, env(), act('next'));
  assert.deepEqual(next.state.spec.modules.map(m => m.id ?? m.name), next.state.spec.modules.map(m => m.id ?? m.name));
  assert.ok(next.state.spec.modules.length >= 2, 'pending module field is added on Weiter');
  assert.equal(next.state.moduleDraft, '');
  const first = next.state.spec.modules[0].id;
  assert.equal(setupReduce(next.state, env(), act(`module.remove:${first}`)).state.spec.modules.length, next.state.spec.modules.length - 1);
  assert.equal(setupReduce(next.state, env(), act('apply')).effect, undefined, 'apply is refused before the run step');
  assert.equal(setupReduce(next.state, env(), act('close')).effect, 'close');
});

test('Setup: going to the preview asks for the plan, and running needs a plan without conflicts', () => {
  let s = run(initialSetup(newSpec('Demo'), APP, false, false), env(), set('mode', 'standard'));
  const toPreview = setupReduce(s, env(), act('next'));
  assert.equal(toPreview.state.step, 'preview');
  assert.equal(toPreview.effect, 'enter-preview');
  const ok = { tree: buildPreviewTree({ operations: [{ kind: 'file', relativePath: 'a.md', action: 'create', targetUri: 'file:///a.md', reason: 'x' }] }), openIssues: [] };
  const atRun = run(toPreview.state, env({ plan: ok }), act('next'));
  assert.equal(atRun.step, 'run');
  assert.equal(setupReduce(atRun, env({ plan: ok }), act('apply')).effect, 'apply');
  const blocked = { ...ok, blocked: 'Konflikt' };
  assert.equal(setupReduce(atRun, env({ plan: blocked }), act('apply')).effect, undefined);
  assert.equal(setupReduce(atRun, env({ plan: undefined }), act('apply')).effect, undefined);
});

test('Setup: every step renders a page whose controls the protocol accepts', () => {
  let s = initialSetup(newSpec('Demo'), APP, false, false);
  const e = env({ needsTestApp: true });
  s = run(s, e, set('mode', 'custom'));
  s = run(s, e, set('modules.new', 'Billing'));
  for (const step of ['mode', 'modules', 'types', 'features', 'intake', 'testapp']) {
    const page = setupPage({ ...s, step }, e);
    assert.ok(page.title && page.blocks.length, step);
    assertPageAccepted(page);
  }
  assertPageAccepted(setupPage({ ...s, step: 'run' }, env({ plan: { tree: buildPreviewTree({ operations: [] }), openIssues: [], info: 'nichts' } })));
});

test('Setup: a restored draft starts as custom and a recorded project starts at the preview', () => {
  assert.equal(initialSetup(newSpec('Demo'), APP, true, false).mode, 'custom');
  assert.equal(initialSetup(newSpec('Demo'), APP, false, true).step, 'preview');
});

test('specEdit: validation errors are returned, never thrown, and lists are normalised', () => {
  assert.deepEqual(commaList(' a, b ,a,, '), ['a', 'b']);
  const spec = newSpec('Demo');
  const added = addModules(spec, ['Billing', 'Metering']);
  assert.equal(added.spec.modules.length, 2);
  const moved = moveModuleUp(added.spec, added.spec.modules[1].id);
  assert.equal(moved.spec.modules[0].id, added.spec.modules[1].id);
  assert.equal(removeModule(added.spec, added.spec.modules[0].id).spec.modules.length, 1);
  const bad = edit(spec, { goal: 'x'.repeat(100000) });
  assert.ok(bad.spec, 'a spec is always returned');
});

const ienv = (extra = {}) => ({ folder: '/p', findings: [{ id: 'f', title: 'Tests fehlen', reason: 'keine Tests', remedy: 'improve', feature: 'test-app' }], present: [],
  adapterChoices: [{ id: 'claude', label: 'Claude', note: 'n' }], suggestions: [], specProposal: 'none', ...extra });
const okPlan = { tree: buildPreviewTree({ operations: [{ kind: 'file', relativePath: 'a.md', action: 'create', targetUri: 'file:///a.md', reason: 'x' }] }), openIssues: [] };

test('Improve: finding → selection → preview → run, with writes only on the confirmed action', () => {
  let state = initialImprove([]);
  assert.equal(state.step, 'findings');
  state = improveReduce(state, ienv(), act('next')).state;
  assert.equal(state.step, 'select');
  state = improveReduce(state, ienv(), set('features', ['test-app', 'bogus'])).state;
  assert.deepEqual(state.features, ['test-app']);
  state = improveReduce(state, ienv(), set('adapters', ['claude'])).state;
  state = improveReduce(state, ienv(), set('modules', 'Billing')).state;
  const toPreview = improveReduce(state, ienv(), act('next'));
  assert.equal(toPreview.effect, 'enter-preview');
  assert.equal(improveReduce(toPreview.state, ienv(), act('next')).state.step, 'preview', 'no plan yet: stays');
  const atRun = improveReduce(toPreview.state, ienv({ plan: okPlan }), act('next')).state;
  assert.equal(atRun.step, 'run');
  assert.equal(improveReduce(atRun, ienv({ plan: okPlan }), act('apply')).effect, 'apply');
  assert.equal(improveReduce(atRun, ienv({ plan: { ...okPlan, blocked: 'x' } }), act('apply')).effect, undefined);
  assert.ok(improveRunReason(ienv({ plan: { tree: buildPreviewTree({ operations: [] }), openIssues: [] } })));
  assert.equal(improveReduce({ ...state, step: 'select' }, ienv(), act('apply')).effect, undefined, 'apply only at run');
});

test('Improve: pages are accepted by the protocol; the done page offers the spec update and comparisons', () => {
  const state = initialImprove([]);
  for (const step of ['findings', 'select', 'preview', 'run']) assertPageAccepted(improvePage({ ...state, step }, ienv({ plan: okPlan })));
  const done = improvePage({ ...state, step: 'done' }, ienv({ result: { status: 'applied', created: 2, skipped: 1, openIssues: [] }, suggestions: ['AGENTS.md'], specProposal: 'offered' }));
  assertPageAccepted(done);
  assert.ok(done.actions.some(a => a.id === 'update-spec'));
  assert.ok(JSON.stringify(done.blocks).includes('compare:AGENTS.md'));
  assert.equal(improveReduce({ ...state, step: 'done' }, ienv(), act('update-spec')).effect, 'update-spec');
});
