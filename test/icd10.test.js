import test from 'node:test';
import assert from 'node:assert/strict';
import { searchIcd, icdByCode, icdLabel, ICD_STARTER } from '../src/icd10.js';
import { checkRx, groupsOf, worstSeverity, GROUPS, SOURCES } from '../src/interactions.js';

test('ICD search finds a code by its number', () => {
  assert.equal(searchIcd('E11.9')[0].code, 'E11.9');
  assert.equal(searchIcd('j06')[0].code, 'J06.9');
  assert.equal(searchIcd('I10')[0].code, 'I10');
});

test('ICD search finds a code by its English or Arabic label', () => {
  assert.equal(searchIcd('diabetes')[0].code, 'E11.9');
  assert.equal(searchIcd('التهاب الأذن')[0].code, 'H66.9');
  assert.equal(searchIcd('asthma')[0].code, 'J45.909');
});

test('ICD search is empty for an empty query and capped', () => {
  assert.deepEqual(searchIcd(''), []);
  assert.ok(searchIcd('a', { limit: 3 }).length <= 3);
});

test('every starter code is unique and labelled in both languages', () => {
  const codes = ICD_STARTER.map((x) => x.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const item of ICD_STARTER) { assert.ok(item.en && item.ar, item.code); assert.match(item.code, /^[A-Z]\d/); }
  assert.equal(icdLabel(icdByCode('I10'), 'ar'), 'I10 · ارتفاع ضغط الدم الأساسي');
});

test('drug names land on the right groups', () => {
  assert.ok(groupsOf('Augmentin 625mg').includes('penicillin'));
  assert.ok(groupsOf('Brufen 400').includes('nsaid'));
  assert.ok(groupsOf('Coumadin 5mg').includes('warfarin'));
  assert.deepEqual(groupsOf('Paracetamol 500mg'), ['paracetamol']);
});

test('a major pair is reported as major', () => {
  const a = checkRx(['Warfarin 5mg', 'Ibuprofen 400mg']);
  assert.equal(a.length, 1);
  assert.equal(a[0].severity, 'major');
  assert.match(a[0].title, /Warfarin/);
  assert.equal(worstSeverity(a), 'major');
});

test('an interaction with a medicine the patient already takes is caught', () => {
  const a = checkRx(['Clarithromycin 500mg'], { activeNames: ['Simvastatin 20mg'] });
  assert.equal(a[0].severity, 'major');
  assert.match(a[0].detail, /already takes/);
});

test('duplicate therapy is flagged', () => {
  const a = checkRx(['Ibuprofen 400mg', 'Diclofenac 50mg']);
  assert.ok(a.some((x) => x.title === 'Duplicate therapy' && x.severity === 'major'));
});

test('an allergy to a class blocks the drug of that class', () => {
  const a = checkRx(['Amoxicillin 500mg'], { allergies: 'penicillin' });
  assert.equal(a[0].severity, 'major');
  assert.match(a[0].title, /Allergy/);
});

test('a safe pair produces no alerts, and the list names its sources', () => {
  assert.deepEqual(checkRx(['Paracetamol 500mg', 'Vitamin D3 drops']), []);
  assert.match(SOURCES, /pharmacist/);
  assert.ok(Object.keys(GROUPS).length > 20);
});
