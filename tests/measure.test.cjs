const test = require('node:test');
const assert = require('node:assert/strict');
const { measure } = require('../out/core/context/measure');

test('Sizes are deterministic; unicode counts characters and bytes separately; tokens never default to 0', () => {
  assert.deepEqual(measure(['ä😀', 'a'], false), { files: 2, bytes: 7, characters: 3 });
  assert.equal(measure(['abcde']).tokens.value, 2);
  assert.equal(measure([], false).tokens, undefined);
});
