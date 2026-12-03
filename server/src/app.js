// The sync API: accounts, team, and push/pull of records. Plain node:http, no dependencies.
import { hashPassword, checkPassword, newToken, SESSION_DAYS } from './auth.js';
import { uid, nextRev } from './db.js';
import { PERMS, can, canWriteStore } from './perms.js';
import { TEMPLATES, templateBody, normalizePhone, waConfigured, saveWaConfig, dropWaConfig, addMessage, setStatus, callGraph, clinicByPhoneNumberId } from './wa.js';

const SESSION_MS = SESSION_DAYS * 24 * 3600 * 1000;
const STORES = ['patients', 'doctors', 'appointments', 'visits', 'invoices', 'expenses', 'attachments', 'dental', 'procedures', 'vascular', 'vaccinations', 'growth', 'activity', 'outbox', 'waLeads', 'labOrders', 'stock', 'stockMoves', 'settings'];
const MAX_CHANGES = 500;
const MAX_PULL = 2000;

const send = (res, code, body, origin) => {
  const text = JSON.stringify(body);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'cache-control': 'no-store',
  });
  res.end(text);
};

const readBody = (req) => new Promise((resolve, reject) => {
  let size = 0; const chunks = [];
  req.on('data', (c) => { size += c.length; if (size > 4_000_000) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('bad json')); } });
  req.on('error', reject);
});

const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || ''));
const clean = (s, max = 120) => String(s || '').trim().slice(0, max);

export function createApp(db, { allowOrigin = '*' } = {}) {
  const attempts = new Map();
  const throttled = (ip) => {
    const now = Date.now(); const a = attempts.get(ip);
    if (!a || now > a.reset) return false;
    return a.count >= 20;
  };
  const noteAttempt = (ip) => {
    const now = Date.now(); const a = attempts.get(ip);
    if (!a || now > a.reset) attempts.set(ip, { count: 1, reset: now + 10 * 60 * 1000 });
    else a.count += 1;
  };

  const userFor = (req) => {
    const h = String(req.headers.authorization || '');
    const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    if (!token) return null;
    const row = db.prepare(`SELECT s.token, s.expires_at, u.id, u.clinic_id, u.name, u.email, u.role, c.name AS clinic_name
      FROM sessions s JOIN users u ON u.id = s.user_id JOIN clinics c ON c.id = u.clinic_id WHERE s.token = ?`).get(token);
    if (!row || row.expires_at < Date.now()) return null;
    return row;
  };

  const sessionFor = (userId) => {
    const token = newToken();
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, Date.now(), Date.now() + SESSION_MS);
    return token;
  };

  const me = (u) => ({
    user: { id: u.id, name: u.name, email: u.email, role: u.role, clinicId: u.clinic_id },
    clinic: { id: u.clinic_id, name: u.clinic_name },
    perms: PERMS[u.role] || [],
  });

  return async function handler(req, res) {
    const url = new URL(req.url, 'http://local');
    const path = url.pathname.replace(/\/+$/, '') || '/api';
    const origin = allowOrigin;
    if (req.method === 'OPTIONS') { send(res, 204, {}, origin); return; }

    try {
      if (path === '/api/health') return send(res, 200, { ok: true, time: Date.now() }, origin);

      if (path === '/api/signup' && req.method === 'POST') {
        const b = await readBody(req);
        const clinicName = clean(b.clinicName), name = clean(b.name), email = clean(b.email, 160).toLowerCase(), password = String(b.password || '');
        if (!clinicName) return send(res, 400, { error: 'clinic_name_required' }, origin);
        if (!name) return send(res, 400, { error: 'name_required' }, origin);
        if (!emailOk(email)) return send(res, 400, { error: 'email_invalid' }, origin);
        if (password.length < 8) return send(res, 400, { error: 'password_short' }, origin);
        if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return send(res, 409, { error: 'email_taken' }, origin);
        const clinicId = uid('cl'), userId = uid('u'); const { salt, hash } = hashPassword(password);
        db.prepare('INSERT INTO clinics (id, name, rev, created_at) VALUES (?, ?, 0, ?)').run(clinicId, clinicName, Date.now());
        db.prepare('INSERT INTO users (id, clinic_id, email, name, role, salt, hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(userId, clinicId, email, name, 'owner', salt, hash, Date.now());
        const token = sessionFor(userId);
        return send(res, 200, { token, ...me({ id: userId, clinic_id: clinicId, name, email, role: 'owner', clinic_name: clinicName }) }, origin);
      }

      if (path === '/api/login' && req.method === 'POST') {
        const ip = req.socket.remoteAddress || 'unknown';
        if (throttled(ip)) return send(res, 429, { error: 'too_many_attempts' }, origin);
        const b = await readBody(req);
        const email = clean(b.email, 160).toLowerCase(), password = String(b.password || '');
        const u = db.prepare('SELECT u.*, c.name AS clinic_name FROM users u JOIN clinics c ON c.id = u.clinic_id WHERE u.email = ?').get(email);
        if (!u || !checkPassword(password, u.salt, u.hash)) { noteAttempt(ip); return send(res, 401, { error: 'bad_credentials' }, origin); }
        attempts.delete(ip);
        const token = sessionFor(u.id);
        return send(res, 200, { token, ...me(u) }, origin);
      }

      if (path === '/api/logout' && req.method === 'POST') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        db.prepare('DELETE FROM sessions WHERE token = ?').run(String(req.headers.authorization).slice(7).trim());
        return send(res, 200, { ok: true }, origin);
      }

      if (path === '/api/me' && req.method === 'GET') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        return send(res, 200, me(u), origin);
      }

      if (path === '/api/team' && req.method === 'GET') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        const rows = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE clinic_id = ? ORDER BY created_at').all(u.clinic_id);
        return send(res, 200, { users: rows }, origin);
      }

      if (path === '/api/team' && req.method === 'POST') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        if (!can(u.role, 'team.manage')) return send(res, 403, { error: 'forbidden', need: 'team.manage' }, origin);
        const b = await readBody(req);
        const name = clean(b.name), email = clean(b.email, 160).toLowerCase(), role = clean(b.role, 20), password = String(b.password || '');
        if (!name || !emailOk(email) || password.length < 8) return send(res, 400, { error: 'invalid_user' }, origin);
        if (!PERMS[role] || role === 'owner') return send(res, 400, { error: 'invalid_role' }, origin);
        if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return send(res, 409, { error: 'email_taken' }, origin);
        const { salt, hash } = hashPassword(password);
        db.prepare('INSERT INTO users (id, clinic_id, email, name, role, salt, hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(uid('u'), u.clinic_id, email, name, role, salt, hash, Date.now());
        return send(res, 200, { ok: true }, origin);
      }

      // ---- WhatsApp Business Cloud API ----
      if (path === '/api/wa/config') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        if (req.method === 'GET') {
          const row = waConfigured(db, u.clinic_id);
          return send(res, 200, { connected: !!row, phoneNumberId: row ? row.phone_number_id : '', wabaId: (row && row.waba_id) || '', verifyToken: (row && row.verify_token) || '', live: process.env.CDP_WA_LIVE === '1' }, origin);
        }
        if (!can(u.role, 'settings.edit')) return send(res, 403, { error: 'forbidden', need: 'settings.edit' }, origin);
        if (req.method === 'POST') {
          const b = await readBody(req);
          const phoneNumberId = clean(b.phoneNumberId, 40), token = clean(b.token, 400), wabaId = clean(b.wabaId, 40);
          const verifyToken = clean(b.verifyToken, 80) || uid('verify');
          if (!phoneNumberId || !token) return send(res, 400, { error: 'invalid_config' }, origin);
          saveWaConfig(db, u.clinic_id, { phoneNumberId, wabaId, token, verifyToken });
          return send(res, 200, { ok: true, verifyToken }, origin);
        }
        if (req.method === 'DELETE') { dropWaConfig(db, u.clinic_id); return send(res, 200, { ok: true }, origin); }
        return send(res, 405, { error: 'method' }, origin);
      }

      if (path === '/api/wa/send') {
        if (req.method !== 'POST') return send(res, 405, { error: 'method' }, origin);
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        if (!can(u.role, 'appointments.manage')) return send(res, 403, { error: 'forbidden', need: 'appointments.manage' }, origin);
        const b = await readBody(req);
        const to = normalizePhone(b.to); const template = clean(b.template, 60); const lang = b.lang === 'ar' ? 'ar' : 'en';
        if (!to) return send(res, 400, { error: 'invalid_phone' }, origin);
        if (!TEMPLATES[template]) return send(res, 400, { error: 'unknown_template' }, origin);
        const cfg = waConfigured(db, u.clinic_id);
        if (!cfg) return send(res, 400, { error: 'not_configured' }, origin);
        const body = templateBody(template, lang, b.params || {});
        const id = uid('wam');
        // Without CDP_WA_LIVE the message is recorded and shown as test mode; nothing is sent to Meta.
        if (process.env.CDP_WA_LIVE !== '1') {
          addMessage(db, u.clinic_id, { id, to, template, lang, body, status: 'test_mode' });
          return send(res, 200, { ok: true, id, status: 'test_mode', note: 'Server is not in live mode; nothing left the server.' }, origin);
        }
        try {
          const waId = await callGraph(cfg, { to, template, lang, params: b.params || {} });
          addMessage(db, u.clinic_id, { id, to, template, lang, body, status: 'sent', waId });
          return send(res, 200, { ok: true, id, status: 'sent', waId }, origin);
        } catch (e) {
          addMessage(db, u.clinic_id, { id, to, template, lang, body, status: 'failed', error: String(e.message || e) });
          return send(res, 502, { error: 'send_failed', detail: String(e.message || e) }, origin);
        }
      }

      if (path === '/api/wa/messages') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        const rows = db.prepare('SELECT id, to_phone, template, lang, body, status, wa_id, error, created_at, updated_at FROM wa_messages WHERE clinic_id = ? ORDER BY created_at DESC LIMIT 100').all(u.clinic_id);
        return send(res, 200, { messages: rows.map((r) => ({ id: r.id, to: r.to_phone, template: r.template, lang: r.lang, body: r.body, status: r.status, waId: r.wa_id, error: r.error, at: r.created_at, updatedAt: r.updated_at })) }, origin);
      }

      // Meta calls this: GET to verify the webhook, POST for delivery statuses and inbound messages.
      if (path === '/api/wa/webhook') {
        if (req.method === 'GET') {
          const mode = url.searchParams.get('hub.mode'), token = url.searchParams.get('hub.verify_token'), challenge = url.searchParams.get('hub.challenge') || '';
          const row = token ? db.prepare('SELECT clinic_id FROM wa_config WHERE verify_token = ?').get(token) : null;
          if (mode === 'subscribe' && row) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(challenge); }
          return send(res, 403, { error: 'verify_failed' }, origin);
        }
        if (req.method !== 'POST') return send(res, 405, { error: 'method' }, origin);
        const b = await readBody(req);
        let handled = 0;
        for (const entry of b.entry || []) {
          for (const change of entry.changes || []) {
            const v = change.value || {};
            for (const st of v.statuses || []) { if (setStatus(db, { waId: st.id, status: st.status, error: (st.errors && st.errors[0] && st.errors[0].title) || null })) handled++; }
            const clinicId = v.metadata ? clinicByPhoneNumberId(db, v.metadata.phone_number_id) : null;
            for (const m of v.messages || []) {
              if (!clinicId) continue;
              addMessage(db, clinicId, { id: uid('wam'), to: normalizePhone(m.from), template: 'inbound', lang: 'ar', body: (m.text && m.text.body) || `[${m.type}]`, status: 'received', waId: m.id });
              handled++;
            }
          }
        }
        return send(res, 200, { ok: true, handled }, origin);
      }

      if (path === '/api/sync') {
        const u = userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }, origin);
        const since = Number(url.searchParams.get('since') || 0) || 0;
        const rejected = [];
        let device = null;
        if (req.method === 'POST') {
          const b = await readBody(req);
          const changes = Array.isArray(b.changes) ? b.changes.slice(0, MAX_CHANGES) : [];
          device = clean(b.device, 60) || null;
          for (const ch of changes) {
            const store = clean(ch.store, 30), id = clean(ch.id, 80);
            if (!STORES.includes(store) || !id) { rejected.push({ store, id, why: 'unknown_store' }); continue; }
            if (!canWriteStore(u.role, store)) { rejected.push({ store, id, why: 'forbidden' }); continue; }
            const updatedAt = Math.max(0, Math.floor(Number(ch.updatedAt) || 0));
            const data = JSON.stringify(ch.data ?? null);
            const existing = db.prepare('SELECT updated_at FROM records WHERE clinic_id = ? AND store = ? AND rec_id = ?').get(u.clinic_id, store, id);
            if (existing && existing.updated_at >= updatedAt) continue;
            const rev = nextRev(db, u.clinic_id);
            db.prepare(`INSERT INTO records (clinic_id, store, rec_id, data, updated_at, rev, device, deleted)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (clinic_id, store, rec_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, rev = excluded.rev, device = excluded.device, deleted = excluded.deleted`)
              .run(u.clinic_id, store, id, data, updatedAt, rev, device, ch.deleted ? 1 : 0);
          }
        } else if (req.method !== 'GET') {
          return send(res, 405, { error: 'method' }, origin);
        }
        // A device does not need to be handed back the changes it just sent.
        const rows = device
          ? db.prepare('SELECT store, rec_id, data, updated_at, rev, deleted FROM records WHERE clinic_id = ? AND rev > ? AND (device IS NULL OR device != ?) ORDER BY rev LIMIT ?').all(u.clinic_id, since, device, MAX_PULL)
          : db.prepare('SELECT store, rec_id, data, updated_at, rev, deleted FROM records WHERE clinic_id = ? AND rev > ? ORDER BY rev LIMIT ?').all(u.clinic_id, since, MAX_PULL);
        // rev must advance only to the last row handed out, or a client that pages would skip everything in between.
        const rev = rows.length ? rows[rows.length - 1].rev : since;
        const head = db.prepare('SELECT rev FROM clinics WHERE id = ?').get(u.clinic_id).rev;
        const total = db.prepare('SELECT COUNT(*) AS n FROM records WHERE clinic_id = ?').get(u.clinic_id).n;
        return send(res, 200, {
          rev,
          head,
          total,
          more: rows.length === MAX_PULL,
          rejected,
          changes: rows.map((r) => ({ store: r.store, id: r.rec_id, data: JSON.parse(r.data), updatedAt: r.updated_at, rev: r.rev, deleted: !!r.deleted })),
        }, origin);
      }

      return send(res, 404, { error: 'not_found' }, origin);
    } catch (err) {
      if (process.env.CDP_DEBUG) console.error('[sync]', req.method, path, err && err.stack || err);
      const code = err.message === 'bad json' || err.message === 'too large' ? 400 : 500;
      return send(res, code, { error: err.message === 'bad json' ? 'bad_json' : 'server_error' }, origin);
    }
  };
}
