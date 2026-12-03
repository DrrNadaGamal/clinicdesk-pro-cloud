// Small rule-based reader for the booking chat: Egyptian Arabic and English, no external AI.
// It normalises what the patient typed, then pulls out the intent and the few things a booking
// needs: which doctor, which day, which time, a phone number. Everything here is a pure function
// so it can be tested without a browser.
import { addDays, dkey, today } from './util.js';

const AR = '٠١٢٣٤٥٦٧٨٩';

export function normalize(s) {
  return String(s || '')
    .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[?؟!،؛]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// "كام" must not match inside "كامل": short words are compared whole, longer ones may sit inside a word.
const TOKENS = (t) => normalize(t).split(' ').filter(Boolean).map((w) => w.replace(/^ال/, ''));
export function hasWord(text, word) {
  const w = normalize(word);
  if (w.length <= 3) return TOKENS(text).includes(w.replace(/^ال/, ''));
  return normalize(text).includes(w);
}

const words = (list) => list.map(normalize);

const DAYS = {
  today: words(['النهاردة', 'النهارده', 'today']),
  tomorrow: words(['بكرة', 'بكره', 'غدا', 'غداً', 'tomorrow']),
  after: words(['بعد بكرة', 'بعد بكره', 'بعد غد']),
  week: words(['الاسبوع الجاي', 'الأسبوع الجاي', 'الاسبوع القادم', 'next week']),
};
const WEEKDAY = [
  [0, words(['الأحد', 'الاحد', 'يوم الأحد', 'sunday'])],
  [1, words(['الاثنين', 'الاتنين', 'الإثنين', 'monday'])],
  [2, words(['الثلاثاء', 'التلات', 'tuesday'])],
  [3, words(['الأربعاء', 'الاربع', 'wednesday'])],
  [4, words(['الخميس', 'thursday'])],
  [5, words(['الجمعة', 'الجمعه', 'friday'])],
  [6, words(['السبت', 'saturday'])],
];

// "بكرة", "النهاردة", "يوم الحد", "29/11" -> a description the caller turns into a date
export function parseDay(text) {
  const n = normalize(text);
  const dm = n.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\s*[\/\-.]\s*(\d{2,4}))?/);
  if (dm) {
    const d = Number(dm[1]); const m = Number(dm[2]);
    const y = dm[3] ? (Number(dm[3]) < 100 ? 2000 + Number(dm[3]) : Number(dm[3])) : new Date().getFullYear();
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      const dt = new Date(y, m - 1, d);
      if (dt.getMonth() === m - 1) return { kind: 'date', date: dkey(dt) };
    }
  }
  // longest phrase wins, so "بعد بكرة" is not read as "بكرة"
  let best = null;
  for (const [kind, list] of Object.entries(DAYS)) {
    for (const w of list) if (n.includes(w) && (!best || w.length > best.len)) best = { kind, len: w.length };
  }
  if (best) return { kind: best.kind };
  for (const [dow, list] of WEEKDAY) if (list.some((w) => n.includes(w))) return { kind: 'dow', dow };
  return null;
}

// turn a parseDay result into a real date key, starting from today
export function resolveDay(parsed, from = today()) {
  if (!parsed) return null;
  if (parsed.kind === 'date') return parsed.date;
  if (parsed.kind === 'today') return from;
  if (parsed.kind === 'tomorrow') return addDays(from, 1);
  if (parsed.kind === 'after') return addDays(from, 2);
  if (parsed.kind === 'week') return addDays(from, 7);
  if (parsed.kind === 'dow') {
    const cur = new Date(from + 'T12:00:00').getDay();
    let diff = (parsed.dow - cur + 7) % 7;
    if (diff === 0) diff = 7; // "Sunday" said on a Sunday means the coming one
    return addDays(from, diff);
  }
  return null;
}

// "٦:٣٠", "6:30", "الساعة 6 ونص", "5 العصر" -> "18:00" / "06:30"
export function parseTime(text) {
  const n = normalize(text);
  let h = null; let m = 0;
  let mm = n.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);
  if (mm) { h = Number(mm[1]); m = Number(mm[2]); }
  if (h === null) {
    mm = n.match(/(\d{1,2})\s*(?:و\s*)?(?:نص|ونص|ونصف)/);
    if (mm) { h = Number(mm[1]); m = 30; }
  }
  if (h === null) {
    mm = n.match(/(\d{1,2})\s*(?:الا|إلا)\s*ربع/);
    if (mm) { h = Number(mm[1]) - 1; m = 45; }
  }
  if (h === null) {
    mm = n.match(/(?:الساعه|الساعة|at)\s*(\d{1,2})/);
    if (mm) { h = Number(mm[1]); m = 0; }
  }
  if (h === null) {
    mm = n.match(/(\d{1,2})\s*(?:العصر|بالليل|مساء|الصبح|صباح|am|pm)/);
    if (mm) { h = Number(mm[1]); m = 0; }
  }
  if (h === null) {
    mm = n.match(/^(\d{1,2})$/);
    if (mm) { h = Number(mm[1]); m = 0; }
  }
  if (h === null) return null;
  if (/(العصر|بالليل|مساء|بعد الظهر|pm)/.test(n) && h < 12) h += 12;
  if (/(الصبح|صباح|am)/.test(n) && h === 12) h = 0;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// an Egyptian mobile or a number with a country code; returns the digits or null
export function parsePhone(text) {
  const n = normalize(text);
  const digits = n.replace(/[^\d+]/g, '');
  const bare = digits.replace(/^\+?20/, '0');
  if (/^01\d{9}$/.test(bare)) return bare;
  if (/^\+?\d{10,15}$/.test(digits)) return digits;
  return null;
}

const INTENTS = [
  ['cancel', words(['الغاء', 'الغي', 'ألغي', 'هالغي', 'هلغى', 'مش هاجي', 'مش هقدر اجي', 'مش جاي', 'cancel', 'مش عايز احجز', 'مش عايزة احجز'])],
  ['reschedule', words(['اجل', 'أجل', 'ااجل', 'أاجل', 'تأجيل', 'اغير الميعاد', 'اعدل الميعاد', 'ميعاد تاني', 'وقت تاني', 'reschedule', 'another time'])],
  ['price', words(['بكام', 'السعر', 'سعر', 'كام', 'price', 'how much', 'التكلفه'])],
  ['hours', words(['بتفتحوا', 'مواعيد العياده', 'مواعيد العمل', 'فاتحين', 'امتى تفتحوا', 'hours', 'open'])],
  ['thanks', words(['شكرا', 'متشكر', 'thanks', 'thank you', 'تسلم'])],
  ['greeting', words(['السلام', 'اهلا', 'مرحبا', 'صباح الخير', 'مساء الخير', 'hi', 'hello', 'هاي'])],
  ['book', words(['احجز', 'أحجز', 'حجز', 'ميعاد', 'موعد', 'عايز', 'محتاج', 'دور', 'book', 'appointment'])],
];

export function detectIntent(text) {
  for (const [name, list] of INTENTS) if (list.some((w) => hasWord(text, w))) return name;
  return null;
}

const SPECIALTY_WORDS = [
  ['dent', words(['اسنان', 'أسنان', 'ضرس', 'dental', 'dentist'])],
  ['peds', words(['اطفال', 'أطفال', 'طفل', 'pediatric'])],
  ['derm', words(['جلديه', 'جلدية', 'بشره', 'skin', 'derma'])],
  ['internal', words(['باطنه', 'باطنية', 'داخلي', 'internal'])],
];

// find the doctor the patient named, by a word of their name or by specialty
export function matchDoctor(text, doctors = []) {
  const n = normalize(text);
  for (const doc of doctors) {
    const tokens = [...String(doc.name || '').split(/\s+/), ...String(doc.nameAr || '').split(/\s+/)]
      .map(normalize).filter((w) => w.length >= 3 && !/^(د|dr|دكتور|دكتوره)$/.test(w));
    if (tokens.some((w) => n.includes(w))) return doc;
  }
  for (const [key, list] of SPECIALTY_WORDS) {
    if (list.some((w) => n.includes(w))) {
      const hit = doctors.find((x) => normalize(`${x.specialty || ''} ${x.specialtyAr || ''}`).includes(key));
      if (hit) return hit;
    }
  }
  return null;
}

const SERVICE_WORDS = {
  consult: words(['كشف', 'استشاره', 'consult']),
  follow: words(['متابعه', 'follow']),
  vacc: words(['تطعيم', 'تحصين', 'vacc']),
  clean: words(['تنظيف', 'clean']),
  fill: words(['حشو', 'fill']),
  rct: words(['عصب', 'root canal', 'rct']),
  xray: words(['اشعه', 'أشعة', 'xray', 'x-ray']),
  skin: words(['جلديه', 'skin check']),
  ecg: words(['رسم قلب', 'ecg']),
};

export function matchService(text, services = []) {
  for (const key of services) if ((SERVICE_WORDS[key] || []).some((w) => hasWord(text, w))) return key;
  return null;
}

// "اسمي أحمد", "أنا أحمد محمود" -> the name the patient gave
export function parseName(text) {
  const raw = String(text || '').trim();
  const m = raw.match(/(?:اسم[يى]|أنا|انا|my name is|i am)\s+(.{2,40})/i);
  const value = (m ? m[1] : raw).replace(/[^\p{L}\s'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!value) return null;
  const w = value.split(' ').filter(Boolean);
  if (w.length < 1 || w.length > 5) return null;
  const probe = normalize(value);
  if (detectIntent(probe) || parseTime(probe) || parsePhone(probe) || parseDay(probe)) return null;
  const arabic = /[\u0600-\u06FF]/.test(value);
  return arabic ? w.join(' ') : w.map((x) => x[0].toUpperCase() + x.slice(1)).join(' ');
}

// the free time closest to what the patient asked for, e.g. "6:30" -> "18:30" if that is free
export function nearestSlot(wanted, slots = []) {
  if (!wanted || !slots.length) return null;
  if (slots.includes(wanted)) return wanted;
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const w = toMin(wanted);
  const ranked = [...slots].sort((a, b) => {
    const da = Math.abs(toMin(a) - w); const db = Math.abs(toMin(b) - w);
    if (da !== db) return da - db;
    return toMin(b) - toMin(a); // on a tie prefer the later time
  });
  return Math.abs(toMin(ranked[0]) - w) <= 60 ? ranked[0] : null;
}
