import test from 'node:test';
import assert from 'node:assert/strict';
import { newPortalCode, issueCode, revokeCode, codeState, codeMatches, patientByPhone, canCancel, cancelReason, portalData, digits, phoneKey } from '../src/portal.js';

const DAY = 86400000;
const patient = { id: 'p1', name: 'Mona', phone: '+20 10 0000 1007', allergies: 'Penicillin' };
const other = { id: 'p2', name: 'Hala', phone: '+20 12 0000 5050' };

test('a code is six digits', () => {
  for (const r of [0, 0.0001, 0.5, 0.99999]) assert.match(newPortalCode(() => r), /^\d{6}$/);
});

test('a code is active until it expires, then it is not', () => {
  const p = issueCode(patient, { now: 1000, days: 7 });
  assert.equal(codeState(p, 1000 + DAY), 'active');
  assert.equal(codeState(p, 1000 + 8 * DAY), 'expired');
  assert.equal(codeMatches(p, p.portalCode, 1000 + DAY), true);
  assert.equal(codeMatches(p, p.portalCode, 1000 + 8 * DAY), false);
});

test('a wrong code fails, and so does a revoked one', () => {
  const p = issueCode(patient);
  assert.equal(codeMatches(p, '000000') === (p.portalCode === '000000'), true);
  assert.equal(codeMatches(revokeCode(p), p.portalCode), false);
  assert.equal(codeState(revokeCode(p)), 'none');
});

test('the phone must match the patient too', () => {
  assert.equal(patientByPhone([patient, other], '0100 000 1007').id, 'p1');
  assert.equal(patientByPhone([patient, other], '0100 000 9999'), null);
  assert.equal(digits('+20 10 0000 1007'), '201000001007');
  assert.equal(phoneKey('0100 000 1007'), phoneKey('+20 10 0000 1007'));
  assert.equal(patientByPhone([patient], '01000001007').id, 'p1');
  assert.equal(patientByPhone([patient], '+201000001007').id, 'p1');
});

test('cancelling is allowed only far enough ahead', () => {
  const now = new Date('2026-12-01T10:00:00').getTime();
  const soon = { id: 'a1', date: '2026-12-01', time: '18:00', status: 'scheduled' };
  const later = { id: 'a2', date: '2026-12-05', time: '10:00', status: 'scheduled' };
  const done = { id: 'a3', date: '2026-12-05', time: '10:00', status: 'completed' };
  assert.equal(canCancel(soon, now), false);
  assert.equal(cancelReason(soon, now), 'too_late');
  assert.equal(canCancel(later, now), true);
  assert.equal(cancelReason(later, now), null);
  assert.equal(canCancel(done, now), false);
  assert.equal(cancelReason(done, now), 'not_cancellable');
});

test('the portal shows only the patient own records', () => {
  const d = {
    patients: [patient, other],
    appointments: [
      { id: 'a1', patientId: 'p1', date: '2026-12-05', time: '10:00', status: 'scheduled' },
      { id: 'a2', patientId: 'p2', date: '2026-12-06', time: '11:00', status: 'scheduled' },
      { id: 'a3', patientId: 'p1', date: '2026-11-01', time: '09:00', status: 'completed', deleted: true },
    ],
    visits: [
      { id: 'v1', patientId: 'p1', date: '2026-11-20', diagnosis: 'Diabetes', icd: ['E11.9'], rx: [{ name: 'Metformin 500mg' }, { name: '' }] },
      { id: 'v2', patientId: 'p2', date: '2026-11-21', diagnosis: 'Asthma', rx: [{ name: 'Salbutamol' }] },
    ],
    labOrders: [
      { id: 'l1', patientId: 'p1', date: '2026-11-20', status: 'resulted', tests: ['hb'], results: { hb: '11.2' } },
      { id: 'l2', patientId: 'p2', date: '2026-11-21', status: 'resulted', tests: ['wbc'], results: { wbc: '7' } },
    ],
    invoices: [
      { id: 'i1', patientId: 'p1', date: '2026-11-20', items: [{ price: 300, qty: 1 }], payments: [{ amount: 100 }] },
      { id: 'i2', patientId: 'p2', date: '2026-11-21', items: [{ price: 500, qty: 1 }], payments: [] },
    ],
    doctors: [], settings: {},
  };
  const view = portalData(d, 'p1');
  assert.equal(view.patient.id, 'p1');
  assert.deepEqual(view.appointments.map((a) => a.id), ['a1']);
  assert.deepEqual(view.visits.map((v) => v.id), ['v1']);
  assert.equal(view.visits[0].rx.length, 1);
  assert.deepEqual(view.labs.map((l) => l.id), ['l1']);
  assert.equal(view.labs[0].tests[0].value, '11.2');
  assert.deepEqual(view.invoices.map((i) => i.id), ['i1']);
  assert.equal(view.balance, view.invoices[0].due);
  assert.ok(view.balance > 0);
  assert.equal(view.allergies, 'Penicillin');
  assert.deepEqual(view.meds, ['Metformin 500mg']);
  const raw = JSON.stringify(view);
  assert.equal(raw.includes('Hala'), false, 'no other patient name');
  assert.equal(raw.includes('Salbutamol'), false, 'no other patient medicine');
  assert.equal(raw.includes('Asthma'), false, 'no other patient diagnosis');
});

test('an unknown patient gets nothing', () => {
  assert.equal(portalData({ patients: [patient] }, 'nope'), null);
});
