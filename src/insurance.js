// Insurance payers, the split between what the insurer covers and what the patient pays, and claims.
// Nothing here talks to an insurer: a claim is a record the clinic keeps and prints or sends itself.
import { invoiceTotals } from './util.js';

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// payer: { id, name, nameAr, coverage (0-100), note }
export function split(total, payer) {
  const t = round2(total);
  const cov = payer ? Math.min(100, Math.max(0, Number(payer.coverage) || 0)) : 0;
  const insurer = round2((t * cov) / 100);
  const patient = round2(t - insurer);
  return { total: t, coverage: cov, insurer, patient };
}

export const CLAIM_STATUS = ['draft', 'submitted', 'approved', 'rejected', 'paid'];
export const CLAIM_LABEL = { draft: 'Not sent yet', submitted: 'Sent to the insurer', approved: 'Approved', rejected: 'Rejected', paid: 'Paid by the insurer' };

// A claim lives on the invoice it belongs to: one claim per invoice.
export const claimOf = (invoice) => invoice.claim || null;

export function claimSummary(invoice, payer) {
  const tot = invoiceTotals(invoice);
  const s = split(tot.total, payer);
  const c = claimOf(invoice) || {};
  const approved = round2(c.approved != null ? c.approved : c.status === 'approved' || c.status === 'paid' ? s.insurer : 0);
  return {
    ...s,
    status: c.status || (payer ? 'draft' : null),
    approved: c.status === 'approved' || c.status === 'paid' ? approved : 0,
    rejected: c.status === 'rejected' ? s.insurer : 0,
    reason: c.reason || '',
    ref: c.ref || '',
    at: c.at || null,
  };
}

export function claimTotals(rows) {
  return rows.reduce((acc, r) => ({
    count: acc.count + 1,
    claimed: round2(acc.claimed + (r.status && r.status !== 'draft' ? r.insurer : 0)),
    approved: round2(acc.approved + r.approved),
    rejected: round2(acc.rejected + r.rejected),
    patientShare: round2(acc.patientShare + r.patient),
  }), { count: 0, claimed: 0, approved: 0, rejected: 0, patientShare: 0 });
}

export const statusOk = (s) => CLAIM_STATUS.includes(s);
