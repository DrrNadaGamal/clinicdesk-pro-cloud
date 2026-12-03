// Monthly staff report maths. Commission base = money actually collected in the month on invoices that belong to the doctor's
// appointments, with VAT taken out in proportion (VAT is the clinic's tax, not income to share).
import { invoiceTotals, monthKey, timeToMin } from './util.js';

export function monthReport(d, month) {
  const apptById = new Map((d.appointments || []).map((a) => [a.id, a]));
  const rows = d.doctors.map((doc) => ({ doc, completed: 0, noShow: 0, cancelled: 0, gross: 0, net: 0 }));
  const byDoc = new Map(rows.map((r) => [r.doc.id, r]));
  for (const a of d.appointments || []) {
    if (a.deleted || monthKey(a.date) !== month) continue; const r = byDoc.get(a.doctorId); if (!r) continue;
    if (a.status === 'completed') r.completed++; else if (a.status === 'no_show') r.noShow++; else if (a.status === 'cancelled') r.cancelled++;
  }
  let unassigned = 0;
  for (const inv of d.invoices || []) {
    if (inv.deleted) continue; const tot = invoiceTotals(inv); if (!tot.total) continue; const keep = (tot.sub - tot.disc) / tot.total;
    const a = apptById.get(inv.apptId); const r = a && byDoc.get(a.doctorId);
    for (const p of inv.payments || []) {
      if (monthKey(p.date) !== month) continue; const amt = Number(p.amount) || 0;
      if (r) { r.gross += amt; r.net += amt * keep; } else unassigned += amt;
    }
  }
  for (const r of rows) { r.net = Math.round(r.net); r.gross = Math.round(r.gross); r.rate = Number(r.doc.commission) || 0; r.fixed = Number(r.doc.fixed) || 0; r.commission = Math.round((r.net * r.rate) / 100); r.payable = r.commission + r.fixed; }
  return { rows, unassigned: Math.round(unassigned), totals: { net: rows.reduce((s, r) => s + r.net, 0), commission: rows.reduce((s, r) => s + r.commission, 0), payable: rows.reduce((s, r) => s + r.payable, 0) } };
}

// future live appointments that would fall outside new working days/hours or inside a leave range
export function conflicts(d, doctorId, next, from) {
  const days = next.days; const s = timeToMin(next.start), e = timeToMin(next.end);
  return (d.appointments || []).filter((a) => !a.deleted && a.doctorId === doctorId && a.date >= from && a.status !== 'cancelled' && a.status !== 'declined' && a.status !== 'completed' && a.status !== 'no_show').filter((a) => {
    const dow = new Date(a.date + 'T12:00:00').getDay(); const t = timeToMin(a.time);
    const off = (next.off || []).some((o) => a.date >= o.from && a.date <= o.to);
    return off || !days.includes(dow) || t < s || t >= e;
  });
}
