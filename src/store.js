// Local-first data layer: everything lives in this browser's IndexedDB (works offline).
// A tiny in-memory mirror feeds React; BroadcastChannel keeps other open tabs (e.g. the waiting-room screen) in sync.
import { useSyncExternalStore } from 'react';
import { uid } from './util.js';
import { stamp, readCloud, writeCloud, deviceId, pendingChanges, mergeIncoming, api } from './sync.js';
import { SERVER } from './mode.js';

const DB_NAME = 'clinicdesk-pro';
export const STORES = ['patients', 'doctors', 'appointments', 'visits', 'invoices', 'expenses', 'attachments', 'dental', 'procedures', 'vascular', 'vaccinations', 'growth', 'activity', 'outbox', 'waLeads', 'labOrders', 'stock', 'stockMoves', 'staff', 'leave', 'packages', 'treasury', 'settings'];
let db = null;
const savedBranch = typeof localStorage !== 'undefined' ? localStorage.getItem('cdp-branch') || '' : '';
let state = { ready: false, session: null, branch: savedBranch };
const subs = new Set();
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('clinicdesk-pro') : null;

const emit = () => { state = { ...state }; subs.forEach((f) => f()); };
export const getState = () => state;
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useData = () => useSyncExternalStore(subscribe, getState);
// ---- branches ----
// The active branch is a view filter kept per browser, not per account.
export function setBranch(id) {
  if (id) localStorage.setItem('cdp-branch', id); else localStorage.removeItem('cdp-branch');
  state = { ...state, branch: id || '' }; emit();
}
export const activeBranch = () => state.branch || '';

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 7);
    r.onupgradeneeded = () => { const d = r.result; [...STORES, 'blobs'].forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(store, mode); const out = fn(t.objectStore(store));
  t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error);
});
const readAll = (s) => tx(s, 'readonly', (o) => o.getAll());

export async function reloadAll() {
  const next = {};
  for (const s of STORES) next[s] = await readAll(s);
  const settings = next.settings.find((x) => x.id === 'main') || null;
  // A browser that has joined a clinic waits for the server's settings before it shows any page.
  state = { ...state, ...next, settings, ready: !!settings };
  emit();
}

// ---- permissions ----
export const PERMS = [
  'patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage',
  'billing.view', 'billing.edit', 'reports.view', 'trash.manage', 'team.manage', 'log.view', 'settings.edit',
];
const STORE_PERM = { labOrders: 'clinical.edit', visits: 'clinical.edit', attachments: 'clinical.edit', dental: 'clinical.edit', procedures: 'clinical.edit', vascular: 'clinical.edit', vaccinations: 'clinical.edit', growth: 'clinical.edit', invoices: 'billing.edit', expenses: 'billing.edit', patients: 'patients.edit', doctors: 'settings.edit', staff: 'team.manage', leave: 'team.manage', packages: 'billing.edit', treasury: 'billing.edit' };
export function can(perm, s = state) {
  const u = s.session; if (!u || !s.settings) return false;
  return !!(s.settings.perms[u.role] || {})[perm];
}
export function currentUser() { return state.session; }
export function signIn(userId) {
  const u = (state.settings?.users || []).find((x) => x.id === userId); if (!u) return;
  sessionStorage.setItem('cdp-user', userId); state = { ...state, session: u }; emit(); log('sign in', 'session', u.name);
}
export function signOut() {
  if (SERVER) {
    // A shared reception PC must not keep patient data after sign-out.
    const cfg = readCloud(); if (cfg && cfg.token) api(cfg.url, '/api/logout', { method: 'POST', token: cfg.token }).catch(() => {});
    stopPoll(); writeCloud(null); localStorage.removeItem(DIRTY_KEY); dirty = new Set();
    wipeAll().then(() => emit());
    return;
  }
  sessionStorage.removeItem('cdp-user'); state = { ...state, session: null }; emit();
}
// Server mode: a person signs in with their own account. The server's role names map onto the app's permission sets.
const ROLE_MAP = { owner: 'admin', manager: 'admin', doctor: 'doctor', reception: 'receptionist', nurse: 'doctor', accountant: 'accountant' };
const sessionFromServer = (u) => ({ id: u.id, name: u.name, nameAr: u.name, email: u.email, role: ROLE_MAP[u.role] || 'receptionist', serverRole: u.role, title: u.role });
export function restoreSession() {
  if (SERVER) { const cfg = readCloud(); if (cfg && cfg.token && cfg.user) { state = { ...state, session: sessionFromServer(cfg.user) }; emit(); } return; }
  const id = sessionStorage.getItem('cdp-user'); const u = (state.settings?.users || []).find((x) => x.id === id);
  if (u) { state = { ...state, session: u }; emit(); }
}

// ---- writes ----
export async function save(store, rec, opts = {}) {
  const need = STORE_PERM[store];
  if (!opts.pub && need && !can(need)) throw new Error('forbidden:' + need);
  const r = { ...rec, id: rec.id || uid(store[0]), updatedAt: stamp(rec.updatedAt) };
  await tx(store, 'readwrite', (o) => o.put(r));
  // state.settings is the single settings record, so the same key can hold an object rather than a list.
  const list = Array.isArray(state[store]) ? state[store] : [];
  const i = list.findIndex((x) => x.id === r.id);
  state = { ...state, [store]: i < 0 ? [...list, r] : list.map((x) => (x.id === r.id ? r : x)) };
  if (store === 'settings') state.settings = r;
  emit(); bc && bc.postMessage('changed');
  markDirty(store, r.id); scheduleSync();
  return r;
}
// Settings is one record; patch it from the latest copy so two quick saves don't clobber each other.
export async function patchSettings(patch) { return save('settings', { ...(state.settings || {}), ...patch }); }
export async function bulk(store, recs) {
  await new Promise((res, rej) => { const t = db.transaction(store, 'readwrite'); const o = t.objectStore(store); recs.forEach((r) => o.put(r)); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
export async function hardDelete(store, id) {
  await tx(store, 'readwrite', (o) => o.delete(id));
  if (store === 'attachments') { await tx('blobs', 'readwrite', (o) => o.delete(id)); deleteBlobOnServer(id); }
  state = { ...state, [store]: state[store].filter((x) => x.id !== id) }; emit(); bc && bc.postMessage('changed');
}
export const softDelete = (store, rec, label) => { log('moved to recycle bin', store, label); return save(store, { ...rec, deleted: Date.now() }); };
export const restore = (store, rec, label) => { log('restored', store, label); const { deleted, ...r } = rec; return save(store, r); };
export async function putBlob(id, blob) { await tx('blobs', 'readwrite', (o) => o.put({ id, blob })); }
export async function getBlob(id) { const r = await tx('blobs', 'readonly', (o) => o.get(id)); return r?.blob; }
export async function dropBlob(id) { await tx('blobs', 'readwrite', (o) => o.delete(id)); }

// ---- patient files on the clinic server ----
// The record (title, date, thumbnail) always syncs; the full file goes to the server too, so another device can open it.
export const FILE_MAX = 4_000_000;
export async function uploadBlob(id, blob) {
  const cfg = readCloud(); if (!cfg || !cfg.token) return false;
  const res = await fetch('/api/file?id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { authorization: 'Bearer ' + cfg.token, 'content-type': blob.type || 'application/octet-stream' },
    body: blob,
  });
  return res.ok;
}
export async function downloadBlob(id) {
  const cfg = readCloud(); if (!cfg || !cfg.token) return null;
  const res = await fetch('/api/file?id=' + encodeURIComponent(id), { headers: { authorization: 'Bearer ' + cfg.token } });
  if (!res.ok) return null;
  const b = await res.blob(); await putBlob(id, b); return b;
}
export function deleteBlobOnServer(id) {
  const cfg = readCloud(); if (!cfg || !cfg.token) return;
  fetch('/api/file?id=' + encodeURIComponent(id), { method: 'DELETE', headers: { authorization: 'Bearer ' + cfg.token } }).catch(() => {});
}

export function log(action, entity, label) {
  const u = state.session;
  return save('activity', { ts: Date.now(), user: u ? u.name : 'Public booking page', role: u ? u.role : 'public', action, entity, label }, { pub: true });
}

export async function wipeAll() {
  for (const s of [...STORES, 'blobs']) await tx(s, 'readwrite', (o) => o.clear());
  state = { ready: false, session: null }; emit();
}

export async function boot(seedFn) {
  db = await openDB();
  await reloadAll();
  // A browser that has joined a clinic takes its data from the server instead of seeding demo records.
  if (!SERVER && !state.settings && !localStorage.getItem('cdp-joined')) { await seedFn({ save, putBlob, bulk }); await reloadAll(); }
  // v2.7: lab + pharmacy-lite demo data, added once, also for browsers that already hold v2.6 data
  if (state.settings && !(state.settings || {}).labSeeded && !state.labOrders.length && !state.stock.length) {
    const { buildLabPharmSeed } = await import('./labdata.js'); const s = buildLabPharmSeed(state.patients, state.doctors);
    await bulk('labOrders', s.orders); await bulk('stock', s.stock); await bulk('stockMoves', s.moves);
    await bulk('settings', [{ ...state.settings, labSeeded: true }]); await reloadAll();
  }
  // v2.8: demo commission rates for doctors, added once (rates are editable on the Staff page)
  if (state.settings && !(state.settings || {}).staffSeeded && state.doctors.length) {
    const demo = [40, 45, 40, 35];
    await bulk('doctors', state.doctors.map((x, i) => ({ ...x, commission: x.commission ?? demo[i % demo.length], fixed: x.fixed ?? 0, off: x.off || [] })));
    await bulk('settings', [{ ...state.settings, staffSeeded: true }]); await reloadAll();
  }
  restoreSession();
  if (SERVER) startPoll();
  if (bc) { let t; bc.onmessage = () => { clearTimeout(t); t = setTimeout(async () => { const sess = state.session; await reloadAll(); if (sess) { const u = state.settings.users.find((x) => x.id === sess.id); state = { ...state, session: u || null }; emit(); } }, 60); }; }
}

// ---- cloud sync ----
// Nothing here runs unless a clinic connects a server. Until then the app is exactly what it was: local and offline.
const DIRTY_KEY = 'cdp-dirty';
const readDirty = () => { try { return new Set(JSON.parse(localStorage.getItem(DIRTY_KEY) || '[]')); } catch { return new Set(); } };
let dirty = readDirty();
const saveDirty = () => { try { localStorage.setItem(DIRTY_KEY, JSON.stringify([...dirty])); } catch {} };
const markDirty = (store, id) => { dirty.add(store + '|' + id); saveDirty(); };
// First connect: everything already in this browser goes up, so a second device starts with the same clinic.
const markAllDirty = () => {
  // One localStorage write for the whole batch: saving after each record turns a 7k-record demo into a minute of work.
  for (const s of STORES) {
    if (s === 'settings') { if (state.settings) dirty.add('settings|' + (state.settings.id || 'main')); continue; }
    for (const r of state[s] || []) dirty.add(s + '|' + r.id);
  }
  saveDirty();
};
export const pendingCount = () => dirty.size;

let syncTimer = null;
const scheduleSync = () => { if (!readCloud()?.token) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => { syncNow().catch(() => {}); }, 1200); };

export async function syncNow() {
  const cfg0 = readCloud();
  if (!cfg0 || !cfg0.token) return { skipped: true, reason: 'not_connected' };
  const device = deviceId();
  let cfg = cfg0, pushed = 0, pulled = 0, rounds = 0, appliedAny = false; const rejectedAll = [];
  // The server takes a limited batch per call, so keep going until this device has nothing left to send or receive.
  for (; rounds < 40; rounds++) {
    const all = pendingChanges(state, dirty); const changes = []; let bytes = 0;
    for (const ch of all) { const n = JSON.stringify(ch).length; if (changes.length && (changes.length >= 400 || bytes + n > 2_000_000)) break; changes.push(ch); bytes += n; }
    const res = await api(cfg.url, '/api/sync?since=' + (cfg.lastRev || 0), { method: 'POST', token: cfg.token, body: { device, changes } });
    const rejected = new Set((res.rejected || []).map((r) => r.store + '|' + r.id));
    for (const ch of changes) { const k = ch.store + '|' + ch.id; if (!rejected.has(k)) dirty.delete(k); }
    saveDirty();
    rejectedAll.push(...rejected);
    pushed += changes.length - rejected.size;
    const pulledList = res.changes || [];
    pulled += pulledList.length;
    if (pulledList.length) {
      const { state: next, applied } = mergeIncoming(state, pulledList);
      for (const { store, id } of applied) {
        if (store === 'settings') { if (next.settings) await bulk('settings', [next.settings]); continue; }
        const rec = (next[store] || []).find((r) => r.id === id);
        if (rec) await bulk(store, [rec]);
      }
      if (applied.length) appliedAny = true;
    }
    cfg = { ...cfg, lastRev: res.rev, lastSync: Date.now() };
    writeCloud(cfg);
    const progress = changes.length - rejected.size > 0 || pulledList.length > 0;
    if (!progress) break;
    if (pendingCount() === 0 && !res.more && !pulledList.length) break;
  }
  if (appliedAny) await reloadAll();
  return { ok: true, pushed, pulled, rev: cfg.lastRev, rejected: rejectedAll, rounds: rounds + 1 };
}

export async function connectCloud(url, email, password) {
  const out = await api(url, '/api/login', { method: 'POST', body: { email, password } });
  writeCloud({ url: String(url).replace(/\/+$/, ''), token: out.token, clinic: out.clinic, user: out.user, lastRev: 0, lastSync: null });
  markAllDirty();
  await reloadAll();
  return out;
}

export async function createCloudClinic(url, clinicName, name, email, password) {
  const out = await api(url, '/api/signup', { method: 'POST', body: { clinicName, name, email, password } });
  writeCloud({ url: String(url).replace(/\/+$/, ''), token: out.token, clinic: out.clinic, user: out.user, lastRev: 0, lastSync: null });
  markAllDirty();
  await reloadAll();
  return out;
}

export function disconnectCloud() { writeCloud(null); }

export const hasLocalData = () => STORES.some((s) => (s === 'settings' ? !!state.settings : (state[s] || []).length > 0));
export const localRecordCount = () => STORES.reduce((n, s) => n + (s === 'settings' ? (state.settings ? 1 : 0) : (state[s] || []).length), 0);

export async function serverRecordCount() {
  const cfg = readCloud(); if (!cfg || !cfg.token) return 0;
  const r = await api(cfg.url, '/api/sync?since=0', { token: cfg.token });
  return Number(r.total) || (r.changes || []).length;
}

export function pushAll() { markAllDirty(); }

// Join an existing clinic: drop this browser's own copy so the server's records replace it.
export async function takeServerCopy() {
  for (const s of STORES) await tx(s, 'readwrite', (o) => o.clear());
  localStorage.setItem('cdp-joined', '1');
  const cfg = readCloud(); if (cfg) writeCloud({ ...cfg, lastRev: 0 });
  const next = { ready: false, session: null, settings: null };
  for (const s of STORES) if (s !== 'settings') next[s] = [];
  state = next;
  emit();
}


// ---- server mode ----
let pollTimer = null;
export function startPoll() {
  if (!SERVER || pollTimer) return;
  let busy = false;
  pollTimer = setInterval(async () => {
    const cfg = readCloud(); if (!cfg || !cfg.token || busy || document.visibilityState === 'hidden') return;
    busy = true;
    try { await syncNow(); } catch (e) { if (e.status === 401) { writeCloud(null); state = { ...state, session: null }; emit(); } } finally { busy = false; }
  }, 3500);
}
function stopPoll() { clearInterval(pollTimer); pollTimer = null; }

export async function serverSignIn(email, password) {
  const out = await api('', '/api/login', { method: 'POST', body: { email, password } });
  await takeServerCopy();
  writeCloud({ url: '', token: out.token, clinic: out.clinic, user: out.user, lastRev: 0, lastSync: null });
  await syncNow(); await reloadAll();
  state = { ...state, session: sessionFromServer(out.user) }; emit(); startPoll();
  return out;
}

// First run of a new clinic: create the owner account and fill the clinic with synthetic sample records to replace.
export async function serverCreateClinic({ clinicName, name, email, password }, seedFn) {
  const out = await api('', '/api/signup', { method: 'POST', body: { clinicName, name, email, password } });
  await takeServerCopy();
  await seedFn({ save, putBlob, bulk }); await reloadAll();
  // The sample X-rays go to the server too, so a second device can open them.
  for (const a of state.attachments || []) {
    if (a.deleted || a.cloud) continue;
    const b = await getBlob(a.id).catch(() => null);
    if (b && b.size <= FILE_MAX && await uploadBlob(a.id, b).catch(() => false)) await save('attachments', { ...a, cloud: true });
  }
  writeCloud({ url: '', token: out.token, clinic: out.clinic, user: out.user, lastRev: 0, lastSync: null });
  markAllDirty();
  for (let i = 0; i < 200 && pendingCount() > 0; i++) { await syncNow(); }
  await reloadAll();
  state = { ...state, session: sessionFromServer(out.user) }; emit(); startPoll();
  return out;
}
