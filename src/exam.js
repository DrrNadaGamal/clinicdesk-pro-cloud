// Structured examination card: a vitals set plus a per-specialty template of normal/abnormal
// findings. Pure functions only (no React, no dictionary) so they can be tested with node --test.

export const VITALS = [
  { id: 'sys', label: 'Systolic', unit: 'mmHg', measure: 'Blood pressure (systolic)' },
  { id: 'dia', label: 'Diastolic', unit: 'mmHg', measure: 'Blood pressure (diastolic)' },
  { id: 'pulse', label: 'Pulse', unit: 'bpm', measure: 'Heart rate' },
  { id: 'temp', label: 'Temperature', unit: '°C', measure: 'Temperature' },
  { id: 'spo2', label: 'SpO₂', unit: '%', measure: 'Oxygen saturation' },
  { id: 'rr', label: 'Resp. rate', unit: '/min', measure: 'Respiratory rate' },
  { id: 'gcs', label: 'GCS', unit: '/15', measure: 'GCS', templates: ['neuro'] },
];

export const TEMPLATES = [
  { id: 'general', label: 'General', fields: ['Chest', 'Heart', 'Abdomen', 'Limbs and oedema', 'Lymph nodes'] },
  { id: 'neuro', label: 'Neurological', fields: ['Consciousness', 'Cranial nerves', 'Muscle power', 'Reflexes', 'Sensation', 'Gait'] },
  { id: 'vascular', label: 'Vascular', fields: ['Peripheral pulses', 'Ulcers', 'Oedema', 'Varicose veins', 'Capillary refill'] },
  { id: 'skin', label: 'Skin', fields: ['Lesion type', 'Distribution', 'Mucous membranes', 'Nails'] },
  { id: 'pediatric', label: 'Paediatric', fields: ['General appearance', 'Hydration', 'Throat', 'Chest', 'Abdomen', 'Ears'] },
  { id: 'oral', label: 'Oral', fields: ['Oral mucosa', 'Caries', 'Gums', 'Occlusion'] },
];

export const templateById = (id) => TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];

// Pick the template that fits the doctor's specialty; anything unknown gets the general one.
export function templateForSpecialty(specialty) {
  const s = String(specialty || '').toLowerCase();
  if (/neuro|عصاب|مخ/.test(s)) return 'neuro';
  if (/vasc|أوعية|سكنة/.test(s)) return 'vascular';
  if (/derm|skin|جلد/.test(s)) return 'skin';
  if (/dent|oral|أسنان/.test(s)) return 'oral';
  if (/ped|child|أطفال/.test(s)) return 'pediatric';
  return 'general';
}

export const emptyExam = (template = 'general') => ({ template, vitals: {}, f: {}, note: '' });

// Vitals that make sense for this template (GCS only shows up on the neurological one).
export const vitalsFor = (exam) => VITALS.filter((v) => !v.templates || v.templates.includes(exam?.template));

const num = (x) => {
  if (x === '' || x === null || x === undefined) return null;
  const n = Number(x);
  return isFinite(n) ? n : null;
};

// Keep only what was actually filled in, so an untouched card saves nothing.
export function cleanExam(exam) {
  if (!exam) return null;
  const vitals = {};
  vitalsFor(exam).forEach((v) => { const n = num(exam.vitals?.[v.id]); if (n !== null) vitals[v.id] = n; });
  const f = {};
  const t = templateById(exam.template);
  t.fields.forEach((field) => { const s = exam.f?.[field]; if (s === 'n' || s === 'a') f[field] = s; });
  const note = String(exam.note || '').trim();
  if (Object.keys(vitals).length === 0 && Object.keys(f).length === 0 && !note) return null;
  return { template: t.id, vitals, f, note };
}

// General adult reference cut-offs, used only to colour a value; they are not a diagnosis.
const RANGE = {
  sys: [90, 140], dia: [60, 90], pulse: [60, 100], temp: [36, 37.9], spo2: [94, 100], rr: [12, 20], gcs: [15, 15],
};

// Vitals that feed the existing trend charts, under the measurement names the app already uses.
export function examToMeasurements(exam) {
  const out = [];
  vitalsFor(exam).forEach((v) => {
    const n = num(exam.vitals?.[v.id]);
    if (n !== null) out.push({ name: v.measure, value: n, unit: v.unit });
  });
  return out;
}

// What to show on the visit card and on the printed sheet.
export function examSummary(exam) {
  if (!exam) return null;
  const vitals = [];
  const bad = [];
  const bpS = num(exam.vitals?.sys); const bpD = num(exam.vitals?.dia);
  if (bpS !== null || bpD !== null) {
    const text = `${bpS ?? '-'}/${bpD ?? '-'}`;
    const isBad = (bpS !== null && (bpS < RANGE.sys[0] || bpS > RANGE.sys[1])) || (bpD !== null && (bpD < RANGE.dia[0] || bpD > RANGE.dia[1]));
    vitals.push({ id: 'bp', label: 'Blood pressure', text, unit: 'mmHg', bad: isBad });
    if (isBad) bad.push('Blood pressure');
  }
  vitalsFor(exam).filter((v) => v.id !== 'sys' && v.id !== 'dia').forEach((v) => {
    const n = num(exam.vitals?.[v.id]);
    if (n === null) return;
    const [lo, hi] = RANGE[v.id] || [null, null];
    const isBad = lo !== null && (n < lo || n > hi);
    vitals.push({ id: v.id, label: v.label, text: String(n), unit: v.unit, bad: isBad });
    if (isBad) bad.push(v.label);
  });
  const findings = [];
  const abnormal = [];
  templateById(exam.template).fields.forEach((field) => {
    const s = exam.f?.[field];
    if (s === 'n' || s === 'a') {
      findings.push({ label: field, state: s });
      if (s === 'a') abnormal.push(field);
    }
  });
  if (vitals.length === 0 && findings.length === 0 && !exam.note) return null;
  return { template: templateById(exam.template).id, templateLabel: templateById(exam.template).label, vitals, findings, abnormal, note: exam.note || '' };
}
