// Lab catalog and demo data for the lab + pharmacy-lite module. All records are synthetic.
// Reference ranges are typical ADULT values used for the demo flag only. Every lab prints its own ranges
// and they depend on method and age; a doctor must confirm them before real use. Children get no automatic flag.
import { addDays, today, ageOf } from './util.js';

export const LAB_TESTS = [
  { id: 'hb', en: 'Hemoglobin', ar: 'الهيموجلوبين', unit: 'g/dL', m: [13.5, 17.5], f: [12, 15.5] , price: 60},
  { id: 'wbc', en: 'White blood cells (WBC)', ar: 'كرات الدم البيضاء', unit: '×10³/µL', m: [4, 11], f: [4, 11] , price: 70},
  { id: 'plt', en: 'Platelets', ar: 'الصفائح الدموية', unit: '×10³/µL', m: [150, 450], f: [150, 450] , price: 80},
  { id: 'glu', en: 'Fasting glucose', ar: 'سكر صائم', unit: 'mg/dL', m: [70, 99], f: [70, 99] , price: 40},
  { id: 'a1c', en: 'HbA1c', ar: 'السكر التراكمي', unit: '%', m: [4, 5.6], f: [4, 5.6] , price: 220},
  { id: 'cre', en: 'Creatinine', ar: 'الكرياتينين', unit: 'mg/dL', m: [0.7, 1.3], f: [0.6, 1.1] , price: 60},
  { id: 'alt', en: 'ALT (SGPT)', ar: 'إنزيم الكبد ALT', unit: 'U/L', m: [7, 55], f: [7, 45] , price: 70},
  { id: 'tsh', en: 'TSH', ar: 'الغدة الدرقية TSH', unit: 'mIU/L', m: [0.4, 4], f: [0.4, 4] , price: 250},
  { id: 'chol', en: 'Total cholesterol', ar: 'الكوليسترول الكلي', unit: 'mg/dL', m: [0, 200], f: [0, 200] , price: 90},
  { id: 'vitd', en: 'Vitamin D (25-OH)', ar: 'فيتامين د', unit: 'ng/mL', m: [30, 100], f: [30, 100] , price: 550},
];
export const testById = (id) => LAB_TESTS.find((x) => x.id === id);
export const rangeFor = (test, patient) => (patient?.sex === 'F' ? test.f : test.m);
// 'normal' | 'low' | 'high' | 'nochild' (no automatic flag for under 18) | null (no value)
export function flagOf(test, value, patient) {
  if (value === '' || value === null || value === undefined || Number.isNaN(Number(value))) return null;
  if (patient?.birth && ageOf(patient.birth) < 18) return 'nochild';
  const [lo, hi] = rangeFor(test, patient); const v = Number(value);
  return v < lo ? 'low' : v > hi ? 'high' : 'normal';
}
export const fmtRange = (r) => (r[0] === 0 ? `< ${r[1]}` : `${r[0]} – ${r[1]}`);

export const DEFAULT_STOCK = [
  { en: 'Paracetamol 500 mg tablets', ar: 'باراسيتامول ٥٠٠ مجم أقراص', unit: 'strip', qty: 120, min: 40, price: 18, exp: 420 },
  { en: 'Paracetamol syrup 120 mg/5 ml', ar: 'باراسيتامول شراب', unit: 'bottle', qty: 14, min: 20, price: 32, exp: 300 },
  { en: 'Amoxicillin 500 mg capsules', ar: 'أموكسيسيلين ٥٠٠ مجم كبسولات', unit: 'strip', qty: 60, min: 25, price: 45, exp: 55 },
  { en: 'Ibuprofen 400 mg tablets', ar: 'إيبوبروفين ٤٠٠ مجم أقراص', unit: 'strip', qty: 80, min: 30, price: 28, exp: 380 },
  { en: 'Cetirizine 10 mg tablets', ar: 'سيتريزين ١٠ مجم أقراص', unit: 'strip', qty: 45, min: 20, price: 22, exp: 500 },
  { en: 'Oral rehydration salts', ar: 'أملاح معالجة الجفاف', unit: 'sachet', qty: 8, min: 30, price: 6, exp: 200 },
  { en: 'Chlorhexidine mouthwash', ar: 'غسول فم كلورهيكسيدين', unit: 'bottle', qty: 22, min: 10, price: 55, exp: 260 },
  { en: 'Lidocaine 2% dental cartridges', ar: 'ليدوكايين ٢٪ خراطيش أسنان', unit: 'box', qty: 6, min: 4, price: 380, exp: 40 },
  { en: 'Disposable gloves (box of 100)', ar: 'قفازات للاستعمال مرة واحدة (١٠٠)', unit: 'box', qty: 17, min: 8, price: 190, exp: 700 },
  { en: 'Syringes 5 ml', ar: 'سرنجات ٥ مل', unit: 'piece', qty: 150, min: 50, price: 4, exp: 600 },
  { en: 'Antiseptic wipes', ar: 'مناديل مطهرة', unit: 'box', qty: 9, min: 5, price: 70, exp: -12 },
];

export function buildLabPharmSeed(patients, doctors) {
  const T = today(); let n = 0; const nid = (p) => `${p}${++n}`;
  let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const stock = DEFAULT_STOCK.map((x, i) => ({ id: `st${i + 1}`, name: x.en, nameAr: x.ar, unit: x.unit, qty: x.qty, min: x.min, price: x.price, exp: addDays(T, x.exp) }));
  const adults = patients.filter((p) => p.birth && ageOf(p.birth) >= 18);
  const kids = patients.filter((p) => p.birth && ageOf(p.birth) < 18);
  const picks = [...adults.slice(0, 11), ...kids.slice(0, 2)];
  const plans = [['glu', 'a1c', 'chol'], ['hb', 'wbc', 'plt'], ['cre', 'alt'], ['tsh'], ['vitd', 'hb'], ['glu', 'a1c'], ['hb', 'wbc'], ['chol', 'alt', 'cre'], ['tsh', 'hb'], ['glu'], ['hb', 'plt'], ['hb', 'wbc'], ['glu']];
  const status = ['resulted', 'resulted', 'resulted', 'resulted', 'resulted', 'resulted', 'resulted', 'collected', 'collected', 'ordered', 'ordered', 'resulted', 'ordered'];
  const orders = picks.map((p, i) => {
    const tests = plans[i]; const st = status[i]; const date = addDays(T, st === 'resulted' ? -Math.floor(R() * 40) - 1 : -Math.floor(R() * 2));
    const o = { id: nid('lo'), patientId: p.id, doctorId: doctors[i % doctors.length].id, tests, date, status: st, note: '', results: {} };
    if (st === 'resulted') {
      o.resultedAt = date;
      tests.forEach((id) => { const t = testById(id); const [lo, hi] = rangeFor(t, p); const mid = (lo + (lo === 0 ? hi * 0.7 : hi)) / 2; const roll = R();
        const v = roll < 0.25 ? hi * (1.1 + R() * 0.3) : roll < 0.35 ? lo * (0.7 + R() * 0.2) : mid * (0.9 + R() * 0.2);
        o.results[id] = String(Math.round(v * (hi < 20 ? 10 : 1)) / (hi < 20 ? 10 : 1)); });
    }
    return o;
  });
  const moves = [
    { id: nid('sm'), itemId: 'st1', type: 'out', qty: 4, date: addDays(T, -1), patientId: adults[0]?.id || null, by: 'Demo' },
    { id: nid('sm'), itemId: 'st2', type: 'out', qty: 3, date: addDays(T, -2), patientId: null, by: 'Demo' },
    { id: nid('sm'), itemId: 'st6', type: 'out', qty: 10, date: addDays(T, -3), patientId: null, by: 'Demo' },
    { id: nid('sm'), itemId: 'st4', type: 'in', qty: 40, date: addDays(T, -6), patientId: null, by: 'Demo' },
  ].map((m, i) => ({ ...m, ts: Date.now() - (i + 1) * 86400000 }));
  return { orders, stock, moves };
}
