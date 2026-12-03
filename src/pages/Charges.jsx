import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Field, Empty } from '../ui.jsx';
import { invoiceTotals, today, uid } from '../util.js';
import { catalog, chargeItems, chargeErrors, changeFor, KINDS } from '../charges.js';
import { nextInvoiceNo } from './InvoiceModal.jsx';
import { ReceiptPrint } from './Print.jsx';

const KIND_LABEL = { service: 'Clinic service', lab: 'Lab test', procedure: 'Procedure' };
const METHODS = ['cash', 'card', 'wallet'];
const METHOD_LABEL = { cash: 'Cash', card: 'Card', wallet: 'Wallet' };

export default function Charges() {
  const d = useData(); const { t, money, lang, pick, date } = useT();
  const { search } = useLocation();
  const [pid, setPid] = useState(() => new URLSearchParams(search).get('p') || '');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('service'); const [itemId, setItemId] = useState('');
  const [qty, setQty] = useState(1); const [price, setPrice] = useState('');
  const [doctorId, setDoctorId] = useState(''); const [fee, setFee] = useState('');
  const [method, setMethod] = useState('cash'); const [received, setReceived] = useState('');
  const [errs, setErrs] = useState([]); const [receipt, setReceipt] = useState(null);

  const edit = can('billing.edit');
  const patient = d.patients.find((p) => p.id === pid);
  const items = catalog(kind, lang);
  const item = items.find((x) => x.id === itemId) || null;
  const doctor = d.doctors.find((x) => x.id === doctorId) || null;
  const matches = q.length > 1
    ? d.patients.filter((p) => !p.deleted && (p.name.toLowerCase().includes(q.toLowerCase())
      || p.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '@@')
      || p.fileNo.toLowerCase().includes(q.toLowerCase()))).slice(0, 5)
    : [];
  const unitPrice = price === '' ? (item?.price ?? 0) : price;
  const lines = chargeItems({ name: item?.name, qty, price: unitPrice, fee, feeName: t("Doctor's fee") });
  const tot = invoiceTotals({ items: lines, discount: 0, payments: [] });
  const receivedShown = received === '' ? tot.total : received;
  const paid = Number(receivedShown) || 0;
  const change = changeFor(paid, tot.total);

  const pickKind = (k) => { setKind(k); setItemId(''); setPrice(''); setErrs([]); };
  const pickItem = (id) => { setItemId(id); setPrice(''); setErrs([]); };
  const pickDoctor = (id) => {
    setDoctorId(id);
    const doc = d.doctors.find((x) => x.id === id);
    setFee(doc ? String(doc.fee) : '');
  };

  const submit = async () => {
    const e = chargeErrors({ patientId: pid, name: item?.name, qty, price: unitPrice, received: paid, total: tot.total });
    if (e.length) return setErrs(e);
    const inv = {
      id: uid('i'), no: nextInvoiceNo(d.invoices), patientId: pid, date: today(),
      items: lines, discount: 0, payments: [{ id: uid('y'), date: today(), amount: paid, method }],
      plan: null, source: 'charge', doctorId: doctorId || undefined,
    };
    await save('invoices', inv);
    if (kind === 'lab') await save('labOrders', { id: uid('lo'), patientId: pid, doctorId: doctorId || d.doctors[0].id, tests: [itemId], date: today(), status: 'ordered', note: '', results: {}, invoiceId: inv.id });
    log('charge collected', 'invoice', `${inv.no} ${paid}`);
    setReceipt({ invoice: inv, patient });
    setItemId(''); setPrice(''); setQty(1); setReceived(''); setErrs([]);
  };

  const todayCharges = d.invoices.filter((i) => !i.deleted && i.source === 'charge' && i.date === today()).sort((a, b) => String(b.no).localeCompare(String(a.no)));
  const todayTotal = todayCharges.reduce((s, i) => s + invoiceTotals(i).paid, 0);

  return (
    <>
      <div className="topbar">
        <div><h1>{t('Charges')}</h1><p className="muted">{t('Record a visit, a test or a procedure and collect the fee in one step.')}</p></div>
      </div>
      <div className="grid2">
        <section className="card">
          <div className="card-h"><h2>{t('New charge')}</h2></div>

          {patient ? (
            <div className="summary"><b>{patient.name}</b> · {patient.fileNo} · <span dir="ltr">{patient.phone}</span>
              <button className="btn sm" onClick={() => { setPid(''); setQ(''); }}>{t('Change')}</button></div>
          ) : (
            <>
              <Field label={t('Patient')}>
                <input className="search" placeholder={t('Search patient by name, phone or file number')} value={q} onChange={(e) => setQ(e.target.value)} />
              </Field>
              {matches.length > 0 && <ul className="pick-list">{matches.map((p) => <li key={p.id} onClick={() => { setPid(p.id); setQ(''); }}><b>{p.name}</b> <span className="muted">{p.fileNo} · <span dir="ltr">{p.phone}</span></span></li>)}</ul>}
            </>
          )}

          <Field label={t('Charge type')}>
            <div className="chips">{KINDS.map((k) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => pickKind(k)}>{t(KIND_LABEL[k])}</button>)}</div>
          </Field>

          <div className="form-grid">
            <Field label={t('Item')} span>
              <select value={itemId} onChange={(e) => pickItem(e.target.value)}>
                <option value="">{t('Choose an item')}</option>
                {items.map((x) => <option key={x.id} value={x.id}>{x.name} — {money(x.price)}</option>)}
              </select>
            </Field>
            <Field label={t('Price')}><input type="number" min="0" value={price === '' ? (item?.price ?? '') : price} onChange={(e) => setPrice(e.target.value)} dir="ltr" /></Field>
            <Field label={t('Quantity')}><input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} dir="ltr" /></Field>
            <Field label={t('Doctor (optional)')}>
              <select value={doctorId} onChange={(e) => pickDoctor(e.target.value)}>
                <option value="">{t('No doctor')}</option>
                {d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}
              </select>
            </Field>
            <Field label={t("Doctor's fee")}><input type="number" min="0" value={fee} onChange={(e) => setFee(e.target.value)} dir="ltr" /></Field>
          </div>

          <Field label={t('Payment method')}>
            <div className="chips">{METHODS.map((m) => <button key={m} className={`chip ${method === m ? 'on' : ''}`} onClick={() => setMethod(m)}>{t(METHOD_LABEL[m])}</button>)}</div>
          </Field>

          <div className="form-grid">
            <Field label={t('Amount received')}><input type="number" min="0" value={receivedShown} onChange={(e) => setReceived(e.target.value)} dir="ltr" /></Field>
            <Field label={t('Change')}><input value={money(change)} readOnly dir="ltr" /></Field>
          </div>

          <div className="charge-sum">
            <div><span>{t('Subtotal')}</span><b>{money(tot.sub)}</b></div>
            <div><span>{t('VAT 14%')}</span><b>{money(tot.vat)}</b></div>
            <div className="big"><span>{t('Total')}</span><b>{money(tot.total)}</b></div>
          </div>

          {errs.length > 0 && <p className="err">{errs.map((k) => t(k)).join(' · ')}</p>}
          <button className="btn primary block" disabled={!edit} onClick={submit}><Icon name="check" size={16} /> {t('Record and collect')}</button>
          {!edit && <p className="muted small">{t('Your role cannot record charges.')}</p>}
        </section>

        <div className="stack">
          <section className="card">
            <div className="card-h"><h2>{t('Collected today')}</h2><b>{money(todayTotal)}</b></div>
            {todayCharges.length === 0 ? <Empty>{t('No charges collected today.')}</Empty> : (
              <table className="tbl hover stack"><tbody>{todayCharges.map((i) => {
                const p = d.patients.find((x) => x.id === i.patientId);
                const tt = invoiceTotals(i); const m = i.payments?.[0]?.method || 'cash';
                return (
                  <tr key={i.id} onClick={() => setReceipt({ invoice: i, patient: p })}>
                    <td className="mono" data-label={t('Invoice')}>{i.no}</td>
                    <td data-label={t('Patient')}>{p?.name || '-'}</td>
                    <td className="muted small" data-label={t('Item')}>{i.items.map((x) => x.desc).join(' + ')}</td>
                    <td data-label={t('Payment method')}>{t(METHOD_LABEL[m] || m)}</td>
                    <td data-label={t('Paid')}><b>{money(tt.paid)}</b></td>
                  </tr>
                );
              })}</tbody></table>
            )}
            <p className="muted small">{t('Every charge here is an invoice in Accounts, so it shows up in the daily close and the profit report without extra work.')}</p>
          </section>
        </div>
      </div>

      {receipt && (
        <Modal title={t('Receipt')} onClose={() => setReceipt(null)} wide foot={<><button className="btn" onClick={() => setReceipt(null)}>{t('Close')}</button><button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button></>}>
          <ReceiptPrint invoice={receipt.invoice} patient={receipt.patient} clinic={d.settings.clinic} doctor={d.doctors.find((x) => x.id === receipt.invoice.doctorId)} />
        </Modal>
      )}
    </>
  );
}
