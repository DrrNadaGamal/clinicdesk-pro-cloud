// WHO growth standards: z-scores, percentiles and chart curves for children 0-60 months.
// Data: src/who-data.js (WHO child growth standards, downloaded 2026-11-29).
import { WHO } from './who-data.js';

export const INDICATORS = {
  wfa: { en: 'Weight for age', ar: 'الوزن حسب العمر', unit: 'kg', short: 'Weight' },
  lhfa: { en: 'Length/height for age', ar: 'الطول حسب العمر', unit: 'cm', short: 'Length' },
  hcfa: { en: 'Head circumference for age', ar: 'محيط الرأس حسب العمر', unit: 'cm', short: 'Head' },
  bfa: { en: 'BMI for age', ar: 'مؤشر كتلة الجسم حسب العمر', unit: 'kg/m²', short: 'BMI' },
};

// decimal age in months between a birth date (YYYY-MM-DD) and a measurement date
export function ageInMonths(birth, onDate) {
  if (!birth || !onDate) return null;
  const b = new Date(birth + 'T12:00:00');
  const d = new Date(onDate + 'T12:00:00');
  const days = (d - b) / 86400000;
  if (!isFinite(days) || days < 0) return null;
  return days / 30.4375;
}

function rowAt(indicator, sex, months) {
  const table = WHO[indicator]?.[sex === 'F' ? 'F' : 'M'];
  if (!table) return null;
  const m = Math.max(0, Math.min(60, months));
  const i = Math.floor(m), j = Math.min(60, i + 1), f = m - i;
  const a = table[i], b = table[j];
  return a.map((v, k) => v + (b[k] - v) * f);
}

// LMS z-score: z = ((X/M)^L - 1) / (L*S), or ln(X/M)/S when L = 0
export function zScore(indicator, sex, months, value) {
  const r = rowAt(indicator, sex, months);
  if (!r || !isFinite(value) || value <= 0) return null;
  const [L, M, S] = r;
  const z = Math.abs(L) < 1e-9 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
  return isFinite(z) ? z : null;
}

// standard normal CDF (Abramowitz & Stegun 7.1.26), accurate to ~1e-7
export function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const p = 1 - 0.3989422804014327 * Math.exp(-0.5 * z * z) * poly;
  return z >= 0 ? p : 1 - p;
}

export function percentileOf(indicator, sex, months, value) {
  const z = zScore(indicator, sex, months, value);
  if (z === null) return null;
  return Math.round(normalCdf(z) * 1000) / 10;
}

// short clinical label for the band a child falls in
export function bandOf(percentile) {
  if (percentile === null) return null;
  if (percentile < 3) return 'low';
  if (percentile > 97) return 'high';
  if (percentile < 15) return 'lowNormal';
  if (percentile > 85) return 'highNormal';
  return 'normal';
}

// percentile curves for the chart: [{ p: 3, points: [{m, v}] }, ...]
export function curves(indicator, sex, maxMonth = 60) {
  const out = [3, 15, 50, 85, 97].map((p) => ({ p, points: [] }));
  for (let m = 0; m <= Math.min(60, maxMonth); m++) {
    const r = rowAt(indicator, sex, m);
    if (!r) continue;
    const vals = [r[3], r[4], r[5], r[6], r[7]];
    out.forEach((c, i) => c.points.push({ m, v: vals[i] }));
  }
  return out;
}

// BMI from weight (kg) and height (cm)
export function bmi(weightKg, heightCm) {
  const w = Number(weightKg), h = Number(heightCm) / 100;
  if (!w || !h) return null;
  return Math.round((w / (h * h)) * 10) / 10;
}

// one row per measurement, ready for the chart and the table
export function measurements(patient, visits, growthRecords) {
  const rows = [];
  for (const v of visits || []) {
    if (v.deleted || !v.date) continue;
    if (v.weight || v.height || v.head) rows.push({ date: v.date, weight: Number(v.weight) || null, height: Number(v.height) || null, head: Number(v.head) || null, source: 'visit' });
  }
  for (const g of growthRecords || []) {
    if (g.deleted || !g.date) continue;
    rows.push({ date: g.date, weight: Number(g.weight) || null, height: Number(g.height) || null, head: Number(g.head) || null, source: 'growth' });
  }
  // one row per day: a visit and a growth entry on the same date are merged instead of listed twice
  const byDate = new Map();
  for (const r of rows) {
    const prev = byDate.get(r.date) || { date: r.date, weight: null, height: null, head: null };
    byDate.set(r.date, { date: r.date, weight: prev.weight ?? r.weight, height: prev.height ?? r.height, head: prev.head ?? r.head });
  }
  rows.length = 0;
  rows.push(...[...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
  return rows.map((r) => {
    const months = ageInMonths(patient.birth, r.date);
    const b = bmi(r.weight, r.height);
    return { ...r, months, bmi: b };
  });
}

export function valueFor(row, indicator) {
  if (indicator === 'wfa') return row.weight;
  if (indicator === 'lhfa') return row.height;
  if (indicator === 'hcfa') return row.head;
  if (indicator === 'bfa') return row.bmi;
  return null;
}
