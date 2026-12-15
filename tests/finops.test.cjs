const test = require('node:test');
const assert = require('node:assert/strict');
const { measure } = require('../out/core/finops/measure');
const { parseUsage, parsePrices, mergeUsage, summarizeUsage } = require('../out/core/finops/usage');

const usage = records => JSON.stringify({ format: 'al-agentura-usage', version: 1, source: 'export', records });
const record = (id, extra = {}) => ({ id, provider: 'p', model: 'm', from: '2027-01-01', to: '2027-01-31', kind: 'actual', billing: 'usage', inputTokens: 1000000, outputTokens: 500000, ...extra });
const prices = (currency, asOf = '2026-01-01', extra = {}) => parsePrices(JSON.stringify({ format: 'al-agentura-prices', version: 1, asOf, currency,
  models: [{ provider: 'p', model: 'm', inputPerMillion: 2, outputPerMillion: 10, cacheReadPerMillion: 1, ...extra }] }));

test('Sizes are deterministic; unicode counts characters and bytes separately; tokens never default to 0', () => {
  assert.deepEqual(measure(['ä😀', 'a'], false), { files: 2, bytes: 7, characters: 3 });
  assert.equal(measure(['abcde']).tokens.value, 2);
  assert.equal(measure([], false).tokens, undefined);
});

test('Cost arithmetic covers input, output and cache; currencies stay separate', () => {
  const rows = summarizeUsage(parseUsage(usage([record('1', { cacheReadTokens: 2000000, billedAmount: 9, currency: 'USD' })])), prices('EUR'));
  assert.equal(rows[0].computed.EUR, 2 + 5 + 2);
  assert.deepEqual(rows[0].billed, { USD: 9 });
  assert.equal(rows[0].tokens.cacheWriteTokens.known, undefined);
  assert.equal(rows[0].tokens.cacheWriteTokens.unknown, 1);
});

test('Missing prices or values are unknown, subscriptions are not token costs', () => {
  const records = parseUsage(usage([record('1', { inputTokens: undefined }), record('2', { billing: 'subscription' }), record('3', { cacheWriteTokens: 5 })]));
  const [row] = summarizeUsage(records, prices('EUR'));
  assert.deepEqual(row.computed, {});
  assert.equal(row.notPriced, 2); assert.equal(row.subscription, 1);
  assert.deepEqual(summarizeUsage(records, [])[0].computed, {});
  assert.equal(summarizeUsage(parseUsage(usage([record('1')])), prices('EUR', '2028-01-01'))[0].notPriced, 1, 'future price list not applied');
});

test('Estimates stay separate and imports never double count', () => {
  const first = parseUsage(usage([record('1'), record('2', { kind: 'estimate' })]));
  const merged = mergeUsage(first, parseUsage(usage([record('1'), record('2', { kind: 'estimate', inputTokens: 1 }), record('3')])));
  assert.deepEqual([merged.records.length, merged.duplicates, merged.conflicts], [3, 1, 1]);
  assert.deepEqual(summarizeUsage(merged.records, []).map(r => [r.kind, r.records]), [['actual', 2], ['estimate', 1]]);
});

test('Unknown formats, versions and bad values are rejected', () => {
  for (const text of ['{}', '{"format":"al-agentura-usage","version":2}', usage([record('1', { inputTokens: -1 })]), usage([record('1', { billedAmount: 1 })]),
    usage([record('1', { extra: 1 })]), usage([record('1', { from: 'yesterday' })])]) assert.throws(() => parseUsage(text), text);
});
