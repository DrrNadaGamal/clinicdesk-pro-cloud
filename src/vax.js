// Childhood vaccination schedule (Egypt's national immunisation programme) and the rules that turn a
// date of birth into due dates, statuses and guardian reminders.
// Compulsory doses: Egyptian Health Authority, "تطعيمات الأطفال من عمر يوم وحتى 18 شهراً"
//   https://eha.gov.eg/ar/medical-info/children-vaccinations-from-day1-to-18-months/children-vaccinations-from-day1-to-18-months/
// School-entry doses and the optional list follow the same national programme as summarised in
//   https://hayaihealthcare.com/ar/ (reviewed 26 Nov 2026; cites the 2025 Egyptian EPI consensus).
// A clinic can add or hide any dose; the child's paper vaccination card from the health office stays the reference.
import { addDays, today } from './util.js';

export const VAX = [
  { id: 'hepb0', months: 0, short: 'HepB-0', en: 'Hepatitis B (birth dose)', ar: 'الالتهاب الكبدي ب (جرعة الولادة)' },
  { id: 'bcg', months: 0, short: 'BCG', en: 'BCG (tuberculosis)', ar: 'الدرن (BCG)' },
  { id: 'opv0', months: 0, short: 'OPV-0', en: 'Oral polio (zero dose)', ar: 'شلل الأطفال بالفم (جرعة صفرية)' },
  { id: 'penta1', months: 2, short: 'Penta-1', en: 'Pentavalent 1 (DTP-HepB-Hib)', ar: 'الخماسي ١ (ثلاثي + كبدي ب + مستدمية)' },
  { id: 'opv1', months: 2, short: 'OPV-1', en: 'Oral polio 1', ar: 'شلل الأطفال بالفم ١' },
  { id: 'ipv1', months: 2, short: 'IPV-1', en: 'Polio injection 1 (IPV)', ar: 'شلل الأطفال بالحقن ١' },
  { id: 'penta2', months: 4, short: 'Penta-2', en: 'Pentavalent 2', ar: 'الخماسي ٢' },
  { id: 'opv2', months: 4, short: 'OPV-2', en: 'Oral polio 2', ar: 'شلل الأطفال بالفم ٢' },
  { id: 'ipv2', months: 4, short: 'IPV-2', en: 'Polio injection 2 (IPV)', ar: 'شلل الأطفال بالحقن ٢' },
  { id: 'penta3', months: 6, short: 'Penta-3', en: 'Pentavalent 3', ar: 'الخماسي ٣' },
  { id: 'opv3', months: 6, short: 'OPV-3', en: 'Oral polio 3', ar: 'شلل الأطفال بالفم ٣' },
  { id: 'ipv3', months: 6, short: 'IPV-3', en: 'Polio injection 3 (IPV)', ar: 'شلل الأطفال بالحقن ٣' },
  { id: 'opv4', months: 9, short: 'OPV-4', en: 'Oral polio 4', ar: 'شلل الأطفال بالفم ٤' },
  { id: 'opv5', months: 12, short: 'OPV-5', en: 'Oral polio 5', ar: 'شلل الأطفال بالفم ٥' },
  { id: 'mmr1', months: 12, short: 'MMR-1', en: 'MMR 1 (measles, mumps, rubella)', ar: 'الثلاثي الفيروسي ١ (حصبة ونكاف وحصبة ألماني)' },
  { id: 'opv6', months: 18, short: 'OPV-6', en: 'Oral polio 6', ar: 'شلل الأطفال بالفم ٦' },
  { id: 'mmr2', months: 18, short: 'MMR-2', en: 'MMR 2', ar: 'الثلاثي الفيروسي ٢' },
  { id: 'dtp4', months: 18, short: 'DTP-4', en: 'DTP booster', ar: 'منشط الثلاثي البكتيري' },
  { id: 'td', months: 60, short: 'Td', en: 'Td (school entry)', ar: 'الثنائي البكتيري (سن المدرسة)' },
  { id: 'menac', months: 60, short: 'MenAC', en: 'Meningococcal AC (school entry)', ar: 'الحمى الشوكية الثنائي (سن المدرسة)' },
  // optional, common in private practice
  { id: 'pcv1', months: 2, short: 'PCV-1', en: 'Pneumococcal 1 (PCV)', ar: 'المكورات الرئوية ١', optional: true },
  { id: 'pcv2', months: 4, short: 'PCV-2', en: 'Pneumococcal 2 (PCV)', ar: 'المكورات الرئوية ٢', optional: true },
  { id: 'pcv3', months: 6, short: 'PCV-3', en: 'Pneumococcal 3 (PCV)', ar: 'المكورات الرئوية ٣', optional: true },
  { id: 'pcvb', months: 12, short: 'PCV-B', en: 'Pneumococcal booster', ar: 'منشط المكورات الرئوية', optional: true },
  { id: 'rota1', months: 2, short: 'Rota-1', en: 'Rotavirus 1', ar: 'الفيروس العجلي ١', optional: true },
  { id: 'rota2', months: 4, short: 'Rota-2', en: 'Rotavirus 2', ar: 'الفيروس العجلي ٢', optional: true },
  { id: 'rota3', months: 6, short: 'Rota-3', en: 'Rotavirus 3', ar: 'الفيروس العجلي ٣', optional: true },
  { id: 'var1', months: 12, short: 'VZV-1', en: 'Chickenpox 1', ar: 'الجديري المائي ١', optional: true },
  { id: 'var2', months: 48, short: 'VZV-2', en: 'Chickenpox 2', ar: 'الجديري المائي ٢', optional: true },
  { id: 'hepa1', months: 12, short: 'HepA-1', en: 'Hepatitis A 1', ar: 'الالتهاب الكبدي أ ١', optional: true },
  { id: 'hepa2', months: 18, short: 'HepA-2', en: 'Hepatitis A 2', ar: 'الالتهاب الكبدي أ ٢', optional: true },
  { id: 'flu', months: 6, short: 'Flu', en: 'Influenza (yearly)', ar: 'الأنفلونزا (سنويًا)', optional: true },
];

export const VAX_BY_ID = Object.fromEntries(VAX.map((v) => [v.id, v]));

export function addMonths(key, months) {
  const d = new Date(key + 'T12:00:00');
  const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const DUE_WINDOW = 14; // a dose counts as "due" this many days before its date

// status: given | overdue | due | upcoming
export function statusOf(birth, dose, given, todayKey = today()) {
  if (given) return 'given';
  if (!birth) return 'unknown';
  const due = addMonths(birth, dose.months);
  if (due < todayKey) return 'overdue';
  if (due <= addDays(todayKey, DUE_WINDOW)) return 'due';
  return 'upcoming';
}

// the whole card for one child, compulsory doses plus any optional dose the clinic enabled for them
export function cardFor(patient, records, { optional = false } = {}) {
  const byDose = new Map((records || []).filter((r) => !r.deleted && r.patientId === patient.id).map((r) => [r.vaxId, r]));
  return VAX.filter((v) => !v.optional || optional || byDose.has(v.id))
    .map((v) => {
      const rec = byDose.get(v.id) || null;
      return { dose: v, record: rec, due: patient.birth ? addMonths(patient.birth, v.months) : null, status: statusOf(patient.birth, v, rec) };
    })
    .sort((a, b) => (a.due || '').localeCompare(b.due || '') || a.dose.short.localeCompare(b.dose.short));
}

export function counts(card) {
  const c = { given: 0, due: 0, overdue: 0, upcoming: 0, unknown: 0 };
  for (const row of card) c[row.status] = (c[row.status] || 0) + 1;
  return c;
}

// the next dose that still needs doing
export function nextDose(card) {
  return card.find((r) => r.status === 'overdue') || card.find((r) => r.status === 'due') || card.find((r) => r.status === 'upcoming') || null;
}

export function reminderText(lang, { patient, row, clinic, days }) {
  const name = patient.name;
  const dose = lang === 'ar' ? row.dose.ar : row.dose.en;
  const when = row.due;
  const cn = lang === 'ar' ? (clinic.nameAr || clinic.name) : clinic.name;
  if (lang === 'ar') {
    if (row.status === 'overdue') return `أهلاً، بنفكّركم إن تطعيم ${dose} لـ ${name} كان مستحق يوم ${when} ومحصلش. ممكن تحجزوا ميعاد في ${cn} في أقرب وقت، أو تروحوا مكتب الصحة.`;
    const d = days === 1 ? 'بكرة' : `بعد ${days} أيام`;
    return `أهلاً، تذكير من ${cn}: تطعيم ${dose} لـ ${name} مستحق ${d} (${when}). تحبوا نحجز لكم ميعاد؟`;
  }
  if (row.status === 'overdue') return `Hello, a reminder that ${name}'s ${dose} was due on ${when} and has not been recorded. Please book a visit at ${cn}, or attend the health office.`;
  const d = days === 1 ? 'tomorrow' : `in ${days} days`;
  return `Hello, a reminder from ${cn}: ${name}'s ${dose} is due ${d} (${when}). Would you like us to book a time?`;
}
