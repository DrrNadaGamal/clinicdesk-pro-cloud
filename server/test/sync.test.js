import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

async function boot() {
  const db = openDb(':memory:');
  const server = createServer(createApp(db));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { db, base, close: () => new Promise((r) => server.close(r)) };
}

const call = async (base, method, path, body, token) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

const signup = async (base, name = 'Sunrise Clinic', email = 'owner@clinic.test') =>
  (await call(base, 'POST', '/api/signup', { clinicName: name, name: 'Nada', email, password: 'longenough1' })).body;

test('signup creates a clinic and a session, and login checks the password', async () => {
  const s = await boot();
  try {
    const reg = await signup(s.base);
    assert.equal(reg.user.role, 'owner');
    assert.ok(reg.token);
    const meRes = await call(s.base, 'GET', '/api/me', undefined, reg.token);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.clinic.name, 'Sunrise Clinic');
    assert.ok(meRes.body.perms.includes('billing.edit'));

    const bad = await call(s.base, 'POST', '/api/login', { email: 'owner@clinic.test', password: 'wrong' });
    assert.equal(bad.status, 401);
    const good = await call(s.base, 'POST', '/api/login', { email: 'owner@clinic.test', password: 'longenough1' });
    assert.equal(good.status, 200);
    assert.ok(good.body.token);

    const noAuth = await call(s.base, 'GET', '/api/sync');
    assert.equal(noAuth.status, 401);
  } finally { await s.close(); }
});

test('two devices of one clinic converge on the same record', async () => {
  const s = await boot();
  try {
    const a = await signup(s.base);
    const patient = { id: 'p1', name: 'Sara H.', phone: '0100', updatedAt: 1000 };
    const push = await call(s.base, 'POST', '/api/sync?since=0', { device: 'desk', changes: [{ store: 'patients', id: 'p1', data: patient, updatedAt: 1000 }] }, a.token);
    assert.equal(push.status, 200);
    assert.equal(push.body.rejected.length, 0);

    const other = await call(s.base, 'POST', '/api/login', { email: 'owner@clinic.test', password: 'longenough1' });
    const pull = await call(s.base, 'GET', '/api/sync?since=0', undefined, other.body.token);
    assert.equal(pull.body.changes.length, 1);
    assert.equal(pull.body.changes[0].data.name, 'Sara H.');
    assert.equal(pull.body.changes[0].updatedAt, 1000);

    const quiet = await call(s.base, 'GET', `/api/sync?since=${pull.body.rev}`, undefined, other.body.token);
    assert.equal(quiet.body.changes.length, 0);
  } finally { await s.close(); }
});

test('the later edit wins and an older one is ignored', async () => {
  const s = await boot();
  try {
    const a = await signup(s.base);
    await call(s.base, 'POST', '/api/sync', { device: 'desk', changes: [{ store: 'patients', id: 'p1', data: { id: 'p1', name: 'Old' }, updatedAt: 2000 }] }, a.token);
    await call(s.base, 'POST', '/api/sync', { device: 'phone', changes: [{ store: 'patients', id: 'p1', data: { id: 'p1', name: 'Stale' }, updatedAt: 1500 }] }, a.token);
    const after = await call(s.base, 'GET', '/api/sync?since=0', undefined, a.token);
    assert.equal(after.body.changes.length, 1);
    assert.equal(after.body.changes[0].data.name, 'Old');
    await call(s.base, 'POST', '/api/sync', { device: 'phone', changes: [{ store: 'patients', id: 'p1', data: { id: 'p1', name: 'Newer' }, updatedAt: 3000 }] }, a.token);
    const last = await call(s.base, 'GET', `/api/sync?since=${after.body.rev}`, undefined, a.token);
    assert.equal(last.body.changes[0].data.name, 'Newer');
  } finally { await s.close(); }
});

test('one clinic never sees another clinic records', async () => {
  const s = await boot();
  try {
    const a = await signup(s.base, 'Clinic A', 'a@clinic.test');
    const b = await signup(s.base, 'Clinic B', 'b@clinic.test');
    await call(s.base, 'POST', '/api/sync', { device: 'a1', changes: [{ store: 'patients', id: 'pa', data: { id: 'pa', name: 'A patient' }, updatedAt: 10 }] }, a.token);
    await call(s.base, 'POST', '/api/sync', { device: 'b1', changes: [{ store: 'patients', id: 'pb', data: { id: 'pb', name: 'B patient' }, updatedAt: 10 }] }, b.token);
    const seenByB = await call(s.base, 'GET', '/api/sync?since=0', undefined, b.token);
    assert.deepEqual(seenByB.body.changes.map((c) => c.id), ['pb']);
    const seenByA = await call(s.base, 'GET', '/api/sync?since=0', undefined, a.token);
    assert.deepEqual(seenByA.body.changes.map((c) => c.id), ['pa']);
  } finally { await s.close(); }
});

test('roles are enforced on the server, not in the browser', async () => {
  const s = await boot();
  try {
    const owner = await signup(s.base);
    await call(s.base, 'POST', '/api/team', { name: 'Reem', email: 'reem@clinic.test', password: 'longenough1', role: 'reception' }, owner.token);
    await call(s.base, 'POST', '/api/team', { name: 'Hoda', email: 'hoda@clinic.test', password: 'longenough1', role: 'nurse' }, owner.token);
    const front = await call(s.base, 'POST', '/api/login', { email: 'reem@clinic.test', password: 'longenough1' });
    const nurse = await call(s.base, 'POST', '/api/login', { email: 'hoda@clinic.test', password: 'longenough1' });
    assert.equal(front.body.user.role, 'reception');

    const frontInvoice = await call(s.base, 'POST', '/api/sync', { device: 'front', changes: [{ store: 'invoices', id: 'i0', data: { id: 'i0' }, updatedAt: 4 }] }, front.body.token);
    assert.equal(frontInvoice.body.rejected.length, 0);

    const nurseInvoice = await call(s.base, 'POST', '/api/sync', { device: 'ward', changes: [{ store: 'invoices', id: 'i1', data: { id: 'i1' }, updatedAt: 5 }] }, nurse.body.token);
    assert.equal(nurseInvoice.body.rejected.length, 1);
    assert.equal(nurseInvoice.body.rejected[0].why, 'forbidden');
    const nursePatient = await call(s.base, 'POST', '/api/sync', { device: 'ward', changes: [{ store: 'patients', id: 'p9', data: { id: 'p9' }, updatedAt: 5 }] }, nurse.body.token);
    assert.equal(nursePatient.body.rejected[0].why, 'forbidden');

    const patient = await call(s.base, 'POST', '/api/sync', { device: 'front', changes: [{ store: 'patients', id: 'p2', data: { id: 'p2', name: 'Walk in' }, updatedAt: 6 }] }, front.body.token);
    assert.equal(patient.body.rejected.length, 0);

    const teamByReception = await call(s.base, 'POST', '/api/team', { name: 'X', email: 'x@clinic.test', password: 'longenough1', role: 'nurse' }, front.body.token);
    assert.equal(teamByReception.status, 403);

    const ownerInvoice = await call(s.base, 'POST', '/api/sync', { device: 'desk', changes: [{ store: 'invoices', id: 'i2', data: { id: 'i2' }, updatedAt: 7 }] }, owner.token);
    assert.equal(ownerInvoice.body.rejected.length, 0);
  } finally { await s.close(); }
});
