export const uid = (p = 'x') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const pad = (n) => String(n).padStart(2, '0');
export const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dkey(new Date());
export const addDays = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dkey(d); };
export const monthKey = (key) => key.slice(0, 7);
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function money(v, lang = 'en') {
  const n = Math.round((v || 0) * 100) / 100;
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 0 }).format(n);
}
export function fmtDate(key, lang = 'en') {
  if (!key) return '-';
  return new Date(key.length > 10 ? key : key + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtDay(key, lang = 'en') {
  return new Date(key + 'T12:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}
export function fmtTs(ts, lang = 'en') {
  return new Date(ts).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
export function ageOf(birth) {
  if (!birth) return '';
  const b = new Date(birth), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
}

// ---- invoice maths (whole EGP, VAT 14%) ----
export const VAT = 0.14;
export function invoiceTotals(inv) {
  const sub = (inv.items || []).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const disc = Math.min(sub, Number(inv.discount) || 0);
  const vat = Math.round((sub - disc) * VAT * 100) / 100;
  const total = Math.round((sub - disc + vat) * 100) / 100;
  const paid = (inv.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  const due = Math.round((total - paid) * 100) / 100;
  return { sub, disc, vat, total, paid, due, status: due <= 0.009 ? 'paid' : paid > 0 ? 'partial' : 'unpaid' };
}
// split an amount into N installments, one per month, remainder on the first
export function makePlan(total, n, startKey, uidf) {
  const base = Math.floor((total / n) * 100) / 100;
  const first = Math.round((total - base * (n - 1)) * 100) / 100;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(startKey + 'T12:00:00'); d.setMonth(d.getMonth() + i);
    return { id: uidf('in'), due: dkey(d), amount: i === 0 ? first : base, paidAt: null };
  });
}

// ---- scheduling ----
export const timeToMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const minToTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const onLeave = (doc, key) => (doc.off || []).find((o) => key >= o.from && key <= o.to);
export function isWorkingDay(doc, key) { return (doc.days || [6, 0, 1, 2, 3, 4]).includes(new Date(key + 'T12:00:00').getDay()) && !onLeave(doc, key); }
// Egyptian national ID: 14 digits. Optional on a patient record, but never a partial number.
export const isNationalId = (v) => { const x = String(v || '').trim(); return x === '' || /^\d{14}$/.test(x); };
export function allSlots(doc) {
  const out = []; for (let m = timeToMin(doc.start); m + doc.slot <= timeToMin(doc.end); m += doc.slot) out.push(minToTime(m));
  return out;
}
export const live = (a) => !a.deleted && a.status !== 'cancelled';
export function takenSet(appts, doctorId, date) {
  return new Set(appts.filter((a) => live(a) && a.status !== 'declined' && a.doctorId === doctorId && a.date === date).map((a) => a.time));
}
export function freeSlots(doc, date, appts) {
  if (!doc || !isWorkingDay(doc, date)) return [];
  const taken = takenSet(appts, doc.id, date);
  const isToday = date === today(); const nowM = timeToMin(nowHM());
  return allSlots(doc).filter((t) => !taken.has(t) && (!isToday || timeToMin(t) > nowM + 15));
}

// ---- messages (confirmation / reminder), Arabic or English ----
export function messageText(kind, lang, { patient, doctor, appt, clinic, link }) {
  const when = fmtDay(appt.date, lang) + (lang === 'ar' ? ' الساعة ' : ' at ') + appt.time;
  const dn = lang === 'ar' ? doctor.nameAr : doctor.name;
  const cn = lang === 'ar' ? clinic.nameAr : clinic.name;
  // v3.13: the same link the QR carries, so the patient can check in from the message itself.
  const tail = link ? (lang === 'ar' ? `\nعند وصولك سجّل حضورك من هنا: ${link}` : `\nWhen you arrive, check in here: ${link}`) : '';
  if (lang === 'ar') {
    const hi = `أهلاً ${patient}،`;
    if (kind === 'reminder') return `${hi} تذكير بموعدك في ${cn} مع ${dn} ${when}. رقم الحجز ${appt.ref}. لو مش هتقدر تيجي رجاءً ابلغنا.${tail}`;
    if (kind === 'declined') return `${hi} للأسف مش هنقدر نؤكد الموعد المطلوب في ${cn}. ممكن تختار وقت تاني من صفحة الحجز؟`;
    return `${hi} تم تأكيد حجزك في ${cn} مع ${dn} ${when}. رقم الحجز ${appt.ref}. في انتظارك!${tail}`;
  }
  const hi = `Hello ${patient},`;
  if (kind === 'reminder') return `${hi} a reminder of your appointment at ${cn} with ${dn} on ${when}. Booking ref ${appt.ref}. Please tell us if you cannot make it.${tail}`;
  if (kind === 'declined') return `${hi} sorry, we could not confirm the requested time at ${cn}. Could you pick another slot on the booking page?`;
  return `${hi} your appointment at ${cn} with ${dn} on ${when} is confirmed. Booking ref ${appt.ref}. See you soon!${tail}`;
}
// ---- self check-in (v3.13) ----
// The QR on a booking opens the check-in page, so the reference travels in the link itself.
export const checkInPage = () => {
  const base = typeof location !== 'undefined' ? location.origin + location.pathname : '';
  return `${base}#/checkin`;
};
export const checkInLink = (ref) => `${checkInPage()}?ref=${encodeURIComponent(String(ref || '').trim().toUpperCase())}`;
export const nextQueueNo = (appts, doctorId, date) =>
  Math.max(0, ...appts.filter((x) => x.doctorId === doctorId && x.date === date && x.queueNo).map((x) => x.queueNo)) + 1;
// Accepts what a scanner types: the bare reference, the CLINICDESK: text of an older QR, or the check-in URL.
export function refFromScan(raw) {
  const s = String(raw || '').trim();
  const fromUrl = s.match(/[?&]ref=([^&\s]+)/i);
  if (fromUrl) return decodeURIComponent(fromUrl[1]).toUpperCase();
  return s.replace(/^CLINICDESK:/i, '').trim().toUpperCase();
}
// What the check-in page (and the desk) should do with this reference. Pure, so it is tested.
export function checkInState(appts, ref, date) {
  const code = refFromScan(ref);
  if (!code) return { code: 'empty' };
  const a = (appts || []).find((x) => !x.deleted && String(x.ref || '').toUpperCase() === code);
  if (!a) return { code: 'not_found' };
  if (a.date !== date) return { code: 'other_day', appt: a };
  if (a.status === 'pending') return { code: 'pending', appt: a };
  if (a.status === 'cancelled' || a.status === 'declined') return { code: 'cancelled', appt: a };
  if (a.status === 'completed' || a.status === 'no_show') return { code: 'finished', appt: a };
  return { code: 'ready', appt: a };
}
// How many people are still waiting before this one in the same doctor's queue.
export const aheadOf = (appts, a) => (a && a.queueNo ? (appts || []).filter((x) => !x.deleted && x.doctorId === a.doctorId && x.date === a.date && x.status === 'checked_in' && x.queueNo && x.queueNo < a.queueNo).length : 0);
export const waLink = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const smsLink = (phone, text) => `sms:${String(phone).replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;

// ---- diagnosis groups (auto-group patients by the diagnosis written on visits) ----
export const diagnosisKey = (s) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase();
export function diagnosisGroups(visits) {
  const map = new Map();
  for (const v of visits || []) {
    if (v.deleted) continue;
    const k = diagnosisKey(v.diagnosis);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { key: k, label: (v.diagnosis || '').trim().replace(/\s+/g, ' '), patients: new Map(), visits: 0, last: '' });
    const g = map.get(k);
    g.visits++;
    if (v.date > g.last) g.last = v.date;
    const pc = g.patients.get(v.patientId) || { count: 0, last: '' };
    pc.count++; if (v.date > pc.last) pc.last = v.date;
    g.patients.set(v.patientId, pc);
  }
  return [...map.values()].map((g) => ({ ...g, patientCount: g.patients.size }))
    .sort((a, b) => b.patientCount - a.patientCount || b.visits - a.visits || a.label.localeCompare(b.label));
}

// ---- measurement trends: one series per measurement name, weight/height included ----
export function measurementSeries(visits) {
  const series = new Map();
  const add = (name, unit, date, value) => {
    const y = Number(value);
    const k = (name || '').trim();
    if (!k || !isFinite(y) || !date) return;
    if (!series.has(k)) series.set(k, { name: k, unit: unit || '', points: [] });
    series.get(k).points.push({ x: new Date(date + 'T12:00:00').getTime(), y, label: date.slice(2, 7) });
  };
  for (const v of visits || []) {
    if (v.deleted) continue;
    if (v.weight) add('Weight', 'kg', v.date, v.weight);
    if (v.height) add('Height', 'cm', v.date, v.height);
    for (const m of v.measurements || []) add(m.name, m.unit, v.date, m.value);
  }
  return [...series.values()]
    .map((s) => ({ ...s, points: s.points.sort((a, b) => a.x - b.x) }))
    .filter((s) => s.points.length >= 2);
}

export function downloadCSV(name, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Branch filter: an empty branch means "all branches".
export const inBranch = (rec, branch) => !branch || (rec && (rec.branchId || '')) === branch;
