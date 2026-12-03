import test from 'node:test'; import assert from 'node:assert/strict';
import { catalog, chargeItems, chargeErrors, changeFor, findItem, KINDS, pharmacyLines, labLines, billFor } from '../src/charges.js';

test('every charge kind has priced items', () => {
  for (const k of KINDS) {
    const items = catalog(k);
    assert.ok(items.length > 0, k);
    assert.ok(items.every((x) => x.name && x.price > 0), k);
  }
  assert.equal(findItem('lab', 'a1c').price, 220);
  assert.equal(findItem('lab', 'a1c', 'ar').name, 'السكر التراكمي');
  assert.equal(findItem('nope', 'a1c'), null);
});

test('the charge line and the doctor fee become separate invoice lines', () => {
  const items = chargeItems({ name: 'Fasting glucose', qty: 2, price: 40, fee: 300 });
  assert.deepEqual(items, [{ desc: 'Fasting glucose', qty: 2, price: 40 }, { desc: "Doctor's fee", qty: 1, price: 300 }]);
  assert.equal(chargeItems({ name: 'X', qty: 0, price: 10, fee: 0 }).length, 1);
  assert.equal(chargeItems({ name: 'X', qty: 1, price: 10, fee: 0 })[0].qty, 1);
  assert.equal(chargeItems({ name: 'X', price: 10, fee: 0 }).length, 1);
  assert.deepEqual(chargeItems({ name: '', price: 10, fee: 0 }), []);
});

test('the guard stops a charge that cannot be recorded', () => {
  const ok = { patientId: 'p1', name: 'X-ray', qty: 1, price: 150, received: 150, total: 171 };
  assert.deepEqual(chargeErrors(ok), []);
  assert.deepEqual(chargeErrors({ ...ok, patientId: '' }), ['Choose a patient first.']);
  assert.deepEqual(chargeErrors({ ...ok, name: '' }), ['Pick what you are charging for.']);
  assert.deepEqual(chargeErrors({ ...ok, qty: 0 }), ['The quantity has to be at least one.']);
  assert.deepEqual(chargeErrors({ ...ok, received: 200 }), ['The amount received is more than the total.']);
  assert.deepEqual(chargeErrors({ ...ok, received: -5 }).includes('The amount received cannot be negative.'), true);
});

test('change is the difference, never negative, to the piastre', () => {
  assert.equal(changeFor(200, 171), 29);
  assert.equal(changeFor(171, 171), 0);
  assert.equal(changeFor(100, 171), 0);
  assert.equal(changeFor(200.55, 171.3), 29.25);
});

test('a dispensed item becomes an invoice line at its selling price', () => {
  const item = { name: 'Paracetamol 500 mg tablets', nameAr: 'باراسيتامول ٥٠٠ مجم أقراص', price: 18 };
  assert.deepEqual(pharmacyLines({ item, qty: 3 }), [{ desc: 'Paracetamol 500 mg tablets', qty: 3, price: 18 }]);
  assert.equal(pharmacyLines({ item, qty: 3, lang: 'ar' })[0].desc, 'باراسيتامول ٥٠٠ مجم أقراص');
  assert.deepEqual(pharmacyLines({ item: { name: 'X', price: 5 }, qty: 0 }), [{ desc: 'X', qty: 1, price: 5 }]);
  assert.deepEqual(pharmacyLines({}), []);
});

test('the tests on a lab order are priced from the lab catalog', () => {
  assert.deepEqual(labLines({ testIds: ['a1c', 'glu'] }), [{ desc: 'HbA1c', qty: 1, price: 220 }, { desc: 'Fasting glucose', qty: 1, price: 40 }]);
  assert.equal(labLines({ testIds: ['a1c'], lang: 'ar' })[0].desc, 'السكر التراكمي');
  assert.deepEqual(labLines({ testIds: ['nope'] }), []);
  assert.deepEqual(labLines({}), []);
});

test('a counter bill stays unpaid unless money was taken', () => {
  const lines = [{ desc: 'HbA1c', qty: 1, price: 220 }];
  const unpaid = billFor({ source: 'lab', patientId: 'p1', items: lines, mode: 'bill', today: '2026-12-01', uid: (p) => p + '1' });
  assert.equal(unpaid.payments.length, 0);
  assert.equal(unpaid.source, 'lab');
  assert.equal(unpaid.patientId, 'p1');
  const paid = billFor({ source: 'pharmacy', patientId: 'p1', items: lines, mode: 'now', method: 'card', received: 300, today: '2026-12-01', uid: (p) => p + '2' });
  assert.deepEqual(paid.payments, [{ id: 'y2', date: '2026-12-01', amount: 250.8, method: 'card' }]);
  assert.equal(billFor({ source: 'lab', patientId: 'p1', items: lines, mode: 'none' }), null);
  assert.equal(billFor({ source: 'lab', patientId: 'p1', items: [] }), null);
});
