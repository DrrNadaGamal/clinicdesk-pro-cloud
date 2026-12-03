import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { normalizePhone, templateBody } from '../src/wa.js';

const start = async (env = {}) => {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  const db = openDb(':memory:');
  const handler = createApp(db, { allowOrigin: '*' });
  const { createServer } = await import('node:http');
  const srv = createServer((req, res) => handler(req, res));
  await new Promise((r) => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const stop = async () => { srv.close(); process.env = saved; };
  const j = async (path, opt = {}) => {
    const res = await fetch(base + path, { ...opt, headers: { 'content-type': 'application/json', ...(opt.headers || {}) } });
    const text = await res.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: res.status, body };
  };
  const signup = async (clinicName = 'Clinic', email = 'owner@clinic.test') => {
    const r = await j('/api/signup', { method: 'POST', body: JSON.stringify({ clinicName, name: 'Owner', email, password: 'pass1234' }) });
    return r.body.token;
  };
  return { db, j, stop, signup };
};

test('an Egyptian number becomes international form', () => {
  assert.equal(normalizePhone('0100 123 4567'), '201001234567');
  assert.equal(normalizePhone('+20 100 123 4567'), '201001234567');
  assert.equal(normalizePhone('00201001234567'), '201001234567');
  assert.equal(normalizePhone(''), '');
});

test('template bodies carry the values that were passed in', () => {
  const ar = templateBody('appointment_confirmation', 'ar', { patient: 'منى', doctor: 'د. سارة', date: '٣ ديسمبر', time: '٥ م' });
  assert.match(ar, /منى/); assert.match(ar, /د\. سارة/);
  const en = templateBody('appointment_reminder', 'en', { patient: 'Mona', doctor: 'Dr Sara', date: '3 Dec', time: '5 PM' });
  assert.match(en, /Mona/); assert.match(en, /3 Dec/);
});

test('the token never comes back from the server', async () => {
  const s = await start();
  const token = await s.signup();
  const saved = await s.j('/api/wa/config', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ phoneNumberId: '1234', token: 'SECRET-TOKEN', wabaId: '99' }) });
  assert.equal(saved.status, 200);
  assert.ok(saved.body.verifyToken, 'a verify token is generated');
  const got = await s.j('/api/wa/config', { headers: { authorization: 'Bearer ' + token } });
  assert.equal(got.body.connected, true);
  assert.equal(got.body.phoneNumberId, '1234');
  assert.equal(JSON.stringify(got.body).includes('SECRET-TOKEN'), false);
  await s.stop();
});

test('sending without a connected account is refused, not faked', async () => {
  const s = await start();
  const token = await s.signup();
  const r = await s.j('/api/wa/send', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ to: '01001234567', template: 'appointment_confirmation', params: {} }) });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'not_configured');
  await s.stop();
});

test('test mode records the message and says nothing was sent', async () => {
  const s = await start({ CDP_WA_LIVE: '0' });
  const token = await s.signup();
  await s.j('/api/wa/config', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ phoneNumberId: '1234', token: 'T' }) });
  const r = await s.j('/api/wa/send', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ to: '01001234567', template: 'appointment_reminder', lang: 'ar', params: { patient: 'منى', doctor: 'د. سارة', date: '٣ ديسمبر', time: '٥ م' } }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'test_mode');
  const list = await s.j('/api/wa/messages', { headers: { authorization: 'Bearer ' + token } });
  assert.equal(list.body.messages.length, 1);
  assert.equal(list.body.messages[0].status, 'test_mode');
  assert.equal(list.body.messages[0].to, '201001234567');
  await s.stop();
});

test('a receptionist can send, an accountant cannot', async () => {
  const s = await start();
  const token = await s.signup();
  await s.j('/api/wa/config', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ phoneNumberId: '1234', token: 'T' }) });
  for (const [role, email] of [['reception', 'r@clinic.test'], ['accountant', 'a@clinic.test']]) {
    await s.j('/api/team', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ name: role, email, role, password: 'pass1234' }) });
    const login = await s.j('/api/login', { method: 'POST', body: JSON.stringify({ email, password: 'pass1234' }) });
    const r = await s.j('/api/wa/send', { method: 'POST', headers: { authorization: 'Bearer ' + login.body.token }, body: JSON.stringify({ to: '01001234567', template: 'appointment_confirmation', params: {} }) });
    assert.equal(r.status, role === 'reception' ? 200 : 403, role + ' -> ' + r.status);
  }
  await s.stop();
});

test('the webhook verifies with the clinic token and applies delivery statuses', async () => {
  const s = await start({ CDP_WA_LIVE: '0' });
  const token = await s.signup();
  const saved = await s.j('/api/wa/config', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ phoneNumberId: '1234', token: 'T' }) });
  const verify = saved.body.verifyToken;
  const ok = await s.j('/api/wa/webhook?hub.mode=subscribe&hub.verify_token=' + verify + '&hub.challenge=abc123');
  assert.equal(ok.status, 200); assert.equal(ok.body, 'abc123');
  const bad = await s.j('/api/wa/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc');
  assert.equal(bad.status, 403);
  // a message with a known wa id moves from sent to delivered
  s.db.prepare("INSERT INTO wa_messages (id, clinic_id, to_phone, template, lang, body, status, wa_id, created_at, updated_at) SELECT 'm1', id, '201001234567', 'appointment_reminder', 'ar', 'x', 'sent', 'wamid.1', 1, 1 FROM clinics LIMIT 1").run();
  const hook = await s.j('/api/wa/webhook', { method: 'POST', body: JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.1', status: 'delivered' }] } }] }] }) });
  assert.equal(hook.status, 200);
  const row = s.db.prepare("SELECT status FROM wa_messages WHERE wa_id = 'wamid.1'").get();
  assert.equal(row.status, 'delivered');
  await s.stop();
});
