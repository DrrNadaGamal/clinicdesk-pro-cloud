// Point-of-service charges: a clinic service, a lab test or a procedure, plus the doctor's fee,
// turned into invoice lines and a payment in one action. Pure helpers, unit-tested.
import { SERVICES } from './seed.js';
import { LAB_TESTS } from './labdata.js';
import { invoiceTotals } from './util.js';

export const PROCEDURES = [
  { id: 'us_abd', en: 'Abdominal ultrasound', ar: 'سونار على البطن', price: 450 },
  { id: 'us_pelvis', en: 'Pelvic ultrasound', ar: 'سونار على الحوض', price: 450 },
  { id: 'doppler', en: 'Doppler study', ar: 'دوبلر', price: 500 },
  { id: 'inj', en: 'Injection (IM or IV)', ar: 'حقنة عضل أو وريد', price: 80 },
  { id: 'dressing', en: 'Wound dressing', ar: 'تغيير غيار', price: 120 },
  { id: 'neb', en: 'Nebuliser session', ar: 'جلسة نيبولايزر', price: 150 },
  { id: 'ear', en: 'Ear wash', ar: 'غسيل أذن', price: 150 },
  { id: 'minor', en: 'Minor surgery', ar: 'جراحة صغرى', price: 1500 },
];

export const KINDS = ['service', 'lab', 'procedure'];

// Everything a receptionist can charge, in the language on screen.
export function catalog(kind, lang = 'en') {
  if (kind === 'lab') return LAB_TESTS.map((x) => ({ id: x.id, name: lang === 'ar' ? x.ar : x.en, price: Number(x.price) || 0 }));
  if (kind === 'procedure') return PROCEDURES.map((x) => ({ id: x.id, name: lang === 'ar' ? x.ar : x.en, price: x.price }));
  return Object.entries(SERVICES).map(([id, s]) => ({ id, name: lang === 'ar' ? s.ar : s.en, price: s.price }));
}

export const findItem = (kind, id, lang = 'en') => catalog(kind, lang).find((x) => x.id === id) || null;

// The invoice lines a charge produces: the charge itself, then the doctor's fee when there is one.
export function chargeItems({ name, qty = 1, price = 0, fee = 0, feeName = "Doctor's fee" }) {
  const items = [];
  const q = Math.max(1, Math.floor(Number(qty) || 1));
  const p = Math.max(0, Number(price) || 0);
  if (name) items.push({ desc: name, qty: q, price: p });
  const f = Math.max(0, Number(fee) || 0);
  if (f > 0) items.push({ desc: feeName, qty: 1, price: f });
  return items;
}

// What can stop the charge being recorded. Returns message keys, empty when it can go ahead.
export function chargeErrors({ patientId, name, qty, price, received, total }) {
  const out = [];
  if (!patientId) out.push('Choose a patient first.');
  if (!name) out.push('Pick what you are charging for.');
  if (Number(qty) < 1) out.push('The quantity has to be at least one.');
  if (Number(price) < 0) out.push('The price cannot be negative.');
  if (Number(received) < 0) out.push('The amount received cannot be negative.');
  if (Number(received) > Number(total) + 0.009) out.push('The amount received is more than the total.');
  return out;
}

// Change handed back, to the piastre.
export const changeFor = (received, total) => Math.round(Math.max(0, (Number(received) || 0) - (Number(total) || 0)) * 100) / 100;

// ---- bills from the pharmacy counter and the lab desk ----

// The invoice line a dispensed stock item produces, at its selling price.
export function pharmacyLines({ item, qty = 1, lang = 'en' }) {
  if (!item) return [];
  const name = lang === 'ar' && item.nameAr ? item.nameAr : item.name;
  return chargeItems({ name, qty, price: item.price });
}

// The invoice lines the tests on a lab order produce, at the prices in the lab catalog.
export function labLines({ testIds = [], lang = 'en' }) {
  return (testIds || [])
    .map((id) => findItem('lab', id, lang))
    .filter(Boolean)
    .map((x) => ({ desc: x.name, qty: 1, price: x.price }));
}

// How the counter settles it: bill the patient and leave it unpaid, take the money now, or no bill at all.
export const BILL_MODES = ['bill', 'now', 'none'];

// The invoice a dispense or a lab order creates. Nothing is recorded as paid unless money was handed over.
export function billFor({ source, patientId, items, doctorId, mode = 'bill', method = 'cash', received = 0, ref = null, today = '', uid = () => '' }) {
  const lines = (items || []).filter((i) => i && i.desc);
  if (mode === 'none' || !lines.length) return null;
  const total = invoiceTotals({ items: lines, discount: 0, payments: [] }).total;
  const paid = mode === 'now' ? Math.round(Math.min(Math.max(Number(received) || 0, 0), total) * 100) / 100 : 0;
  return {
    source, patientId, items: lines, discount: 0,
    payments: paid > 0 ? [{ id: uid('y'), date: today, amount: paid, method }] : [],
    plan: null, doctorId: doctorId || undefined, ref: ref || undefined,
  };
}
