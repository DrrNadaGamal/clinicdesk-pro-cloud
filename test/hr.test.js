import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leaveDays, daysInMonth, overlapsMonth, leaveTotals, payLine, monthKeyOf } from '../src/hr.js';

test('leave days count both ends', () => {
  assert.equal(leaveDays('2026-12-01', '2026-12-01'), 1);
  assert.equal(leaveDays('2026-12-01', '2026-12-05'), 5);
  assert.equal(leaveDays('2026-12-05', '2026-12-01'), 0);
  assert.equal(leaveDays('', '2026-12-01'), 0);
});

test('leave days are clipped to the month being paid', () => {
  assert.equal(daysInMonth('2026-11-28', '2026-12-03', '2026-12'), 3);
  assert.equal(daysInMonth('2026-12-30', '2027-01-04', '2026-12'), 2);
  assert.equal(daysInMonth('2026-10-01', '2026-10-03', '2026-12'), 0);
});

test('a leave overlaps the month when any day falls inside it', () => {
  assert.equal(overlapsMonth({ from: '2026-11-28', to: '2026-12-03' }, '2026-12'), true);
  assert.equal(overlapsMonth({ from: '2026-10-01', to: '2026-10-09' }, '2026-12'), false);
});

test('leave totals only count approved days, by type', () => {
  const tot = leaveTotals([
    { type: 'annual', from: '2026-12-01', to: '2026-12-03', status: 'approved' },
    { type: 'unpaid', from: '2026-12-10', to: '2026-12-11', status: 'approved' },
    { type: 'sick', from: '2026-12-20', to: '2026-12-21', status: 'pending' },
    { type: 'annual', from: '2026-12-24', to: '2026-12-24', status: 'rejected' },
  ]);
  assert.equal(tot.count, 4);
  assert.equal(tot.pending, 1);
  assert.equal(tot.approved, 2);
  assert.equal(tot.days, 5);
  assert.deepEqual(tot.byType, { annual: 3, unpaid: 2 });
});

test('unpaid leave inside the month is deducted at a thirtieth a day', () => {
  const staff = { id: 's1', salary: 9000 };
  const line = payLine(staff, [
    { staffId: 's1', type: 'unpaid', from: '2026-12-02', to: '2026-12-04', status: 'approved' },
    { staffId: 's1', type: 'annual', from: '2026-12-10', to: '2026-12-12', status: 'approved' },
    { staffId: 's1', type: 'unpaid', from: '2026-12-20', to: '2026-12-21', status: 'pending' },
    { staffId: 's2', type: 'unpaid', from: '2026-12-05', to: '2026-12-06', status: 'approved' },
  ], '2026-12');
  assert.equal(line.daily, 300);
  assert.equal(line.unpaidDays, 3);
  assert.equal(line.deduction, 900);
  assert.equal(line.net, 8100);
});

test('a deduction never takes the pay below zero', () => {
  const line = payLine({ id: 's1', salary: 300 }, [{ staffId: 's1', type: 'unpaid', from: '2026-12-01', to: '2026-12-31', status: 'approved' }], '2026-12');
  assert.equal(line.net, 0);
});

test('month key is stable', () => {
  assert.equal(monthKeyOf(new Date('2026-12-01T10:00:00')), '2026-12');
  assert.equal(monthKeyOf(new Date('2026-01-31T23:00:00')), '2026-01');
});
