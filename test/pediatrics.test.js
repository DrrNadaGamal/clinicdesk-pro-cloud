import test from 'node:test';
import assert from 'node:assert/strict';
import { zScore, percentileOf, normalCdf, curves, bmi, ageInMonths, bandOf } from '../src/growth.js';
import { cardFor, counts, nextDose, statusOf, addMonths, VAX_BY_ID, reminderText } from '../src/vax.js';

test('z-score at the WHO median is about zero', () => {
  // WHO weight-for-age boys: median at 12 months is 9.6479 kg (table value 9.6)
  assert.ok(Math.abs(zScore('wfa', 'M', 12, 9.6479)) < 0.01);
  assert.ok(Math.abs(zScore('lhfa', 'F', 24, 86.4153)) < 0.01); // 0-2y table: length at 24 months
});
test('z-score is negative below the median and positive above it', () => {
  assert.ok(zScore('wfa', 'M', 12, 8.0) < -1.5);
  assert.ok(zScore('wfa', 'M', 12, 11.0) > 1.0);
  assert.ok(zScore('wfa', 'M', 12, 12.5) > 2.0);
});
test('normal CDF matches known values', () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 1e-3);
});
test('percentile of the WHO median is about the 50th', () => {
  const p = percentileOf('wfa', 'M', 12, 9.6479);
  assert.ok(Math.abs(p - 50) < 0.5, String(p));
  assert.equal(bandOf(50), 'normal');
  assert.equal(bandOf(1), 'low');
  assert.equal(bandOf(99), 'high');
});
test('percentile curves have one point per month up to the requested age', () => {
  const c = curves('hcfa', 'F', 24);
  assert.equal(c.length, 5);
  assert.equal(c[2].points.length, 25);
  assert.ok(c[0].points[12].v < c[4].points[12].v);
});
test('BMI and age in months', () => {
  assert.equal(bmi(8.9, 72), 17.2);
  assert.equal(Math.round(ageInMonths('2026-02-14', '2026-11-14')), 9);
  assert.equal(ageInMonths('2026-02-14', '2026-01-01'), null);
});
test('month arithmetic keeps the day and clamps to month end', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-02-14', 18), '2027-08-14');
});
test('vaccination status moves from upcoming to due to overdue', () => {
  const dose = VAX_BY_ID.mmr1; // 12 months
  assert.equal(statusOf('2026-02-14', dose, null, '2026-11-29'), 'upcoming');
  assert.equal(statusOf('2025-12-05', dose, null, '2026-11-29'), 'due'); // due in 6 days
  assert.equal(statusOf('2025-06-01', dose, null, '2026-11-29'), 'overdue');
  assert.equal(statusOf('2025-06-01', dose, { date: '2026-06-05' }, '2026-11-29'), 'given');
});
test('a child card counts given, due and overdue doses and names the next one', () => {
  const patient = { id: 'x', name: 'Baby', birth: '2026-02-14' };
  const recs = [{ patientId: 'x', vaxId: 'bcg', date: '2026-02-14' }, { patientId: 'x', vaxId: 'hepb0', date: '2026-02-14' }];
  const card = cardFor(patient, recs);
  const c = counts(card);
  assert.equal(c.given, 2);
  assert.ok(c.overdue > 0);
  assert.equal(card.length, 20); // compulsory doses only
  assert.equal(nextDose(card).status, 'overdue');
  const withOptional = cardFor(patient, recs, { optional: true });
  assert.ok(withOptional.length > card.length);
});
test('reminder text names the child and the dose in both languages', () => {
  const patient = { name: 'Youssef', phone: '+201000000000' };
  const row = { dose: VAX_BY_ID.mmr1, due: '2027-02-14', status: 'due' };
  const clinic = { name: 'Sunrise', nameAr: 'الشروق' };
  assert.match(reminderText('ar', { patient, row, clinic, days: 3 }), /يوسف|Youssef/);
  assert.match(reminderText('en', { patient, row, clinic, days: 3 }), /Youssef/);
  assert.match(reminderText('en', { patient, row: { ...row, status: 'overdue' }, clinic, days: 0 }), /has not been recorded/);
});
