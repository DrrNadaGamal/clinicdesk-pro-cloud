import test from 'node:test'; import assert from 'node:assert/strict';
import { templateForSpecialty, vitalsFor, emptyExam, cleanExam, examToMeasurements, examSummary } from '../src/exam.js';

test('the doctor specialty picks the template', () => {
  assert.equal(templateForSpecialty('Internal Medicine'), 'general');
  assert.equal(templateForSpecialty('Neurology'), 'neuro');
  assert.equal(templateForSpecialty('Vascular Surgery'), 'vascular');
  assert.equal(templateForSpecialty('Dermatology'), 'skin');
  assert.equal(templateForSpecialty('Dentistry'), 'oral');
  assert.equal(templateForSpecialty('Pediatrics'), 'pediatric');
  assert.equal(templateForSpecialty(''), 'general');
});

test('GCS only appears on the neurological template', () => {
  assert.ok(!vitalsFor({ template: 'general' }).some((v) => v.id === 'gcs'));
  assert.ok(vitalsFor({ template: 'neuro' }).some((v) => v.id === 'gcs'));
});

test('an untouched card saves nothing', () => {
  assert.equal(cleanExam(emptyExam('general')), null);
  assert.equal(cleanExam(null), null);
});

test('cleanExam keeps filled vitals and only findings the template knows', () => {
  const e = cleanExam({ template: 'neuro', vitals: { sys: '120', dia: '', pulse: 'x', gcs: 15 }, f: { Reflexes: 'a', Gait: undefined, Bogus: 'n' }, note: '  ' });
  assert.deepEqual(e, { template: 'neuro', vitals: { sys: 120, gcs: 15 }, f: { Reflexes: 'a' }, note: '' });
});

test('vitals become trend measurements under the names the app already uses', () => {
  const ms = examToMeasurements({ template: 'general', vitals: { sys: 130, dia: 85, pulse: 70, temp: 37 } });
  assert.deepEqual(ms.map((m) => [m.name, m.value]), [['Blood pressure (systolic)', 130], ['Blood pressure (diastolic)', 85], ['Heart rate', 70], ['Temperature', 37]]);
});

test('the summary joins the blood pressure and marks values outside the general range', () => {
  const s = examSummary({ template: 'general', vitals: { sys: 150, dia: 95 }, f: { Chest: 'n', Heart: 'a' } });
  assert.equal(s.vitals[0].text, '150/95');
  assert.equal(s.vitals[0].bad, true);
  assert.deepEqual(s.abnormal, ['Heart']);
  assert.equal(s.findings.length, 2);
});

test('a normal examination reports no abnormal findings', () => {
  const s = examSummary({ template: 'general', vitals: { pulse: 72 }, f: { Chest: 'n' } });
  assert.deepEqual(s.abnormal, []);
  assert.equal(s.vitals[0].bad, false);
});
