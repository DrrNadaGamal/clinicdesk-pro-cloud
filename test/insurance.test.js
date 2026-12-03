import test from 'node:test';
import assert from 'node:assert/strict';
import { split, claimSummary, claimTotals, CLAIM_STATUS, statusOk, round2 } from '../src/insurance.js';

const payer = (coverage) => ({ id: 'x', name: 'Clinic payer', coverage });

test('the split adds back up to the total', () => {
  for (const [total, cov] of [[300, 80], [171, 50], [333.33, 80], [100, 100], [100, 0], [99.99, 33]]) {
    const s = split(total, payer(cov));
    assert.equal(round2(s.insurer + s.patient), round2(total), `${total} at ${cov}%`);
    assert.ok(s.patient >= 0 && s.insurer >= 0);
  }
});

test('coverage is clamped and no payer means the patient pays everything', () => {
  assert.deepEqual(split(200, payer(150)), { total: 200, coverage: 100, insurer: 200, patient: 0 });
  assert.deepEqual(split(200, payer(-20)), { total: 200, coverage: 0, insurer: 0, patient: 200 });
  assert.deepEqual(split(250, null), { total: 250, coverage: 0, insurer: 0, patient: 250 });
});

test('cents do not drift on awkward percentages', () => {
  const s = split(333.33, payer(80));
  assert.equal(s.insurer, 266.66);
  assert.equal(s.patient, 66.67);
});

test('a claim starts as draft and reports what the clinic recorded', () => {
  const inv = { items: [{ price: 500, qty: 1 }], payments: [], discount: 0, claim: { status: 'submitted', ref: 'C-1' } };
  const c = claimSummary(inv, payer(60));
  assert.equal(c.status, 'submitted');
  assert.equal(c.ref, 'C-1');
  assert.equal(c.approved, 0);
  const approved = claimSummary({ ...inv, claim: { status: 'approved', approved: 280 } }, payer(60));
  assert.equal(approved.approved, 280);
  const rejected = claimSummary({ ...inv, claim: { status: 'rejected', reason: 'missing referral' } }, payer(60));
  assert.equal(rejected.rejected, rejected.insurer);
  assert.equal(rejected.reason, 'missing referral');
});

test('an invoice with no payer has no claim', () => {
  assert.equal(claimSummary({ items: [{ price: 100, qty: 1 }], payments: [] }, null).status, null);
});

test('totals only count what was actually claimed', () => {
  const rows = [
    { status: 'draft', insurer: 100, approved: 0, rejected: 0, patient: 50 },
    { status: 'submitted', insurer: 200, approved: 0, rejected: 0, patient: 100 },
    { status: 'approved', insurer: 300, approved: 280, rejected: 0, patient: 150 },
    { status: 'rejected', insurer: 400, approved: 0, rejected: 400, patient: 200 },
  ];
  const t = claimTotals(rows);
  assert.equal(t.count, 4);
  assert.equal(t.claimed, 900);
  assert.equal(t.approved, 280);
  assert.equal(t.rejected, 400);
  assert.equal(t.patientShare, 500);
});

test('only known statuses pass', () => {
  assert.ok(CLAIM_STATUS.every(statusOk));
  assert.equal(statusOk('sent-by-carrier-pigeon'), false);
});
