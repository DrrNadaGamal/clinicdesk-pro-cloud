import test from 'node:test'; import assert from 'node:assert/strict';
import { monthReport, conflicts } from '../src/staffcalc.js';
import { isWorkingDay } from '../src/util.js';
const doc = (o) => ({ id: 'd1', name: 'D', commission: 40, fixed: 1000, start: '10:00', end: '18:00', slot: 20, ...o });
test('commission is on money collected, net of VAT, by the appointment doctor', () => {
  const d = { doctors: [doc({}), doc({ id: 'd2', commission: 50, fixed: 0 })],
    appointments: [{ id: 'a1', doctorId: 'd1', date: '2026-11-10', time: '10:00', status: 'completed' }, { id: 'a2', doctorId: 'd1', date: '2026-11-11', time: '10:00', status: 'no_show' }, { id: 'a3', doctorId: 'd2', date: '2026-11-12', time: '11:00', status: 'completed' }],
    invoices: [{ id: 'i1', apptId: 'a1', items: [{ qty: 1, price: 1000 }], discount: 0, payments: [{ date: '2026-11-10', amount: 1140 }] },
      { id: 'i2', apptId: 'a3', items: [{ qty: 1, price: 500 }], discount: 0, payments: [{ date: '2026-10-30', amount: 570 }, { date: '2026-11-12', amount: 285 }] },
      { id: 'i3', apptId: null, items: [{ qty: 1, price: 100 }], discount: 0, payments: [{ date: '2026-11-05', amount: 114 }] }] };
  const r = monthReport(d, '2026-11'); const a = r.rows[0], b = r.rows[1];
  assert.equal(a.net, 1000); assert.equal(a.commission, 400); assert.equal(a.payable, 1400); assert.equal(a.completed, 1); assert.equal(a.noShow, 1);
  assert.equal(b.net, 250); assert.equal(b.commission, 125); assert.equal(r.unassigned, 114); assert.equal(r.totals.payable, 1525);
});
test('time off blocks the doctor on those days only', () => {
  const x = doc({ off: [{ from: '2026-12-02', to: '2026-12-03' }] });
  assert.equal(isWorkingDay(x, '2026-12-01'), true); assert.equal(isWorkingDay(x, '2026-12-02'), false); assert.equal(isWorkingDay(x, '2026-12-05'), true);
});
test('schedule change reports upcoming appointments that no longer fit', () => {
  const d = { appointments: [{ id: 'a', doctorId: 'd1', date: '2026-12-06', time: '17:40', status: 'scheduled' }, { id: 'b', doctorId: 'd1', date: '2026-12-06', time: '11:00', status: 'scheduled' }, { id: 'c', doctorId: 'd1', date: '2026-11-01', time: '17:40', status: 'scheduled' }] };
  const c = conflicts(d, 'd1', { days: [0, 1, 2, 3, 4, 6], start: '10:00', end: '16:00', off: [] }, '2026-12-01');
  assert.deepEqual(c.map((x) => x.id), ['a']);
});
