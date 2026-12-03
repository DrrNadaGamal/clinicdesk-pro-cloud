// Cloud sync: pure merge rules and a small client. No React, no DOM beyond localStorage.
export const CLOUD_KEY = 'cdp-cloud';
export const DEVICE_KEY = 'cdp-device';

// A device's clock only moves forward, so a later edit always carries a later stamp.
export const stamp = (prev, now = Date.now()) => Math.max(Number(prev) || 0, now);

// The server's changes applied to what this browser already has. Newer wins; ties keep the local copy.
export function mergeIncoming(local, changes) {
  const out = { ...local }; const applied = [];
  for (const ch of changes || []) {
    if (ch.store === 'settings') {
      const mine = out.settings;
      if (!ch.data || (mine && (Number(mine.updatedAt) || 0) >= (Number(ch.updatedAt) || 0))) continue;
      out.settings = { ...ch.data, updatedAt: ch.updatedAt };
      applied.push({ store: 'settings', id: ch.id });
      continue;
    }
    const list = out[ch.store] || (out[ch.store] = []);
    const i = list.findIndex((r) => r.id === ch.id);
    const mine = i < 0 ? null : list[i];
    if (mine && (Number(mine.updatedAt) || 0) >= (Number(ch.updatedAt) || 0)) continue;
    if (!ch.data) { if (i >= 0) out[ch.store] = list.filter((r) => r.id !== ch.id); }
    else if (i < 0) list.push({ ...ch.data, updatedAt: ch.updatedAt });
    else list[i] = { ...ch.data, updatedAt: ch.updatedAt };
    applied.push({ store: ch.store, id: ch.id });
  }
  return { state: out, applied };
}

// Everything edited since the last successful push, ready to send.
export function pendingChanges(state, dirty) {
  const out = [];
  for (const key of dirty || []) {
    const [store, id] = String(key).split('|');
    if (store === 'settings') { if (state.settings) out.push({ store, id, data: state.settings, updatedAt: Number(state.settings.updatedAt) || 0, deleted: false }); continue; }
    const rec = (state[store] || []).find((r) => r.id === id);
    if (!rec) continue;
    out.push({ store, id, data: rec, updatedAt: Number(rec.updatedAt) || 0, deleted: !!rec.deleted });
  }
  return out;
}

export function readCloud() {
  try { return JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null'); } catch { return null; }
}

export function writeCloud(cfg) {
  if (cfg) localStorage.setItem(CLOUD_KEY, JSON.stringify(cfg));
  else localStorage.removeItem(CLOUD_KEY);
}

export function deviceId() {
  let d = localStorage.getItem(DEVICE_KEY);
  if (!d) { d = 'dev-' + Math.random().toString(36).slice(2, 8); localStorage.setItem(DEVICE_KEY, d); }
  return d;
}

export async function api(url, path, { method = 'GET', body, token } = {}) {
  const res = await fetch(String(url).replace(/\/+$/, '') + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || 'request_failed'); err.status = res.status; err.data = data; throw err; }
  return data;
}
