import test from 'node:test'; import assert from 'node:assert/strict';
import { flagOf, testById, buildLabPharmSeed, rangeFor } from '../src/labdata.js';
const adultM = { sex: 'M', birth: '1990-01-01' }, adultF = { sex: 'F', birth: '1990-01-01' }, kid = { sex: 'M', birth: new Date().getFullYear() - 5 + '-01-01' };
test('flags use sex-specific adult ranges', () => {
  assert.equal(flagOf(testById('hb'), 12.5, adultM), 'low'); assert.equal(flagOf(testById('hb'), 12.5, adultF), 'normal');
  assert.equal(flagOf(testById('glu'), 130, adultM), 'high'); assert.equal(flagOf(testById('glu'), 85, adultM), 'normal');
  assert.equal(flagOf(testById('chol'), 200, adultM), 'normal'); assert.equal(flagOf(testById('chol'), 201, adultM), 'high');
});
test('children get no automatic flag; empty or text values give none', () => {
  assert.equal(flagOf(testById('hb'), 9, kid), 'nochild'); assert.equal(flagOf(testById('hb'), '', adultM), null); assert.equal(flagOf(testById('hb'), 'abc', adultM), null);
});
test('seed has orders in every status, stock in every state', () => {
  const ps = Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, sex: i % 2 ? 'F' : 'M', birth: i < 14 ? '1985-05-05' : new Date().getFullYear() - 6 + '-05-05' })); const s = buildLabPharmSeed(ps, [{ id: 'd1' }, { id: 'd2' }]);
  assert.deepEqual([...new Set(s.orders.map((o) => o.status))].sort(), ['collected', 'ordered', 'resulted']);
  assert.ok(s.orders.filter((o) => o.status === 'resulted').every((o) => o.tests.every((t) => o.results[t] !== undefined)));
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(s.stock.some((i) => i.qty <= i.min) && s.stock.some((i) => i.exp < today));
});
