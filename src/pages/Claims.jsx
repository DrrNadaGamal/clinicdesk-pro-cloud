import { useState } from 'react';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Field, Empty, Icon } from '../ui.jsx';
import { invoiceTotals, inBranch } from '../util.js';
import { CLAIM_STATUS, CLAIM_LABEL, claimSummary, claimTotals } from '../insurance.js';

// A claim is what the clinic records about one invoice it will send to an insurer.
// Nothing is transmitted to the insurer: the sheet is printed or saved as PDF and sent by hand.
function ClaimSheet({ inv, patient, payer, clinic, s }) {
  const { t, money, date, pick } = useT();
  return (
    <div className="print-area sheet">
      <div className="card-h">
        <div>
          <h2>{pick(clinic, 'name')}</h2>
          <p className="muted">{pick(clinic, 'address')} · {clinic.phone}</p>
        </div>
        <div style={{ textAlign: 'end' }}>
          <h3>{t('Claim sheet')}</h3>
          <p className="mono">{inv.no}</p>
        </div>
      </div>
      <table className="tbl">
        <tbody>
          <tr><th>{t('Patient')}</th><td>{patient?.name || '-'}</td><th>{t('Date')}</th><td>{date(inv.date)}</td></tr>
          <tr><th>{t('Payer')}</th><td>{pick(payer, 'name')}</td><th>{t('Coverage %')}</th><td>{s.coverage}%</td></tr>
          <tr><th>{t('Total')}</th><td className="mono">{money(s.total)}</td><th>{t('Insurer reference')}</th><td className="mono">{s.ref || '-'}</td></tr>
          <tr><th>{t('Insurer share')}</th><td className="mono">{money(s.insurer)}</td><th>{t('Patient share')}</th><td className="mono">{money(s.patient)}</td></tr>
          <tr><th>{t('Claim status')}</th><td>{t(CLAIM_LABEL[s.status] || CLAIM_LABEL.draft)}</td><th>{t('Approved amount')}</th><td className="mono">{money(s.approved)}</td></tr>
        </tbody>
      </table>
      {s.reason && <p><b>{t('Rejection reason')}:</b> {s.reason}</p>}
      <p className="tiny muted">{t('This sheet is prepared by the clinic. Sending it to the insurer is done by hand.')}</p>
    </div>
  );
}

export default function Claims() {
  const d = useData(); const { t, money, date, pick } = useT();
  const edit = can('billing.edit');
  const payers = d.settings?.payers || [];
  const payerOf = (id) => payers.find((p) => p.id === id);
  const [flt, setFlt] = useState('all');
  const [open, setOpen] = useState(null);
  const [reason, setReason] = useState({});
  const all = d.invoices.filter((i) => !i.deleted && i.payerId && inBranch(i, d.branch))
    .map((i) => ({ inv: i, payer: payerOf(i.payerId), ...claimSummary(i, payerOf(i.payerId)) }))
    .filter((r) => r.payer)
    .sort((a, b) => b.inv.date.localeCompare(a.inv.date) || b.inv.no.localeCompare(a.inv.no));
  const rows = all.filter((r) => flt === 'all' || r.status === flt);
  const tot = claimTotals(rows);
  const pname = (id) => d.patients.find((p) => p.id === id)?.name || '-';
  const setClaim = async (inv, patch) => {
    await save('invoices', { ...inv, claim: { ...(inv.claim || {}), ...patch, at: new Date().toISOString() } });
    log('claim updated', 'invoice', inv.no);
  };
  const tiles = [
    [t('Claims'), tot.count, ''],
    [t('Total claimed'), money(tot.claimed), ''],
    [t('Total approved'), money(tot.approved), 'ok'],
    [t('Total rejected'), money(tot.rejected), tot.rejected > 0 ? 'warn' : ''],
    [t('Patient share'), money(tot.patientShare), ''],
  ];
  return (
    <>
      <div className="topbar"><div><h1>{t('Claims')}</h1><p className="muted">{t('Claims are records the clinic keeps. Nothing is sent to the insurer automatically.')}</p></div>
        <select value={flt} onChange={(e) => setFlt(e.target.value)}>
          <option value="all">{t('All claims')}</option>
          {CLAIM_STATUS.map((s) => <option key={s} value={s}>{t(CLAIM_LABEL[s])}</option>)}
        </select>
      </div>
      <div className="stats">{tiles.map(([l, v]) => <div key={l} className="stat"><span className="k">{l}</span><b>{v}</b></div>)}</div>
      <section className="card">
        {!all.length ? <Empty><p className="muted">{t('Nothing to claim yet. Give a patient an insurance payer on their invoice, then the claim shows up here.')}</p></Empty> : (
          <table className="tbl">
            <thead><tr><th>{t('Invoice')}</th><th>{t('Patient')}</th><th>{t('Payer')}</th><th>{t('Date')}</th><th className="num">{t('Total')}</th><th className="num">{t('Insurer share')}</th><th className="num">{t('Patient share')}</th><th>{t('Claim status')}</th><th /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.inv.id}>
                <td className="mono">{r.inv.no}</td>
                <td>{pname(r.inv.patientId)}</td>
                <td>{pick(r.payer, 'name')}<small className="sub">{r.coverage}%</small></td>
                <td>{date(r.inv.date)}</td>
                <td className="num">{money(r.total)}</td>
                <td className="num">{money(r.insurer)}</td>
                <td className="num">{money(r.patient)}</td>
                <td>
                  {edit ? <select value={r.status} onChange={(e) => setClaim(r.inv, { status: e.target.value, approved: ['approved', 'paid'].includes(e.target.value) ? r.insurer : 0 })}>
                    {CLAIM_STATUS.map((s) => <option key={s} value={s}>{t(CLAIM_LABEL[s])}</option>)}
                  </select> : t(CLAIM_LABEL[r.status])}
                  {r.status === 'rejected' && edit && <input placeholder={t('Rejection reason')} defaultValue={r.reason} onChange={(e) => setReason({ ...reason, [r.inv.id]: e.target.value })} onBlur={(e) => setClaim(r.inv, { reason: e.target.value })} />}
                </td>
                <td className="actions"><button className="btn sm" onClick={() => setOpen(r)}><Icon name="print" size={14} /> {t('Claim sheet')}</button></td>
              </tr>))}</tbody>
          </table>
        )}
      </section>
      {open && (
        <Modal title={`${t('Claim sheet')} · ${open.inv.no}`} onClose={() => setOpen(null)} wide
          foot={<><button className="btn" onClick={() => setOpen(null)}>{t('Back')}</button><button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button></>}>
          <ClaimSheet inv={open.inv} patient={d.patients.find((p) => p.id === open.inv.patientId)} payer={open.payer} clinic={d.settings.clinic} s={open} />
          {edit && (
            <div className="form-grid" style={{ marginTop: 12 }}>
              <Field label={t('Insurer reference')}><input defaultValue={open.ref} onBlur={async (e) => { await setClaim(open.inv, { ref: e.target.value }); setOpen({ ...open, ref: e.target.value }); }} /></Field>
              <Field label={t('Approved amount')}><input type="number" min="0" defaultValue={open.approved || ''} onBlur={async (e) => { const v = Number(e.target.value) || 0; await setClaim(open.inv, { approved: v }); setOpen({ ...open, approved: v }); }} /></Field>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
