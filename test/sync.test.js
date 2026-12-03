import test from 'node:test'; import assert from 'node:assert/strict';
import { stamp, mergeIncoming, pendingChanges } from '../src/sync.js';

test('a device clock only moves forward', () => {
  assert.equal(stamp(undefined, 1000), 1000);
  assert.equal(stamp(2000, 1500), 2000);
  assert.equal(stamp(2000, 2500), 2500);
});

test('incoming changes replace an older local record and skip a newer one', () => {
  const local = { patients: [{ id: 'p1', name: 'Local old', updatedAt: 100 }, { id: 'p2', name: 'Local new', updatedAt: 900 }] };
  const { state, applied } = mergeIncoming(local, [
    { store: 'patients', id: 'p1', data: { id: 'p1', name: 'From server' }, updatedAt: 200 },
    { store: 'patients', id: 'p2', data: { id: 'p2', name: 'Stale server' }, updatedAt: 300 },
    { store: 'patients', id: 'p3', data: { id: 'p3', name: 'New patient' }, updatedAt: 50 },
  ]);
  assert.deepEqual(applied, [{ store: 'patients', id: 'p1' }, { store: 'patients', id: 'p3' }]);
  assert.equal(state.patients.find((r) => r.id === 'p1').name, 'From server');
  assert.equal(state.patients.find((r) => r.id === 'p2').name, 'Local new');
  assert.equal(state.patients.find((r) => r.id === 'p3').name, 'New patient');
  assert.equal(state.patients.find((r) => r.id === 'p1').updatedAt, 200);
});

test('a deletion from another device removes the record locally', () => {
  const local = { invoices: [{ id: 'i1', no: 'INV-1', updatedAt: 10 }] };
  const { state } = mergeIncoming(local, [{ store: 'invoices', id: 'i1', data: null, updatedAt: 20 }]);
  assert.equal(state.invoices.length, 0);
});

test('only the edited records are sent, with their stamps', () => {
  const state = { patients: [{ id: 'p1', name: 'A', updatedAt: 500 }, { id: 'p2', name: 'B', updatedAt: 600 }] };
  const out = pendingChanges(state, ['patients|p2', 'patients|gone', 'invoices|i9']);
  assert.deepEqual(out.map((c) => c.id), ['p2']);
  assert.equal(out[0].updatedAt, 600);
  assert.equal(out[0].deleted, false);
});
