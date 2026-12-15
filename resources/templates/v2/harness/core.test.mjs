// Mock-free logic tests of the bridge contract. They do NOT prove Business Central compatibility.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const core = createRequire(import.meta.url)('{{CORE_PATH}}');

test('filters share one stable context and can be reset', () => {
  const filters = core.createFilters({ status: 'open' });
  filters.set('search', 'x');
  assert.equal(filters.context(), '{"version":1,"page":1,"filters":{"search":"x","status":"open"}}');
  filters.reset();
  assert.equal(filters.context(), '{"version":1,"page":1,"filters":{"status":"open"}}');
});

test('stale responses are recognised', () => {
  const requests = core.createRequests();
  const first = requests.next(), second = requests.next();
  assert.equal(requests.isCurrent(first), false);
  assert.equal(requests.isCurrent(second), true);
});

test('payloads outside the contract are rejected', () => {
  assert.throws(() => core.parsePayload('{"version":2}'));
  assert.equal(core.parsePayload('{"version":1,"page":1,"pageSize":50,"total":0,"columns":[],"rows":[]}').total, 0);
});
