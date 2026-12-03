import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remaining, isExpired, packageState, useSession, perSession, valueLeft, packageTotals } from '../src/packages.js';

const pkg = { id: 'p1', sessions: 10, used: 3, price: 3000, start: '2026-11-01', expires: '2027-05-01' };

test('remaining never goes below zero', () => {
  assert.equal(remaining(pkg), 7);
  assert.equal(remaining({ sessions: 2, used: 5 }), 0);
  assert.equal(remaining({}), 0);
});

test('state is finished when used up, expired after the end date', () => {
  assert.equal(packageState(pkg, '2026-12-01'), 'active');
  assert.equal(packageState({ ...pkg, used: 10 }, '2026-12-01'), 'used');
  assert.equal(packageState({ ...pkg, expires: '2026-11-30' }, '2026-12-01'), 'expired');
});

test('using a session adds one and writes a log line', () => {
  const next = useSession(pkg, { at: '2026-12-01', by: 'Nada' });
  assert.equal(next.used, 4);
  assert.equal(next.log.length, 1);
  assert.equal(next.log[0].at, '2026-12-01');
  assert.equal(next.log[0].by, 'Nada');
});

test('using a session on a finished package changes nothing', () => {
  const done = { ...pkg, used: 10 };
  assert.equal(useSession(done, {}), done);
});

test('session value and value left', () => {
  assert.equal(perSession(pkg), 300);
  assert.equal(valueLeft(pkg), 2100);
  assert.equal(perSession({ sessions: 0, price: 500 }), 0);
});

test('totals count each state and the money left', () => {
  const t = packageTotals([pkg, { id: 'p2', sessions: 4, used: 4, price: 800, expires: '2027-01-01' }], '2026-12-01');
  assert.equal(t.count, 2);
  assert.equal(t.active, 1);
  assert.equal(t.used, 1);
  assert.equal(t.left, 7);
  assert.equal(t.sold, 3800);
  assert.equal(t.valueLeft, 2100);
});
