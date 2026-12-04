// ClinicDesk Pro cloud API on Supabase Postgres. Same routes as server/ (accounts + /api/sync) plus public routes
// for the patient pages: snapshot, online booking, booking lookup and self check-in.
import { hashPassword, checkPassword, newToken, SESSION_DAYS } from './auth.js';
import { MAX_FILE } from './storage.js';
import { PERMS, can, canWriteStore } from './perms.js';
import { checkInState } from '../src/util.js';
import { portalData, phoneKey, codeMatches, cancelReason } from '../src/portal.js';
import { createHmac } from 'node:crypto';

const STORES = ['patients', 'doctors', 'appointments', 'visits', 'invoices', 'expenses', 'attachments', 'dental', 'procedures', 'vascular', 'vaccinations', 'growth', 'activity', 'outbox', 'waLeads', 'labOrders', 'stock', 'stockMoves', 'staff', 'leave', 'packages', 'treasury', 'settings'];
const MAX_CHANGES = 400, MAX_PULL = 1000;
const SESSION_MS = SESSION_DAYS * 24 * 3600 * 1000;
const uid = (p) => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e || ''));
const clean = (s, max = 120) => String(s || '').trim().slice(0, max);
const digits = (s) => String(s || '').replace(/\D/g, '');
const cairoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const addDaysIso = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const shortName = (n) => { const w = String(n || '').split(' ').filter(Boolean); return w.length > 1 ? `${w[0]} ${w[1][0]}.` : (w[0] || ''); };
const PORTAL_TOKEN_MS = 30 * 60 * 1000; // the patient's portal session
const PORTAL_MAX_FAILS = 5, PORTAL_LOCK_MS = 15 * 60 * 1000;
const DOC_PUBLIC = ['id', 'name', 'nameAr', 'specialty', 'specialtyAr', 'color', 'room', 'start', 'end', 'slot', 'days', 'off', 'bookingMode', 'maxPerDay', 'fee', 'photo', 'services', 'updatedAt'];

export function createApp(db, { allowOrigin = '*', allowSignup = false, publicClinic = '', storage = null } = {}) {
  const attempts = new Map();
  const throttled = (ip) => { const a = attempts.get(ip); return !!a && Date.now() <= a.reset && a.count >= 20; };
  const noteAttempt = (ip) => { const a = attempts.get(ip); if (!a || Date.now() > a.reset) attempts.set(ip, { count: 1, reset: Date.now() + 600000 }); else a.count += 1; };

  const send = (res, code, body) => {
    const text = JSON.stringify(body);
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('access-control-allow-origin', allowOrigin);
    res.setHeader('access-control-allow-headers', 'authorization, content-type');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    res.setHeader('cache-control', 'no-store');
    res.end(text);
  };
  const readBody = async (req) => {
    if (req.body !== undefined && req.body !== null) { if (typeof req.body === 'string') { try { return JSON.parse(req.body || '{}'); } catch { throw new Error('bad json'); } } if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}'); return req.body; }
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 4_000_000) throw new Error('too large'); chunks.push(c); }
    try { return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; } catch { throw new Error('bad json'); }
  };

  // Patient files are uploaded as raw bytes, not JSON, so they need their own reader.
  const readRaw = async (req) => {
    if (req.body !== undefined && req.body !== null) {
      if (Buffer.isBuffer(req.body)) return req.body;
      if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
      throw new Error('bad body');
    }
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > MAX_FILE) throw new Error('too large'); chunks.push(c); }
    return Buffer.concat(chunks);
  };

  const userFor = async (req) => {
    const h = String(req.headers.authorization || '');
    const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    const s = (await db.select('cdp_sessions', { select: 'token,expires_at,user_id', token: 'eq.' + token }))[0];
    if (!s || Number(s.expires_at) < Date.now()) return null;
    const u = (await db.select('cdp_users', { select: 'id,clinic_id,name,email,role', id: 'eq.' + s.user_id }))[0];
    if (!u) return null;
    const c = (await db.select('cdp_clinics', { select: 'name', id: 'eq.' + u.clinic_id }))[0];
    return { ...u, clinic_name: c ? c.name : '', token };
  };
  const newSession = async (userId) => { const token = newToken(); await db.insert('cdp_sessions', { token, user_id: userId, created_at: Date.now(), expires_at: Date.now() + SESSION_MS }); return token; };
  const me = (u) => ({ user: { id: u.id, name: u.name, email: u.email, role: u.role, clinicId: u.clinic_id }, clinic: { id: u.clinic_id, name: u.clinic_name }, perms: PERMS[u.role] || [] });

  // ---- patient portal ----
  // The code the clinic issues plus the patient's date of birth, checked here and not in the browser.
  // Five wrong tries lock the code for a while, and the clinic has to issue a new one.
  const portalSecret = () => process.env.CDP_PORTAL_SECRET || process.env.SUPABASE_SERVICE_KEY || 'clinicdesk-portal';
  const portalSign = (clinicId, patientId, exp) => createHmac('sha256', portalSecret()).update(clinicId + '|' + patientId + '|' + exp).digest('hex').slice(0, 32);
  const portalToken = (clinicId, patientId) => { const exp = Date.now() + PORTAL_TOKEN_MS; return patientId + '.' + exp + '.' + portalSign(clinicId, patientId, exp); };
  const portalCheck = (clinicId, token) => {
    const [pid, exp, sig] = String(token || '').split('.');
    if (!pid || !exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
    return portalSign(clinicId, pid, exp) === sig ? pid : null;
  };
  const dobOf = (s) => String(s || '').trim().slice(0, 10);

  async function findPatientByPhone(clinicId, phone) {
    const k = phoneKey(phone);
    if (!k) return null;
    const exact = await db.select('cdp_records', { select: 'rec_id,data', clinic_id: 'eq.' + clinicId, store: 'eq.patients', deleted: 'eq.false', 'data->>phone': 'eq.' + String(phone).trim(), limit: '5' });
    const hit = exact.map((r) => ({ ...r.data, id: r.rec_id })).find((p) => phoneKey(p.phone) === k);
    if (hit) return hit;
    // Phone numbers are written many ways, so fall back to comparing the last nine digits.
    const rows = await db.select('cdp_records', { select: 'rec_id,data', clinic_id: 'eq.' + clinicId, store: 'eq.patients', deleted: 'eq.false', limit: '3000' });
    return rows.map((r) => ({ ...r.data, id: r.rec_id })).find((p) => phoneKey(p.phone) === k) || null;
  }

  async function portalView(clinicId, patientId) {
    const [settings, doctors, appts, visits, labs, invs, files] = await Promise.all([
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.settings', rec_id: 'eq.main' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.doctors', deleted: 'eq.false' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.appointments', deleted: 'eq.false', 'data->>patientId': 'eq.' + patientId, limit: '500' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.visits', deleted: 'eq.false', 'data->>patientId': 'eq.' + patientId, limit: '500' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.labOrders', deleted: 'eq.false', 'data->>patientId': 'eq.' + patientId, limit: '500' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.invoices', deleted: 'eq.false', 'data->>patientId': 'eq.' + patientId, limit: '500' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.attachments', deleted: 'eq.false', 'data->>patientId': 'eq.' + patientId, limit: '300' }),
    ]);
    const patient = (await db.select('cdp_records', { select: 'rec_id,data', clinic_id: 'eq.' + clinicId, store: 'eq.patients', rec_id: 'eq.' + patientId }))[0];
    if (!patient || patient.data.deleted) return null;
    const d = {
      settings: settings[0] ? settings[0].data : {},
      doctors: doctors.map((r) => r.data),
      patients: [{ ...patient.data, id: patient.rec_id }],
      appointments: appts.map((r) => r.data), visits: visits.map((r) => r.data),
      labOrders: labs.map((r) => r.data), invoices: invs.map((r) => r.data), attachments: files.map((r) => r.data),
    };
    const v = portalData(d, patientId);
    if (!v) return null;
    // Never hand the portal code back to the browser.
    const { portalCode, portalCodeAt, portalCodeExp, ...safe } = v.patient;
    return { ...v, patient: safe };
  }

  async function portalFails(clinicId, patientId) {
    const r = (await db.select('cdp_portal', { select: 'fails,locked_until', clinic_id: 'eq.' + clinicId, patient_id: 'eq.' + patientId }))[0];
    return { fails: r ? Number(r.fails) || 0 : 0, lockedUntil: r ? Number(r.locked_until) || 0 : 0 };
  }
  async function notePortalFail(clinicId, patientId, fails) {
    const next = fails + 1;
    const lockedUntil = next >= PORTAL_MAX_FAILS ? Date.now() + PORTAL_LOCK_MS : 0;
    await db.upsert('cdp_portal', { clinic_id: clinicId, patient_id: patientId, fails: lockedUntil ? 0 : next, locked_until: lockedUntil, updated_at: Date.now() });
    return { fails: next, lockedUntil };
  }
  const clearPortalFails = (clinicId, patientId) => db.upsert('cdp_portal', { clinic_id: clinicId, patient_id: patientId, fails: 0, locked_until: 0, updated_at: Date.now() });

  // ---- public (patient-facing) ----
  const clinicOf = (req, url, body) => clean((body && body.c) || url.searchParams.get('c') || publicClinic, 60);

  async function snapshot(clinicId) {
    const T = cairoToday();
    const [settings, doctors, appts] = await Promise.all([
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.settings', rec_id: 'eq.main' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.doctors', deleted: 'eq.false' }),
      db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.appointments', deleted: 'eq.false', and: `(data->>date.gte.${T},data->>date.lte.${addDaysIso(T, 30)})`, limit: '3000' }),
    ]);
    if (!settings[0]) return null;
    const need = [...new Set(appts.map((r) => r.data.patientId).filter(Boolean))];
    const names = {};
    if (need.length) {
      const ps = await db.select('cdp_records', { select: 'rec_id,data->name', clinic_id: 'eq.' + clinicId, store: 'eq.patients', rec_id: 'in.(' + need.map((x) => '"' + String(x).replace(/"/g, '') + '"').join(',') + ')' });
      for (const p of ps) names[p.rec_id] = p.name;
    }
    return {
      today: T, now: Date.now(),
      clinic: settings[0].data.clinic || {},
      doctors: doctors.map((r) => { const o = {}; for (const k of DOC_PUBLIC) if (r.data[k] !== undefined) o[k] = r.data[k]; return o; }),
      appointments: appts.map((r) => { const a = r.data; return { id: a.id, doctorId: a.doctorId, date: a.date, time: a.time, status: a.status, queueNo: a.queueNo || null, checkedAt: a.checkedAt || null, bookingType: a.bookingType || null, turnNo: a.turnNo || null, patientId: null, guest: { name: shortName(a.patientId ? names[a.patientId] : (a.guest && a.guest.name)) } }; }),
    };
  }

  async function findAppt(clinicId, ref) {
    const code = String(ref || '').trim().toUpperCase().slice(0, 40);
    if (!code) return null;
    const rows = await db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + clinicId, store: 'eq.appointments', 'data->>ref': 'eq.' + code, limit: '5' });
    return rows.map((r) => r.data).find((a) => !a.deleted) || null;
  }
  async function phoneOfAppt(clinicId, a) {
    if (!a.patientId) return (a.guest && a.guest.phone) || '';
    const p = (await db.select('cdp_records', { select: 'data->phone', clinic_id: 'eq.' + clinicId, store: 'eq.patients', rec_id: 'eq.' + a.patientId }))[0];
    return (p && p.phone) || '';
  }
  const phoneMatches = (stored, typed) => { const t = digits(typed); return t.length >= 4 && digits(stored).endsWith(t); };
  const mineView = (a, doctors) => { const d = doctors.find((x) => x.id === a.doctorId); return { id: a.id, ref: a.ref, name: (a.guest && a.guest.name) || '', date: a.date, time: a.time, status: a.status, service: a.service, doctorId: a.doctorId, queueNo: a.queueNo || null, bookingType: a.bookingType || null, turnNo: a.turnNo || null, doctor: d ? { name: d.name, nameAr: d.nameAr, room: d.room } : null }; };

  return async function handler(req, res) {
    const url = new URL(req.url, 'http://local');
    const path = url.pathname.replace(/\/+$/, '') || '/api';
    if (req.method === 'OPTIONS') return send(res, 204, {});
    try {
      if (path === '/api/health') return send(res, 200, { ok: true, time: Date.now(), signup: allowSignup });

      // ----- accounts -----
      if (path === '/api/signup' && req.method === 'POST') {
        if (!allowSignup) return send(res, 403, { error: 'signup_closed' });
        const b = await readBody(req);
        const clinicName = clean(b.clinicName), name = clean(b.name), email = clean(b.email, 160).toLowerCase(), password = String(b.password || '');
        if (!clinicName) return send(res, 400, { error: 'clinic_name_required' });
        if (!name) return send(res, 400, { error: 'name_required' });
        if (!emailOk(email)) return send(res, 400, { error: 'email_invalid' });
        if (password.length < 8) return send(res, 400, { error: 'password_short' });
        if ((await db.select('cdp_users', { select: 'id', email: 'eq.' + email }))[0]) return send(res, 409, { error: 'email_taken' });
        const clinicId = uid('cl'), userId = uid('u'); const { salt, hash } = hashPassword(password);
        await db.insert('cdp_clinics', { id: clinicId, name: clinicName, rev: 0, created_at: Date.now() });
        await db.insert('cdp_users', { id: userId, clinic_id: clinicId, email, name, role: 'owner', salt, hash, created_at: Date.now() });
        const token = await newSession(userId);
        return send(res, 200, { token, ...me({ id: userId, clinic_id: clinicId, name, email, role: 'owner', clinic_name: clinicName }) });
      }
      if (path === '/api/login' && req.method === 'POST') {
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
        if (throttled(ip)) return send(res, 429, { error: 'too_many_attempts' });
        const b = await readBody(req);
        const email = clean(b.email, 160).toLowerCase(), password = String(b.password || '');
        const u = (await db.select('cdp_users', { select: '*', email: 'eq.' + email }))[0];
        if (!u || !checkPassword(password, u.salt, u.hash)) { noteAttempt(ip); return send(res, 401, { error: 'bad_credentials' }); }
        attempts.delete(ip);
        const c = (await db.select('cdp_clinics', { select: 'name', id: 'eq.' + u.clinic_id }))[0];
        const token = await newSession(u.id);
        return send(res, 200, { token, ...me({ ...u, clinic_name: c ? c.name : '' }) });
      }
      if (path === '/api/logout' && req.method === 'POST') {
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        await db.remove('cdp_sessions', { token: 'eq.' + u.token });
        return send(res, 200, { ok: true });
      }
      if (path === '/api/me' && req.method === 'GET') { const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' }); return send(res, 200, me(u)); }
      if (path === '/api/team' && req.method === 'GET') {
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        return send(res, 200, { users: await db.select('cdp_users', { select: 'id,name,email,role,created_at', clinic_id: 'eq.' + u.clinic_id, order: 'created_at' }) });
      }
      if (path === '/api/team' && req.method === 'POST') {
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        if (!can(u.role, 'team.manage')) return send(res, 403, { error: 'forbidden', need: 'team.manage' });
        const b = await readBody(req);
        const name = clean(b.name), email = clean(b.email, 160).toLowerCase(), role = clean(b.role, 20), password = String(b.password || '');
        if (!name || !emailOk(email) || password.length < 8) return send(res, 400, { error: 'invalid_user' });
        if (!PERMS[role] || role === 'owner') return send(res, 400, { error: 'invalid_role' });
        if ((await db.select('cdp_users', { select: 'id', email: 'eq.' + email }))[0]) return send(res, 409, { error: 'email_taken' });
        const { salt, hash } = hashPassword(password);
        await db.insert('cdp_users', { id: uid('u'), clinic_id: u.clinic_id, email, name, role, salt, hash, created_at: Date.now() });
        return send(res, 200, { ok: true });
      }

      // ----- sync (staff) -----
      if (path === '/api/sync') {
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        const since = Number(url.searchParams.get('since') || 0) || 0;
        const rejected = []; let device = null;
        if (req.method === 'POST') {
          const b = await readBody(req);
          const changes = Array.isArray(b.changes) ? b.changes.slice(0, MAX_CHANGES) : [];
          device = clean(b.device, 60) || null;
          const ok = [];
          for (const ch of changes) {
            const store = clean(ch.store, 30), id = clean(ch.id, 80);
            if (!STORES.includes(store) || !id) { rejected.push({ store, id, why: 'unknown_store' }); continue; }
            if (!canWriteStore(u.role, store)) { rejected.push({ store, id, why: 'forbidden' }); continue; }
            ok.push({ store, id, data: ch.data ?? null, updatedAt: Math.max(0, Math.floor(Number(ch.updatedAt) || 0)), deleted: !!ch.deleted });
          }
          if (ok.length) await db.rpc('cdp_push', { p_clinic: u.clinic_id, p_device: device, p_changes: ok });
        } else if (req.method !== 'GET') return send(res, 405, { error: 'method' });
        const params = { select: 'store,rec_id,data,updated_at,rev,deleted', clinic_id: 'eq.' + u.clinic_id, rev: 'gt.' + since, order: 'rev', limit: String(MAX_PULL) };
        if (device) params.or = `(device.is.null,device.neq.${device})`;
        const rows = await db.select('cdp_records', params);
        const rev = rows.length ? Number(rows[rows.length - 1].rev) : since;
        const head = Number((await db.select('cdp_clinics', { select: 'rev', id: 'eq.' + u.clinic_id }))[0].rev);
        return send(res, 200, { rev, head, total: rows.length, more: rows.length === MAX_PULL, rejected,
          changes: rows.map((r) => ({ store: r.store, id: r.rec_id, data: r.data, updatedAt: Number(r.updated_at), rev: Number(r.rev), deleted: !!r.deleted })) });
      }

      // ----- patient files (photos, X-rays, lab PDFs) -----
      // The bytes live in a private storage bucket; a signed-in staff member's token is the only way in.
      if (path === '/api/file') {
        if (!storage) return send(res, 501, { error: 'storage_off' });
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        const id = clean(url.searchParams.get('id'), 80).replace(/[^A-Za-z0-9_-]/g, '');
        if (!id) return send(res, 400, { error: 'id_required' });
        const objPath = u.clinic_id + '/' + id;
        if (req.method === 'POST') {
          if (!canWriteStore(u.role, 'attachments')) return send(res, 403, { error: 'forbidden', need: 'clinical.edit' });
          const bytes = await readRaw(req);
          if (!bytes.length) return send(res, 400, { error: 'empty' });
          if (bytes.length > MAX_FILE) return send(res, 413, { error: 'too_large' });
          const mime = String(req.headers['content-type'] || 'application/octet-stream').slice(0, 100);
          await storage.put(objPath, bytes, mime);
          return send(res, 200, { ok: true, id, size: bytes.length, mime });
        }
        if (req.method === 'GET') {
          if (!canWriteStore(u.role, 'attachments') && !can(u.role, 'clinical.view')) return send(res, 403, { error: 'forbidden' });
          const o = await storage.get(objPath);
          if (!o) return send(res, 404, { error: 'not_found' });
          res.statusCode = 200;
          res.setHeader('content-type', o.mime);
          res.setHeader('cache-control', 'no-store');
          res.setHeader('access-control-allow-origin', allowOrigin);
          res.end(o.bytes);
          return;
        }
        if (req.method === 'DELETE') {
          if (!canWriteStore(u.role, 'attachments')) return send(res, 403, { error: 'forbidden' });
          await storage.remove(objPath);
          return send(res, 200, { ok: true });
        }
        return send(res, 405, { error: 'method' });
      }
      // Re-entering the password to unlock an idle screen. Checks the password only; it does not create a session.
      if (path === '/api/verify' && req.method === 'POST') {
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
        if (throttled(ip)) return send(res, 429, { error: 'too_many_attempts' });
        const u = await userFor(req); if (!u) return send(res, 401, { error: 'unauthorized' });
        const b = await readBody(req);
        const row = (await db.select('cdp_users', { select: 'salt,hash', id: 'eq.' + u.id }))[0];
        if (!row || !checkPassword(String(b.password || ''), row.salt, row.hash)) { noteAttempt(ip); return send(res, 401, { error: 'bad_credentials' }); }
        attempts.delete(ip);
        return send(res, 200, { ok: true });
      }

      // ----- public routes: no login, no private data -----
      // The patient portal: phone + the code from the clinic + date of birth. Returns only that patient's records.
      if (path === '/api/public/portal' && req.method === 'POST') {
        const b = await readBody(req); const c = clinicOf(req, url, b); if (!c) return send(res, 400, { error: 'clinic_required' });
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
        if (throttled(ip)) return send(res, 429, { error: 'too_many_attempts' });
        // A token from an earlier sign-in reopens the same record without asking again.
        const again = portalCheck(c, b.token);
        if (again) { const view = await portalView(c, again); if (view) return send(res, 200, { token: portalToken(c, again), view }); return send(res, 401, { error: 'unauthorized' }); }
        const p = await findPatientByPhone(c, b.phone);
        if (!p) { noteAttempt(ip); return send(res, 200, { error: 'no_patient' }); }
        const lock = await portalFails(c, p.id);
        if (lock.lockedUntil > Date.now()) return send(res, 429, { error: 'locked' });
        const codeOk = codeMatches(p, b.code);
        const dobOk = !p.birth || dobOf(b.dob) === dobOf(p.birth);
        if (!codeOk || !dobOk) {
          noteAttempt(ip);
          const f = await notePortalFail(c, p.id, lock.fails);
          return send(res, 200, { error: 'bad_code', locked: f.lockedUntil > Date.now() });
        }
        await clearPortalFails(c, p.id);
        const view = await portalView(c, p.id);
        if (!view) return send(res, 200, { error: 'no_patient' });
        return send(res, 200, { token: portalToken(c, p.id), view });
      }
      // One of the patient's own files (X-ray, photo, report), opened from the portal with their token.
      if (path === '/api/public/portal/file' && req.method === 'GET') {
        if (!storage) return send(res, 501, { error: 'storage_off' });
        const c = clinicOf(req, url); if (!c) return send(res, 400, { error: 'clinic_required' });
        const pid = portalCheck(c, req.headers['x-portal-token']);
        if (!pid) return send(res, 401, { error: 'unauthorized' });
        const id = clean(url.searchParams.get('id'), 80).replace(/[^A-Za-z0-9_-]/g, '');
        const rec = (await db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + c, store: 'eq.attachments', rec_id: 'eq.' + id }))[0];
        if (!rec || !rec.data || rec.data.patientId !== pid || rec.data.deleted) return send(res, 404, { error: 'not_found' });
        const o = await storage.get(c + '/' + id);
        if (!o) return send(res, 404, { error: 'no_bytes' });
        res.statusCode = 200;
        res.setHeader('content-type', o.mime);
        res.setHeader('cache-control', 'no-store');
        res.setHeader('access-control-allow-origin', allowOrigin);
        res.end(o.bytes);
        return;
      }
      // A patient cancelling their own appointment from the portal. The token proves which record they opened.
      if (path === '/api/public/portal/cancel' && req.method === 'POST') {
        const b = await readBody(req); const c = clinicOf(req, url, b); if (!c) return send(res, 400, { error: 'clinic_required' });
        const pid = portalCheck(c, b.token);
        if (!pid) return send(res, 401, { error: 'unauthorized' });
        const apptId = clean(b.apptId, 80);
        const row = (await db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + c, store: 'eq.appointments', rec_id: 'eq.' + apptId }))[0];
        if (!row || !row.data || row.data.patientId !== pid || row.data.deleted) return send(res, 404, { error: 'not_found' });
        const st = (await db.select('cdp_records', { select: 'data', clinic_id: 'eq.' + c, store: 'eq.settings', rec_id: 'eq.main' }))[0];
        const hours = Number((st && st.data && st.data.portalCancelHours) || 24);
        const why = cancelReason(row.data, Date.now(), hours);
        if (why) return send(res, 409, { error: why });
        const now = Date.now();
        const data = { ...row.data, status: 'cancelled', cancelledBy: 'patient', cancelledAt: now, updatedAt: now };
        await db.rpc('cdp_push', { p_clinic: c, p_device: 'portal', p_changes: [{ store: 'appointments', id: apptId, data, updatedAt: now, deleted: false }] });
        return send(res, 200, { ok: true, view: await portalView(c, pid) });
      }
      if (path === '/api/public/snapshot' && req.method === 'GET') {
        const c = clinicOf(req, url); if (!c) return send(res, 400, { error: 'clinic_required' });
        const s = await snapshot(c); if (!s) return send(res, 404, { error: 'clinic_not_found' });
        return send(res, 200, s);
      }
      if (path === '/api/public/book' && req.method === 'POST') {
        const b = await readBody(req); const c = clinicOf(req, url, b); if (!c) return send(res, 400, { error: 'clinic_required' });
        const name = clean(b.name, 80), phone = clean(b.phone, 30);
        if (name.length < 3) return send(res, 400, { error: 'name_invalid' });
        if (!/^\+?[\d\s-]{8,}$/.test(phone)) return send(res, 400, { error: 'phone_invalid' });
        const date = clean(b.date, 10), time = clean(b.time, 5), doctorId = clean(b.doctorId, 80);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < cairoToday() || date > addDaysIso(cairoToday(), 60)) return send(res, 400, { error: 'date_invalid' });
        if (!/^\d{2}:\d{2}$/.test(time)) return send(res, 400, { error: 'time_invalid' });
        const ref = 'CD-' + Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
        const appt = { id: uid('a'), ref, guest: { name, phone }, doctorId, date, time, service: clean(b.service, 30) || 'consult', bookingType: b.bookingType === 'turn' ? 'turn' : 'slot' };
        const out = await db.rpc('cdp_book', { p_clinic: c, p_appt: appt, p_now: Date.now() });
        if (out.error) return send(res, out.error === 'no_doctor' ? 400 : 409, { error: out.error });
        const a = out.appt;
        return send(res, 200, { appt: { id: a.id, ref: a.ref, date: a.date, time: a.time, doctorId: a.doctorId, service: a.service, status: a.status, turnNo: a.turnNo || null, bookingType: a.bookingType } });
      }
      if (path === '/api/public/booking' && req.method === 'POST') {
        const b = await readBody(req); const c = clinicOf(req, url, b); if (!c) return send(res, 400, { error: 'clinic_required' });
        const a = await findAppt(c, b.ref);
        if (!a || !phoneMatches(await phoneOfAppt(c, a), b.phone)) return send(res, 200, { found: false });
        const snap = await snapshot(c);
        return send(res, 200, { found: true, appt: mineView(a, snap ? snap.doctors : []) });
      }
      if (path === '/api/public/checkin' && req.method === 'POST') {
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
        if (throttled(ip)) return send(res, 429, { error: 'too_many_attempts' });
        const b = await readBody(req); const c = clinicOf(req, url, b); if (!c) return send(res, 400, { error: 'clinic_required' });
        const a = await findAppt(c, b.ref);
        const T = cairoToday();
        const st = checkInState(a ? [a] : [], b.ref, T);
        if (st.code === 'empty') return send(res, 200, { code: 'empty' });
        if (!a || !phoneMatches(await phoneOfAppt(c, a), b.phone)) { noteAttempt(ip); return send(res, 200, { code: 'not_found' }); }
        const snap = await snapshot(c); const docs = snap ? snap.doctors : [];
        let cur = a, code = st.code;
        if (b.action === 'arrive' && st.code === 'ready' && a.status === 'scheduled') {
          const out = await db.rpc('cdp_checkin', { p_clinic: c, p_id: a.id, p_now: Date.now() });
          if (out) { cur = out; code = 'ready'; }
        }
        // How many are ahead: checked-in numbers lower than this one, same doctor and day.
        let ahead = null;
        if (cur.status === 'checked_in' && cur.queueNo) ahead = (snap ? snap.appointments : []).filter((x) => x.doctorId === cur.doctorId && x.date === cur.date && x.status === 'checked_in' && x.queueNo && x.queueNo < cur.queueNo).length;
        return send(res, 200, { code, appt: mineView(cur, docs), ahead });
      }

      return send(res, 404, { error: 'not_found' });
    } catch (err) {
      if (process.env.CDP_DEBUG) console.error('[cloud]', req.method, path, err && err.stack || err);
      const code = err.message === 'bad json' || err.message === 'too large' ? 400 : 500;
      return send(res, code, { error: err.message === 'bad json' ? 'bad_json' : 'server_error' });
    }
  };
}
