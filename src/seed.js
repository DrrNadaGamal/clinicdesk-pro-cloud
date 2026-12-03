// Deterministic synthetic demo data (no real people). Dates are relative to today so the demo always looks current.
import { dkey, addDays, today, uid, makePlan, invoiceTotals, allSlots, isWorkingDay, pad } from './util.js';
import { VAX_BY_ID, addMonths } from './vax.js';

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const SERVICES = {
  consult: { en: 'Consultation', ar: 'كشف', price: 300 },
  follow: { en: 'Follow-up', ar: 'متابعة', price: 150 },
  vacc: { en: 'Vaccination', ar: 'تطعيم', price: 200 },
  clean: { en: 'Dental cleaning', ar: 'تنظيف أسنان', price: 400 },
  fill: { en: 'Filling', ar: 'حشو', price: 600 },
  rct: { en: 'Root canal', ar: 'علاج عصب', price: 1800 },
  xray: { en: 'X-ray', ar: 'أشعة', price: 150 },
  skin: { en: 'Skin check', ar: 'فحص جلدية', price: 350 },
  ecg: { en: 'ECG', ar: 'رسم قلب', price: 250 },
  eeg: { en: 'EEG', ar: 'رسم مخ', price: 400 },
};

export const DEFAULT_PERMS = {
  admin: Object.fromEntries(['patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage', 'billing.view', 'billing.edit', 'reports.view', 'trash.manage', 'team.manage', 'log.view', 'settings.edit'].map((p) => [p, true])),
  doctor: { 'patients.view': true, 'patients.edit': true, 'clinical.view': true, 'clinical.edit': true, 'appointments.manage': true },
  receptionist: { 'patients.view': true, 'patients.edit': true, 'appointments.manage': true, 'billing.view': true, 'billing.edit': true },
  accountant: { 'patients.view': true, 'billing.view': true, 'billing.edit': true, 'reports.view': true, 'log.view': true },
};

const DOCTORS = [
  { id: 'd1', name: 'Dr. Salma Hassan', nameAr: 'د. سلمى حسن', specialty: 'Pediatrics', specialtyAr: 'طب الأطفال', room: '101', fee: 300, color: '#0e7c7b', services: ['consult', 'follow', 'vacc'], start: '10:00', end: '18:00', slot: 20, bookingMode: 'turn', maxPerDay: 30 },
  { id: 'd2', name: 'Dr. Omar Farouk', nameAr: 'د. عمر فاروق', specialty: 'Dentistry', specialtyAr: 'طب الأسنان', room: '102', fee: 350, color: '#2b6cb0', services: ['consult', 'clean', 'fill', 'rct', 'xray'], start: '10:00', end: '18:00', slot: 30 },
  { id: 'd3', name: 'Dr. Mariam Adel', nameAr: 'د. مريم عادل', specialty: 'Dermatology', specialtyAr: 'الجلدية', room: '103', fee: 350, color: '#b97a0d', services: ['consult', 'follow', 'skin'], start: '12:00', end: '20:00', slot: 20 },
  { id: 'd4', name: 'Dr. Karim Nabil', nameAr: 'د. كريم نبيل', specialty: 'Internal Medicine', specialtyAr: 'باطنة', room: '104', fee: 300, color: '#7a4fd0', services: ['consult', 'follow', 'ecg'], start: '11:00', end: '19:00', slot: 20 },
  { id: 'd5', name: 'Dr. Yasmine Adel', nameAr: 'د. ياسمين عادل', specialty: 'Neurology', specialtyAr: 'مخ وأعصاب', room: '105', fee: 350, color: '#0f6f8f', services: ['consult', 'follow', 'eeg'], start: '10:00', end: '18:00', slot: 20 },
].map((d) => ({ ...d, days: [6, 0, 1, 2, 3, 4] }));

const USERS = [
  { id: 'u1', name: 'Nada Gamal', nameAr: 'ندى جمال', role: 'admin', title: 'Clinic owner', titleAr: 'مالكة العيادة' },
  { id: 'u2', name: 'Dr. Omar Farouk', nameAr: 'د. عمر فاروق', role: 'doctor', doctorId: 'd2', title: 'Dentist', titleAr: 'طبيب أسنان' },
  { id: 'u3', name: 'Hana Mostafa', nameAr: 'هنا مصطفى', role: 'receptionist', title: 'Receptionist', titleAr: 'استقبال' },
  { id: 'u4', name: 'Tarek Salah', nameAr: 'طارق صلاح', role: 'accountant', title: 'Accountant', titleAr: 'محاسب' },
];

const FIRST = ['Ahmed', 'Mohamed', 'Mahmoud', 'Youssef', 'Omar', 'Ali', 'Hassan', 'Karim', 'Ziad', 'Adam', 'Malek', 'Yehia', 'Fatma', 'Mariam', 'Salma', 'Nour', 'Laila', 'Hana', 'Jana', 'Rana', 'Dina', 'Aya', 'Habiba', 'Farida', 'Malak', 'Judy'];
const LAST = ['Hassan', 'Ibrahim', 'Salem', 'Fathy', 'Mansour', 'Zaki', 'Gamal', 'Soliman', 'Raafat', 'Khalil', 'Samy', 'Taha', 'Lotfy', 'Wahba', 'Darwish', 'Amer', 'Badr', 'Nasser'];
const COMPLAINTS = [['Fever and sore throat', 'Acute tonsillitis'], ['Cough for 5 days', 'Upper respiratory infection'], ['Tooth pain, lower left', 'Dental caries'], ['Skin rash on arms', 'Contact dermatitis'], ['Routine check', 'No findings'], ['Stomach ache', 'Gastritis'], ['Headache', 'Tension headache'], ['Gum bleeding', 'Gingivitis'], ['Acne flare', 'Acne vulgaris'], ['Ear pain', 'Otitis media']];
const DRUGS = [['Amoxicillin 250mg', '1 tab', 'every 8 hours', 7], ['Paracetamol syrup', '5 ml', 'when fever > 38', 3], ['Ibuprofen 400mg', '1 tab', 'after meals, twice daily', 3], ['Cetirizine 10mg', '1 tab', 'once daily', 5], ['Chlorhexidine mouthwash', '10 ml', 'twice daily', 7], ['Hydrocortisone 1% cream', 'thin layer', 'twice daily', 7], ['Omeprazole 20mg', '1 cap', 'before breakfast', 14]];

// Draw a stylised, obviously synthetic dental radiograph with canvas.
async function drawXray(kind, seedN) {
  const r = rng(seedN);
  const c = document.createElement('canvas'); c.width = kind === 'pano' ? 1400 : 700; c.height = kind === 'pano' ? 640 : 700;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, c.height); bg.addColorStop(0, '#2a2f33'); bg.addColorStop(1, '#0d0f11');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.filter = 'blur(2px)';
  if (kind === 'pano') {
    g.strokeStyle = 'rgba(200,205,210,.55)'; g.lineWidth = 46; g.beginPath(); g.ellipse(700, 560, 560, 330, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.lineWidth = 34; g.beginPath(); g.ellipse(700, 70, 520, 250, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (1.12 + (i * 0.76) / 15);
      const x = 700 + Math.cos(a) * 520, y = 560 + Math.sin(a) * 300;
      g.fillStyle = `rgba(${225 + r() * 25},${228 + r() * 20},${230},${.82 + r() * .15})`;
      g.beginPath(); g.roundRect(x - 22, y - 62, 44, 86, 16); g.fill();
      g.fillStyle = 'rgba(120,125,130,.5)'; g.fillRect(x - 6, y - 4, 12, 70);
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (0.12 + (i * 0.76) / 15);
      const x = 700 + Math.cos(a) * 500, y = 70 + Math.sin(a) * 240;
      g.fillStyle = `rgba(${225 + r() * 25},${228 + r() * 20},${230},${.82 + r() * .15})`;
      g.beginPath(); g.roundRect(x - 22, y - 24, 44, 86, 16); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(262, 460, 40, 34); // a filling
  } else {
    g.fillStyle = 'rgba(232,235,238,.9)'; g.beginPath(); g.roundRect(280, 150, 150, 220, 50); g.fill();
    g.fillStyle = 'rgba(140,145,150,.55)'; g.beginPath(); g.moveTo(325, 360); g.lineTo(350, 600); g.lineTo(375, 360); g.fill();
    g.fillStyle = 'rgba(20,22,24,.8)'; g.beginPath(); g.ellipse(355, 250, 26, 34, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(210,214,218,.5)'; g.fillRect(0, 600, 700, 100);
  }
  g.filter = 'none';
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '22px sans-serif'; g.fillText('SYNTHETIC DEMO IMAGE - NOT A REAL PATIENT', 20, c.height - 18);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
  const t = document.createElement('canvas'); t.width = 240; t.height = Math.round((240 * c.height) / c.width);
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  return { blob, thumb: t.toDataURL('image/jpeg', 0.7), size: blob.size };
}

export async function seed({ save, putBlob, bulk }) {
  const R = rng(20261125);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const T = today();
  const ids = { n: 0 }; const nid = (p) => `${p}${++ids.n}`;

  await save('settings', {
    id: 'main', version: 2,
    clinic: { name: 'Sunrise Family Clinic', nameAr: 'عيادة الشروق للأسرة', tagline: 'Pediatrics · Dentistry · Dermatology · Internal Medicine', taglineAr: 'أطفال · أسنان · جلدية · باطنة', phone: '+20 2 0000 0000', address: '12 Example Street, Cairo (demo address)', addressAr: '١٢ شارع المثال، القاهرة (عنوان تجريبي)' },
    users: USERS, perms: DEFAULT_PERMS, lang: 'en',
  }, { pub: true });
  await bulk('doctors', DOCTORS);

  // patients
  const patients = [];
  for (let i = 0; i < 48; i++) {
    const child = i % 3 === 0;
    const by = new Date().getFullYear() - (child ? 2 + Math.floor(R() * 10) : 18 + Math.floor(R() * 52));
    const p = { id: `p${i + 1}`, fileNo: `CD-${String(1001 + i)}`, name: `${pick(FIRST)} ${pick(LAST)}`, birth: `${by}-${pad(1 + Math.floor(R() * 12))}-${pad(1 + Math.floor(R() * 27))}`, sex: i % 2 ? 'F' : 'M', phone: `+20 10 0000 ${String(1000 + i * 7).slice(-4)}`, allergies: R() < 0.15 ? 'Penicillin' : '', createdAt: Date.now() - Math.floor(R() * 200) * 86400000, child };
    patients.push(p);
  }
  // make the very first patients readable demo stars
  patients[0].name = 'Youssef Mansour'; patients[1].name = 'Laila Hassan'; patients[2].name = 'Adam Ibrahim'; patients[3].name = 'Nour Salem';
  patients[0].child = true; patients[0].birth = `${new Date().getFullYear() - 6}-03-14`; patients[2].birth = `${new Date().getFullYear() - 34}-07-02`; patients[2].child = false;
  // a nine-month-old with a real pediatric file (growth curve + vaccination card), the kind of file the pediatric ads show
  const babyBirth = (() => { const b = new Date(); b.setDate(1); b.setMonth(b.getMonth() - 9); b.setDate(15); return dkey(b); })();
  patients.push({ id: 'p49', fileNo: 'CD-1049', name: 'Youssef Kamel', birth: babyBirth, sex: 'M', phone: '+20 10 0000 4901', allergies: '', createdAt: Date.now() - 260 * 86400000 });

  // 40 days of history + 10 ahead
  const appts = []; const visits = []; const invoices = [];
  let invNo = 1000;
  for (let off = -180; off <= 10; off++) {
    const date = addDays(T, off);
    for (const d of DOCTORS) {
      if (!isWorkingDay(d, date)) continue;
      const slots = allSlots(d); const used = new Set();
      const n = off === 0 ? 7 : off < 0 ? 3 + Math.floor(R() * 3) : 2 + Math.floor(R() * 3);
      if (off < -45 && R() < 0.15) continue;
      for (let k = 0; k < n; k++) {
        const t = slots[Math.floor(R() * slots.length)]; if (used.has(t)) continue; used.add(t);
        const p = pick(patients.filter((x) => x.id !== 'p49')); const svc = pick(d.services);
        let status = 'scheduled';
        if (off < 0) status = R() < 0.82 ? 'completed' : R() < 0.5 ? 'no_show' : 'cancelled';
        const a = { id: nid('a'), ref: 'CD-' + (100000 + ids.n * 37).toString(36).toUpperCase().slice(-5), patientId: p.id, doctorId: d.id, date, time: t, service: svc, status, source: R() < 0.3 ? 'online' : 'staff', createdAt: Date.now() - 86400000 * (Math.abs(off) + 2) };
        appts.push(a);
        if (status === 'completed') {
          const cmp = pick(COMPLAINTS); const safe = (x) => (x && p.allergies === 'Penicillin' && /^Amoxicillin/.test(x[0]) ? DRUGS[1] : x); const drug = safe(pick(DRUGS)); const drug2 = R() < 0.4 ? safe(pick(DRUGS)) : null;
          const v = { id: nid('v'), patientId: p.id, doctorId: d.id, apptId: a.id, date, complaint: cmp[0], diagnosis: cmp[1], notes: 'Examined, advice given. Return if symptoms persist.', rx: [drug, drug2].filter(Boolean).map(([name, dose, freq, days]) => ({ name, dose, freq, days })) };
          if (p.id !== 'p1' && R() < 0.7 && p.birth) { const ageY = new Date().getFullYear() - Number(p.birth.slice(0, 4)); if (ageY < 14) { v.weight = Math.round((3.4 + ageY * 2.9 + (off + 45) * 0.01 + R()) * 10) / 10; v.height = Math.round(50 + ageY * 6 + R() * 4); } else if (ageY >= 40 && R() < 0.35) { v.measurements = [{ name: 'Blood pressure (systolic)', value: 108 + Math.floor(R() * 38), unit: 'mmHg' }]; } }
          visits.push(v);
          const s = SERVICES[svc].price;
          const inv = { id: nid('i'), no: 'INV-' + ++invNo, patientId: p.id, apptId: a.id, date, items: [{ desc: SERVICES[svc].en, qty: 1, price: s }], discount: 0, payments: [], plan: null };
          const tot = invoiceTotals(inv).total;
          const roll = R();
          if (svc === 'rct' || (svc === 'fill' && roll < 0.4)) {
            // installment plan: first installment paid, later ones on schedule
            const n3 = 3; const plan = makePlan(tot, n3, date, nid);
            plan.forEach((ins, i2) => { if (ins.due <= T && (i2 === 0 || R() < 0.7)) { ins.paidAt = ins.due; inv.payments.push({ id: nid('y'), date: ins.due, amount: ins.amount, method: i2 % 2 ? 'cash' : 'card', installmentId: ins.id }); } });
            inv.plan = { installments: plan };
          } else if (roll < 0.82 || off < -20) inv.payments.push({ id: nid('y'), date, amount: tot, method: pick(['cash', 'cash', 'card', 'wallet']) });
          else if (roll < 0.9) inv.payments.push({ id: nid('y'), date, amount: Math.round(tot / 2), method: 'cash' });
          invoices.push(inv);
        }
      }
    }
  }
  // today's live queue: assign statuses and queue numbers
  const todays = appts.filter((a) => a.date === T).sort((a, b) => a.time.localeCompare(b.time));
  const qn = {};
  const per = {};
  todays.forEach((a) => {
    const k = per[a.doctorId] = (per[a.doctorId] || 0) + 1; // k-th appointment of this doctor today
    a.status = k === 1 ? 'completed' : k === 2 ? 'in_progress' : k <= 4 ? 'checked_in' : 'scheduled';
    if (k <= 4) a.queueNo = k;
    if (k === 6) a.status = 'cancelled'; // a couple of demo cancellations so the day counter is not all zeros
    // demo waiting times so the dashboard's average has data: minutes between check-in and being called in
    const M = 60000, W = [9, 14, 6, 11][(k + a.doctorId.length) % 4];
    if (k === 1) { a.checkedAt = Date.now() - 70 * M; a.startedAt = a.checkedAt + W * M; }
    if (k === 2) { a.checkedAt = Date.now() - 30 * M; a.startedAt = a.checkedAt + (W + 3) * M; }
    if (k === 3 || k === 4) a.checkedAt = Date.now() - (k === 3 ? 18 : 6) * M;
  });
  // pending online requests (new patients, no file yet)
  [['Ibrahim Wael', '+20 11 0000 2201', 1, 'd1', 'consult'], ['Sara Kamel', '+20 11 0000 2202', 1, 'd3', 'skin'], ['Mostafa Gad', '+20 11 0000 2203', 2, 'd2', 'clean']].forEach(([name, phone, plus, did, svc], i) => {
    const doc = DOCTORS.find((d) => d.id === did); let date = addDays(T, plus); while (!isWorkingDay(doc, date)) date = addDays(date, 1);
    const slots = allSlots(doc); const taken = new Set(appts.filter((a) => a.doctorId === did && a.date === date).map((a) => a.time));
    const time = slots.find((s, j) => !taken.has(s) && j > 2 + i);
    appts.push({ id: nid('a'), ref: 'CD-ON' + (10 + i), patientId: null, guest: { name, phone }, doctorId: did, date, time, service: svc, status: 'pending', source: 'online', createdAt: Date.now() - 3600000 * (i + 1) });
  });
  // hand-written demo stories so the showcase patients always have rich files
  const Y = new Date().getFullYear();
  [[-70, 17.8, 112, 'Fever and sore throat', 'Acute tonsillitis', [['Amoxicillin 250mg', '1 tab', 'every 8 hours', 7], ['Paracetamol syrup', '5 ml', 'when fever > 38', 3]]],
   [-35, 18.4, 114, 'Cough for 5 days', 'Upper respiratory infection', [['Cetirizine 10mg', '5 ml', 'once daily', 5]]],
   [-9, 18.9, 115, 'Routine check and vaccination', 'Healthy, vaccine given', []]].forEach(([off, w, h, c, dx, rx], i) => {
    visits.push({ id: 'vs1' + i, patientId: 'p1', doctorId: 'd1', date: addDays(T, off), complaint: c, diagnosis: dx, notes: 'Examined, advice given. Return if symptoms persist.', weight: w, height: h, advice: 'Plenty of fluids and rest.', rx: rx.map(([name, dose, freq, days]) => ({ name, dose, freq, days })) });
  });
  [[-30, 'Tooth pain, lower left', 'Irreversible pulpitis, tooth 36', [['Ibuprofen 400mg', '1 tab', 'after meals, twice daily', 3], ['Amoxicillin 250mg', '1 tab', 'every 8 hours', 5]]],
   [-14, 'Follow-up after root canal', 'Root canal completed, tooth 36', [['Chlorhexidine mouthwash', '10 ml', 'twice daily', 7]]]].forEach(([off, c, dx, rx], i) => {
    visits.push({ id: 'vs3' + i, patientId: 'p3', doctorId: 'd2', date: addDays(T, off), complaint: c, diagnosis: dx, notes: 'See dental chart and X-rays.', advice: 'Avoid chewing on the treated side for 24 hours.', rx: rx.map(([name, dose, freq, days]) => ({ name, dose, freq, days })) });
  });
  // an adult chronic follow-up story with a clear improving trend (fake data)
  patients[4].name = 'Mona Zaki'; patients[4].child = false; patients[4].sex = 'F'; patients[4].birth = `${new Date().getFullYear() - 52}-05-20`;
  [[-150, 168], [-118, 154], [-86, 141], [-52, 130], [-18, 118]].forEach(([off, bs], i) => {
    visits.push({ id: 'vs4' + i, patientId: 'p5', doctorId: 'd4', date: addDays(T, off), complaint: 'Diabetes follow-up', diagnosis: 'Type 2 diabetes', notes: 'Fasting blood sugar reviewed; diet and medication adjusted.', exam: { template: 'general', vitals: { pulse: 84, temp: 36.9 }, f: { Chest: 'n', Abdomen: 'n' }, note: 'Feet examined: no ulcers.' }, measurements: [{ name: 'Fasting blood sugar', value: bs, unit: 'mg/dL' }], rx: [{ name: 'Metformin 500mg', dose: '1 tab', freq: 'twice daily', days: 30 }] });
  });
  [[-100, 142], [-64, 134], [-28, 126]].forEach(([off, bp], i) => {
    visits.push({ id: 'vs2' + i, patientId: 'p2', doctorId: 'd4', date: addDays(T, off), complaint: 'Headache', diagnosis: 'Hypertension follow-up', notes: 'Blood pressure improving on current treatment.', exam: { template: 'general', vitals: { sys: bp, dia: 80, pulse: 76 }, f: { Chest: 'n', Heart: 'n', Abdomen: 'n' }, note: '' }, measurements: [{ name: 'Blood pressure (systolic)', value: bp, unit: 'mmHg' }], rx: [{ name: 'Amlodipine 5mg', dose: '1 tab', freq: 'once daily', days: 30 }] });
  });
  // a vascular surgery story: PAD, ABI trend, two cath-lab procedures (fake data)
  patients[5].name = 'Samy Raafat'; patients[5].child = false; patients[5].sex = 'M'; patients[5].birth = `${new Date().getFullYear() - 58}-02-11`;
  [[-160, 0.65, 1.2], [-120, 0.68, null], [-60, 0.9, null], [-14, 0.92, 1.4]].forEach(([off, abi, cr], i) => {
    const ms = [{ name: 'ABI (right)', value: abi, unit: '' }, { name: 'ABI (left)', value: 0.95, unit: '' }];
    if (cr) ms.push({ name: 'Creatinine', value: cr, unit: 'mg/dL' });
    visits.push({ id: 'vs6' + i, patientId: 'p6', doctorId: 'd4', date: addDays(T, off), complaint: i === 0 ? 'Leg pain when walking' : 'Vascular follow-up', diagnosis: 'Peripheral arterial disease', notes: i < 2 ? 'Claudication on exertion; ABI measured.' : 'Post-stent follow-up; walking distance improved.', exam: { template: 'vascular', vitals: { sys: 138, dia: 78, pulse: 72 }, f: { 'Peripheral pulses': i < 2 ? 'a' : 'n', Ulcers: 'n', Oedema: 'n', 'Varicose veins': 'n', 'Capillary refill': i < 2 ? 'a' : 'n' }, note: '' }, measurements: ms, rx: [{ name: 'Cilostazol 100mg', dose: '1 tab', freq: 'twice daily', days: 30 }] });
  });
  // a spine case, so the neurological examination template has something real to show (fake data)
  patients.push({ id: 'p50', fileNo: 'CD-1050', name: 'Hala Samir', nationalId: '28504192234556', birth: `${new Date().getFullYear() - 41}-04-09`, sex: 'F', phone: '+20 12 0000 5050', allergies: '', createdAt: Date.now() - 40 * 86400000 });
  visits.push({ id: 'vs7a', patientId: 'p50', doctorId: 'd5', date: addDays(T, -9), complaint: 'Low back pain shooting down the right leg', diagnosis: 'Lumbar disc prolapse', notes: 'Straight-leg raise positive on the right. MRI requested.', advice: 'Avoid lifting; start the exercises shown.',
    exam: { template: 'neuro', vitals: { sys: 125, dia: 78, pulse: 76, gcs: 15 }, f: { Consciousness: 'n', 'Cranial nerves': 'n', 'Muscle power': 'a', Reflexes: 'a', Sensation: 'a', Gait: 'a' }, note: 'Power 4/5 right ankle dorsiflexion, reduced right L5 sensation, right ankle reflex diminished.' },
    measurements: [{ name: 'Blood pressure (systolic)', value: 125, unit: 'mmHg' }], rx: [{ name: 'Pregabalin 75mg', dose: '1 cap', freq: 'at night', days: 30 }, { name: 'Diclofenac 50mg', dose: '1 tab', freq: 'twice daily', days: 7 }] });
  await save('vascular', { id: 'p6', vessels: { iliac_r: { cond: 'stent', note: 'Stent placed, good flow after' }, femoral_r: { cond: 'severe', note: '' }, tibial_l: { cond: 'mild', note: '' } }, history: [{ ts: Date.now() - 86400000 * 75, seg: 'iliac_r', cond: 'stent', by: 'Dr. Karim Nabil' }] }, { pub: true });
  await bulk('procedures', [
    { id: 'pr61', patientId: 'p6', doctorId: 'd4', date: addDays(T, -95), type: 'diagnostic_cath', status: 'completed', access: 'femoral_r', vessel: 'iliac_r', stenosis: 80, contrastMl: 120, creatinine: 1.3, egfr: 58, anticoag: 'Aspirin', hematoma: 'none', pulses: 'reduced', nextVisit: addDays(T, -80), notes: 'Short focal lesion in the right common iliac.' },
    { id: 'pr62', patientId: 'p6', doctorId: 'd4', date: addDays(T, -75), type: 'stent', status: 'completed', access: 'femoral_r', vessel: 'iliac_r', stenosis: 80, contrastMl: 90, creatinine: 1.4, egfr: 55, anticoag: 'Aspirin + Clopidogrel', hematoma: 'small', pulses: 'present', nextVisit: addDays(T, 16), notes: 'Stent deployed, good distal flow. Small puncture-site hematoma, observed.' },
  ]);
  // synthetic national IDs for the named demo patients (14 digits, made up for the demo)
  ['29801011234567', '29505129876543', '29111015566778', '29903214455667', '28807073344556', '28502182233445'].forEach((nidv, i) => { if (patients[i]) patients[i].nationalId = nidv; });
  patients[0].allergies = 'Peanuts';
  await bulk('patients', patients.map(({ child, ...rest }) => rest));
  await bulk('appointments', appts); await bulk('visits', visits); await bulk('invoices', invoices);

  // expenses, six months back
  const CATS = [['Rent', 12000, 12000], ['Salaries', 21000, 24000], ['Supplies', 3000, 6000], ['Utilities', 2000, 3200], ['Lab fees', 1000, 3500], ['Marketing', 500, 2000], ['Equipment', 1000, 8000]];
  const expenses = [];
  for (let m = 0; m < 6; m++) {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() - m);
    CATS.forEach(([cat, lo, hi], ci) => {
      if (hi === 0 || (cat === 'Equipment' && R() < 0.6)) return;
      const day = m === 0 ? Math.min(new Date().getDate(), 1 + ci * 3) : 1 + ci * 3;
      const d = new Date(base.getFullYear(), base.getMonth(), day);
      if (dkey(d) > T) return;
      expenses.push({ id: `e${m}${ci}`, date: dkey(d), category: cat, desc: `${cat} (${d.toLocaleString('en', { month: 'long' })})`, amount: Math.round((lo + R() * (hi - lo)) / 50) * 50 });
    });
  }
  await bulk('expenses', expenses);

  // treasury: one demo opening balance at the first day money moved, so the drawer carries forward
  // instead of starting from zero (and rent/salary day does not read as a negative drawer).
  const firstMoney = [...expenses.map((e) => e.date), ...invoices.flatMap((i) => (i.payments || []).map((p) => p.date))].sort()[0];
  await bulk('treasury', [{ id: 'tr-seed', date: firstMoney, opening: 15000 }]);

  // dental charts + synthetic X-rays for a few patients
  const charts = {
    p3: { '16': 'cavity', '26': 'filled', '36': 'rootcanal', '46': 'crown', '18': 'missing', '28': 'missing', '11': 'filled' },
    p2: { '14': 'filled', '24': 'cavity', '37': 'implant', '48': 'missing' },
    p4: { '12': 'cavity', '21': 'crown', '45': 'filled' },
  };
  for (const [pid, teeth] of Object.entries(charts)) {
    const map = {}; for (const [k, c] of Object.entries(teeth)) map[k] = { cond: c, note: c === 'cavity' ? 'Needs filling next visit' : '' };
    await save('dental', { id: pid, teeth: map, history: [{ ts: Date.now() - 86400000 * 12, tooth: Object.keys(map)[0], cond: Object.values(teeth)[0], by: 'Dr. Omar Farouk' }] }, { pub: true });
  }
  // two ordinary infant visits, so the baby file reads like a real one
  const babyVisits = [
    { id: 'vb1', patientId: 'p49', doctorId: 'd1', date: (() => { const b = new Date(babyBirth + 'T12:00:00'); b.setMonth(b.getMonth() + 6); return dkey(b); })(), complaint: 'Six-month check-up', diagnosis: 'Healthy infant, growing well', notes: 'Growth plotted on the WHO chart; feeding and sleep reviewed.', weight: 7.6, height: 67.6, advice: 'Continue breastfeeding and start iron-rich solids.', rx: [{ name: 'Vitamin D3 drops', dose: '4 drops', freq: 'once daily', days: 30 }] },
    { id: 'vb2', patientId: 'p49', doctorId: 'd1', date: addDays(T, -12), complaint: 'Fever for one day', diagnosis: 'Viral upper respiratory infection', notes: 'Throat mildly red, chest clear. Weight 8.9 kg.', weight: 8.9, height: 72, advice: 'Fluids, paracetamol by weight, return if fever passes 3 days.', rx: [{ name: 'Paracetamol syrup', dose: '3.5 ml', freq: 'every 6 hours if fever', days: 3 }] },
  ];
  await bulk('visits', babyVisits);
  const growthRows = []; const vaxRows = [];
  const files = [['p3', 'pano', 'Panoramic X-ray', 'xray', 11], ['p3', 'peri', 'Periapical, tooth 36 (after root canal)', 'xray', 12], ['p2', 'pano', 'Panoramic X-ray', 'xray', 13], ['p4', 'peri', 'Periapical, tooth 12', 'xray', 14]];
  for (const [pid, kind, title, k2, sd] of files) {
    try {
      const x = await drawXray(kind, sd); const id = nid('f');
      await putBlob(id, x.blob);
      await save('attachments', { id, patientId: pid, kind: k2, title, date: addDays(T, -sd * 2), mime: 'image/jpeg', thumb: x.thumb, size: x.size, by: 'Dr. Omar Farouk' }, { pub: true });
    } catch (e) { console.warn('xray seed failed', e); }
  }
  // growth measurements for the nine-month-old (around the WHO medians, synthetic)
  [[0, 3.3, 49.9, 34.5], [2, 5.6, 58.4, 39.1], [4, 6.7, 63.9, 41.4], [6, 7.6, 67.6, 43.0], [9, 8.9, 72.0, 45.0]].forEach(([mo, w, h, hc]) => {
    const dt = new Date(babyBirth + 'T12:00:00'); dt.setMonth(dt.getMonth() + mo);
    growthRows.push({ id: 'g49' + mo, patientId: 'p49', date: dkey(dt), weight: w, height: h, head: hc, by: 'Dr. Salma Hassan' });
  });
  // vaccination cards: the baby is up to date to 6 months, the 9-month polio dose is due now; the 6-year-old needs the school-entry doses
  ['hepb0', 'bcg', 'opv0', 'penta1', 'opv1', 'ipv1', 'penta2', 'opv2', 'ipv2', 'penta3', 'opv3', 'ipv3'].forEach((vid, i) => {
    const dose = VAX_BY_ID[vid];
    vaxRows.push({ id: 'vx49' + i, patientId: 'p49', vaxId: vid, date: addMonths(babyBirth, dose.months), batch: 'SYN-' + (100 + i), notes: '', by: 'Dr. Salma Hassan' });
  });
  // every other child in the demo has a card that is up to date for their age, so the dashboard shows only real gaps
  let vn = 0;
  for (const p of patients) {
    if (p.id === 'p49' || !p.birth) continue;
    const ageM = (Date.now() - new Date(p.birth + 'T12:00:00').getTime()) / 86400000 / 30.4375;
    if (ageM >= 18 * 12) continue;
    for (const dose of Object.values(VAX_BY_ID)) {
      if (dose.optional || dose.months > ageM) continue;
      vaxRows.push({ id: 'vx' + ++vn, patientId: p.id, vaxId: dose.id, date: addMonths(p.birth, dose.months), batch: 'SYN-' + (300 + (vn % 90)), notes: '', by: 'Dr. Salma Hassan' });
    }
  }
  await bulk('growth', growthRows); await bulk('vaccinations', vaxRows);

  await save('activity', { ts: Date.now() - 600000, user: 'System', role: 'system', action: 'demo data created', entity: 'system', label: 'synthetic clinic' }, { pub: true });
}
