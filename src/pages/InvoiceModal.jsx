import { useState } from 'react';
import { useData, save, softDelete, can, log, activeBranch } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Field } from '../ui.jsx';
import { InvoicePrint } from './Print.jsx';
import { invoiceTotals, makePlan, uid, today } from '../util.js';
import { SERVICES } from '../seed.js';
import { split } from '../insurance.js';

let counter = 0;
export function nextInvoiceNo(list) {
  const n = Math.max(1000, ...list.map((i) => Number(String(i.no).replace(/\D/g, '')) || 0));
  return 'INV-' + (n + 1 + counter++);
}

export default function InvoiceModal({ invoiceId, patientId, onClose }) {
  const d = useData(); const { t, date, money, lang, pick } = useT();
  const existing = d.invoices.find((i) => i.id === invoiceId);
  const [draft, setDraft] = useState(() => existing || { id: uid('i'), no: nextInvoiceNo(d.invoices), patientId: patientId || '', date: today(), items: [{ desc: SERVICES.consult.en, qty: 1, price: 300 }], discount: 0, payments: [], plan: null, payerId: '', branchId: activeBranch(), isNew: true });
  const inv = existing || draft; const edit = can('billing.edit');
  const patient = d.patients.find((p) => p.id === inv.patientId); const tot = invoiceTotals(inv);
  const payer = (d.settings?.payers || []).find((p) => p.id === inv.payerId) || null;
  const [pay, setPay] = useState({ amount: '', method: 'cash' }); const [plan, setPlan] = useState({ n: 3, start: today() });
  const [err, setErr] = useState('');
  const persist = async (next) => { const { isNew, ...rec } = next; if (!existing) setDraft({ ...next, isNew: false }); await save('invoices', rec); };

  const addPayment = async (amount, extra = {}) => {
    const amt = Math.round(Number(amount) * 100) / 100;
    if (!(amt > 0)) return setErr(t('Enter an amount above zero.'));
    if (amt > tot.due + 0.009) return setErr(t('That is more than the balance due.'));
    setErr('');
    await persist({ ...inv, payments: [...inv.payments, { id: uid('y'), date: today(), amount: amt, method: pay.method, ...extra }] });
    log('payment recorded', 'invoice', `${inv.no} ${amt}`); setPay({ ...pay, amount: '' });
  };
  const createPlan = async () => {
    if (tot.due <= 0) return;
    await persist({ ...inv, plan: { installments: makePlan(tot.due, Number(plan.n), plan.start, uid) } });
    log('installment plan created', 'invoice', `${inv.no} x${plan.n}`);
  };
  const payInstallment = async (ins) => {
    const amt = Math.min(ins.amount, tot.due); const pid = uid('y');
    await persist({ ...inv, payments: [...inv.payments, { id: pid, date: today(), amount: amt, method: pay.method, installmentId: ins.id }], plan: { installments: inv.plan.installments.map((x) => (x.id === ins.id ? { ...x, paidAt: today() } : x)) } });
    log('installment paid', 'invoice', `${inv.no} ${amt}`);
  };
  const setItem = (i, k, v) => setDraftOrSave({ ...inv, items: inv.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const setDraftOrSave = (n) => (existing ? persist(n) : setDraft(n));
  const [printing, setPrinting] = useState(false);

  if (printing) return (
    <Modal title={t('Invoice')} onClose={() => setPrinting(false)} wide foot={<><button className="btn" onClick={() => setPrinting(false)}>{t('Back')}</button><button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button></>}>
      <InvoicePrint invoice={inv} patient={patient} clinic={d.settings.clinic} />
    </Modal>
  );
  const today_ = today();
  return (
    <Modal title={`${t('Invoice')} ${inv.no}`} onClose={onClose} wide foot={<>
      {existing && edit && <button className="btn danger-o" onClick={async () => { await softDelete('invoices', existing, existing.no); onClose(); }}><Icon name="trash" size={15} /> {t('Move to recycle bin')}</button>}
      <span className="spacer" />
      {existing && <button className="btn" onClick={() => setPrinting(true)}><Icon name="print" size={16} /> {t('Print')}</button>}
      {!existing && edit && <button className="btn primary" disabled={!inv.patientId || !inv.items.length} onClick={async () => { await persist(draft); log('invoice created', 'invoice', draft.no); onClose(); }}>{t('Create invoice')}</button>}
    </>}>
      <div className="form-grid">
        <Field label={t('Patient')}>
          {existing || patientId ? <input value={patient?.name || ''} disabled /> : (
            <select value={inv.patientId} onChange={(e) => setDraft({ ...draft, patientId: e.target.value })}><option value="">{t('Choose patient')}</option>{d.patients.filter((p) => !p.deleted).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.fileNo})</option>)}</select>
          )}
        </Field>
        <Field label={t('Date')}><input type="date" value={inv.date} disabled={!!existing} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
        <Field label={t('Payer')}><select value={inv.payerId || ''} onChange={(e) => setDraftOrSave({ ...inv, payerId: e.target.value })}><option value="">{t('No insurance')}</option>{(d.settings?.payers || []).map((p) => <option key={p.id} value={p.id}>{pick(p, 'name')} ({p.coverage}%)</option>)}</select></Field>
      </div>
      <table className="tbl inv"><thead><tr><th>{t('Description')}</th><th style={{ width: 70 }}>{t('Qty')}</th><th style={{ width: 110 }}>{t('Price')}</th><th style={{ width: 110 }}>{t('Amount')}</th><th /></tr></thead>
        <tbody>{inv.items.map((i, k) => (
          <tr key={k}>
            <td><input value={i.desc} disabled={!edit || (existing && inv.payments.length > 0)} onChange={(e) => setItem(k, 'desc', e.target.value)} /></td>
            <td><input type="number" min="1" value={i.qty} disabled={!edit || (existing && inv.payments.length > 0)} onChange={(e) => setItem(k, 'qty', e.target.value)} /></td>
            <td><input type="number" min="0" value={i.price} disabled={!edit || (existing && inv.payments.length > 0)} onChange={(e) => setItem(k, 'price', e.target.value)} /></td>
            <td className="num">{money(i.qty * i.price)}</td>
            <td>{!existing && inv.items.length > 1 && <button className="x" onClick={() => setDraft({ ...draft, items: draft.items.filter((_, j) => j !== k) })}><Icon name="x" size={14} /></button>}</td>
          </tr>))}</tbody></table>
      {!existing && edit && (
        <div className="row-gap"><select onChange={(e) => { const s = SERVICES[e.target.value]; if (s) setDraft({ ...draft, items: [...draft.items, { desc: lang === 'ar' ? s.ar : s.en, qty: 1, price: s.price }] }); e.target.value = ''; }}><option value="">+ {t('Add a service')}</option>{Object.entries(SERVICES).map(([k, s]) => <option key={k} value={k}>{lang === 'ar' ? s.ar : s.en} ({s.price})</option>)}</select>
          <Field label={t('Discount')}><input type="number" min="0" value={inv.discount} onChange={(e) => setDraft({ ...draft, discount: e.target.value })} /></Field></div>
      )}
      <div className="totals">
        <div><span>{t('Subtotal')}</span><b>{money(tot.sub)}</b></div>
        {tot.disc > 0 && <div><span>{t('Discount')}</span><b>-{money(tot.disc)}</b></div>}
        <div><span>{t('VAT 14%')}</span><b>{money(tot.vat)}</b></div>
        <div className="big"><span>{t('Total')}</span><b>{money(tot.total)}</b></div>
        <div><span>{t('Paid')}</span><b>{money(tot.paid)}</b></div>
        <div className="big"><span>{t('Balance due')}</span><b>{money(tot.due)}</b> <Badge status={tot.status} /></div>
        {inv.payerId && payer && (() => { const sp = split(tot.total, payer); return (<>
          <div><span>{t('Insurer share')} · {pick(payer, 'name')}</span><b>{money(sp.insurer)}</b></div>
          <div><span>{t('Patient share')}</span><b>{money(sp.patient)}</b></div>
        </>); })()}
      </div>
      {existing && (
        <>
          <h4>{t('Payments')}</h4>
          {inv.payments.length === 0 ? <p className="muted">{t('No payments yet.')}</p> : <ul className="hist">{inv.payments.map((p) => <li key={p.id}><b>{money(p.amount)}</b> · {t(p.method === 'cash' ? 'Cash' : p.method === 'card' ? 'Card' : 'Wallet')} <small>{date(p.date)}</small></li>)}</ul>}
          {edit && tot.due > 0 && (
            <div className="row-gap">
              <Field label={t('Amount')}><input type="number" min="0" value={pay.amount} placeholder={String(tot.due)} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
              <Field label={t('Method')}><select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}><option value="cash">{t('Cash')}</option><option value="card">{t('Card')}</option><option value="wallet">{t('Wallet')}</option></select></Field>
              <button className="btn primary" onClick={() => addPayment(pay.amount || tot.due)}>{t('Record payment')}</button>
            </div>
          )}
          {err && <p className="err">{err}</p>}
          <h4>{t('Installment plan')}</h4>
          {!inv.plan ? (
            edit && tot.due > 0 ? (
              <div className="row-gap">
                <Field label={t('Number of installments')}><select value={plan.n} onChange={(e) => setPlan({ ...plan, n: e.target.value })}>{[2, 3, 4, 6, 9, 12].map((n) => <option key={n}>{n}</option>)}</select></Field>
                <Field label={t('First due date')}><input type="date" value={plan.start} onChange={(e) => setPlan({ ...plan, start: e.target.value })} /></Field>
                <button className="btn" onClick={createPlan}>{t('Split the balance into installments')}</button>
              </div>
            ) : <p className="muted">{t('No installment plan.')}</p>
          ) : (
            <table className="tbl inv"><thead><tr><th>#</th><th>{t('Due date')}</th><th>{t('Amount')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>{inv.plan.installments.map((x, k) => {
                const st = x.paidAt ? 'paid' : x.due < today_ ? 'overdue' : 'due';
                return <tr key={x.id}><td>{k + 1}</td><td>{date(x.due)}</td><td>{money(x.amount)}</td><td><Badge status={st} /></td><td>{!x.paidAt && edit && <button className="btn sm" onClick={() => payInstallment(x)}>{t('Mark as paid')}</button>}</td></tr>;
              })}</tbody></table>
          )}
        </>
      )}
    </Modal>
  );
}
