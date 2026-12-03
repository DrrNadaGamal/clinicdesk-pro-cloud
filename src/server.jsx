// Server mode: this build talks to the clinic's own cloud server (same origin) instead of living only in one browser.
// The ordinary build (VITE_CDP_SERVER unset) is unchanged: local, offline, no server.
import { useEffect, useState } from 'react';
import { useData } from './store.js';

export { SERVER } from './mode.js';
import { SERVER } from './mode.js';
const clinicFromUrl = () => { try { return new URLSearchParams((location.hash.split('?')[1]) || location.search).get('c') || ''; } catch { return ''; } };
export const publicClinic = () => clinicFromUrl() || import.meta.env.VITE_CDP_CLINIC || '';

async function call(path, body) {
  const res = await fetch('/api/public' + path + (body ? '' : '?c=' + encodeURIComponent(publicClinic())), {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify({ c: publicClinic(), ...body }) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'request_failed'); e.status = res.status; throw e; }
  return data;
}
export const pubBook = (b) => call('/book', b);
export const pubBooking = (b) => call('/booking', b);
export const pubCheckin = (b) => call('/checkin', b);
export const pubPortal = (b) => call('/portal', b);
export const pubPortalCancel = (b) => call('/portal/cancel', b);

// What the patient pages see. In server mode it is the public snapshot, refreshed every few seconds.
export function usePublicData(ms = 2500) {
  const local = useData();
  const [snap, setSnap] = useState(null); const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!SERVER) return undefined;
    let stop = false;
    const pull = async () => { try { const s = await call('/snapshot'); if (!stop) { setSnap(s); setFailed(false); } } catch { if (!stop) setFailed(true); } };
    pull();
    const i = setInterval(pull, ms);
    const vis = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; clearInterval(i); document.removeEventListener('visibilitychange', vis); };
  }, [ms]);
  if (!SERVER) return local;
  if (!snap) return { loading: true, failed };
  return { settings: { clinic: snap.clinic }, doctors: snap.doctors, appointments: snap.appointments, patients: [], session: null, today: snap.today, failed };
}
export const PublicLoading = ({ failed }) => <div className="public"><main className="pub-main"><p className="muted center" style={{ padding: 40 }}>{failed ? 'Could not reach the clinic. Retrying...' : 'Loading...'}</p></main></div>;
