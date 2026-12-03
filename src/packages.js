// Prepaid packages: a patient buys a block of sessions in advance and each visit uses one.
// The clinic records the money and the sessions; nothing here talks to a payment provider.
export const SESSION_TEMPLATES = [
  { key: 'physio10', en: 'Physiotherapy · 10 sessions', ar: 'علاج طبيعي · ١٠ جلسات', sessions: 10 },
  { key: 'physio6', en: 'Physiotherapy · 6 sessions', ar: 'علاج طبيعي · ٦ جلسات', sessions: 6 },
  { key: 'dental4', en: 'Dental follow-ups · 4 visits', ar: 'متابعة أسنان · ٤ زيارات', sessions: 4 },
  { key: 'derma6', en: 'Dermatology · 6 sessions', ar: 'جلدية · ٦ جلسات', sessions: 6 },
  { key: 'laser8', en: 'Laser · 8 sessions', ar: 'ليزر · ٨ جلسات', sessions: 8 },
  { key: 'custom', en: 'Custom package', ar: 'باقة مخصصة', sessions: 1 },
];

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const remaining = (p) => Math.max(0, (Number(p.sessions) || 0) - (Number(p.used) || 0));

export const isExpired = (p, today) => !!p.expires && !!today && p.expires < today;

export const packageState = (p, today) => {
  if (remaining(p) === 0) return 'used';
  if (isExpired(p, today)) return 'expired';
  return 'active';
};

// One session used: the count goes up and a line is added to the package's own log.
export function useSession(pkg, { at, by, visitId, note } = {}) {
  const left = remaining(pkg);
  if (left <= 0) return pkg;
  return {
    ...pkg,
    used: (Number(pkg.used) || 0) + 1,
    log: [...(pkg.log || []), { id: `u${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: at || new Date().toISOString().slice(0, 10), by: by || '', visitId: visitId || '', note: note || '' }],
  };
}

// What one session is worth, for showing the patient the value left on the card.
export function perSession(pkg) {
  const total = Number(pkg.sessions) || 0;
  if (!total) return 0;
  return round2((Number(pkg.price) || 0) / total);
}

export function valueLeft(pkg) {
  return round2(perSession(pkg) * remaining(pkg));
}

export function packageTotals(list, today) {
  return (list || []).reduce((acc, p) => {
    const st = packageState(p, today);
    acc.count += 1;
    acc[st] = (acc[st] || 0) + 1;
    acc.sold = round2(acc.sold + (Number(p.price) || 0));
    acc.left += remaining(p);
    acc.valueLeft = round2(acc.valueLeft + valueLeft(p));
    return acc;
  }, { count: 0, active: 0, used: 0, expired: 0, sold: 0, left: 0, valueLeft: 0 });
}
