// The patient portal: a short code the clinic gives a patient, and the filtered view that code unlocks.
// Pure logic, no React, so it can be tested directly.
import { testById, flagOf } from './labdata.js';
import { invoiceTotals } from './util.js';

export const PORTAL_DAYS = 7;
export const digits = (s) => String(s || '').replace(/\D/g, '');

export const newPortalCode = (rand = Math.random) => String(Math.floor(100000 + rand() * 900000));

export const issueCode = (patient, { now = Date.now(), days = PORTAL_DAYS } = {}) => ({
  ...patient,
  portalCode: newPortalCode(),
  portalCodeAt: now,
  portalCodeExp: now + days * 86400000,
});

export const revokeCode = (patient) => ({ ...patient, portalCode: null, portalCodeAt: null, portalCodeExp: null });

export const codeState = (patient, now = Date.now()) => {
  if (!patient || !patient.portalCode) return 'none';
  return Number(patient.portalCodeExp) > now ? 'active' : 'expired';
};

// Phone and code together. A wrong code, an expired code or the wrong phone all fail the same way.
export const codeMatches = (patient, code, now = Date.now()) =>
  !!patient && codeState(patient, now) === 'active' && String(code || '').trim() === String(patient.portalCode);

// Egyptian numbers are written many ways: +20 10 0000 1007, 0100 000 1007, 00201000001007.
// Compare the last nine digits, which is what identifies the line.
export const phoneKey = (s) => { let d = digits(s); d = d.replace(/^00/, '').replace(/^20/, '').replace(/^0/, ''); return d.slice(-9); };
export const patientByPhone = (patients, phone) => {
  const k = phoneKey(phone);
  if (!k) return null;
  return (patients || []).find((p) => !p.deleted && phoneKey(p.phone) === k) || null;
};

// How close to the appointment the patient may still cancel it themselves.
export const canCancel = (appt, now = Date.now(), hours = 24) => {
  if (!appt || appt.deleted) return false;
  if (!['pending', 'scheduled'].includes(appt.status)) return false;
  const when = new Date(`${appt.date}T${(appt.time || '00:00').padStart(5, '0')}:00`).getTime();
  if (!isFinite(when)) return false;
  return when - now >= hours * 3600000;
};

export const cancelReason = (appt, now = Date.now(), hours = 24) => {
  if (!appt || appt.deleted) return 'not_found';
  if (!['pending', 'scheduled'].includes(appt.status)) return 'not_cancellable';
  return canCancel(appt, now, hours) ? null : 'too_late';
};

// Exactly what the patient may see: their own records and nothing else.
export function portalData(d, patientId, now = Date.now()) {
  const patient = (d.patients || []).find((p) => p.id === patientId && !p.deleted) || null;
  if (!patient) return null;
  const appointments = (d.appointments || []).filter((a) => a.patientId === patientId && !a.deleted)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const visits = (d.visits || []).filter((v) => v.patientId === patientId && !v.deleted)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((v) => ({ id: v.id, date: v.date, doctorId: v.doctorId, diagnosis: v.diagnosis, complaint: v.complaint, icd: v.icd || [], rx: (v.rx || []).filter((r) => r.name), advice: v.advice || '' }));
  const labs = (d.labOrders || []).filter((o) => o.patientId === patientId && !o.deleted)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((o) => ({
      id: o.id, date: o.date, status: o.status,
      tests: (o.tests || []).map((id) => {
        const t = testById(id) || { id, en: id, ar: id, unit: '' };
        const value = (o.results || {})[id];
        return { id, name: t.en, nameAr: t.ar, unit: t.unit, value: value === undefined || value === '' ? null : value, flag: value === undefined || value === '' ? null : flagOf(t, value, patient) };
      }),
    }));
  const invoices = (d.invoices || []).filter((i) => i.patientId === patientId && !i.deleted)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((i) => { const t = invoiceTotals(i); return { id: i.id, date: i.date, total: t.total, paid: t.paid, due: t.due, items: (i.items || []).length }; });
  const balance = invoices.reduce((s, i) => s + (Number(i.due) || 0), 0);
  const files = (d.attachments || []).filter((a) => a.patientId === patientId && !a.deleted)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((a) => ({ id: a.id, title: a.title, kind: a.kind, date: a.date, mime: a.mime, size: a.size, thumb: a.thumb || null, cloud: !!a.cloud }));
  const meds = [...new Set(visits.slice(0, 3).flatMap((v) => v.rx.map((r) => r.name)))];
  return { patient, appointments, visits, labs, invoices, files, balance, meds, allergies: patient.allergies || '' };
}
