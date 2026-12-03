import test from 'node:test'; import assert from 'node:assert/strict';
import { isNationalId } from '../src/util.js';

test('a national ID is empty or exactly 14 digits', () => {
  assert.equal(isNationalId(''), true);
  assert.equal(isNationalId(undefined), true);
  assert.equal(isNationalId('  '), true);
  assert.equal(isNationalId('28504192234556'), true);
  assert.equal(isNationalId(' 28504192234556 '), true);
  assert.equal(isNationalId('2850419223455'), false);
  assert.equal(isNationalId('285041922345567'), false);
  assert.equal(isNationalId('2850419223455a'), false);
});
