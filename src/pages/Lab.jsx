import { useState } from 'react';
import { useData, save, log, can } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Empty, Field } from '../ui.jsx';
import { today, uid, waLink, invoiceTotals } from '../util.js';
import { LAB_TESTS, testById, rangeFor, flagOf, fmtRange } from '../labdata.js';
import { labLines, billFor, changeFor, BILL_MODES } from '../charges.js';
import { nextInvoiceNo } from './InvoiceModal.jsx';
import { ReceiptPrint } from './Print.jsx';

const FLAG_LABEL = { normal: 'Normal', low: 'Low', high: 'High', nochild: 'No auto-flag (child)' };

export function OrderModal({ onClose, onBilled, patientId }) {
  const d = useData(); const { t, lang, pick, money } = useT();
  const [q, setQ] = useState(''); const [pid, setPid] = useState(patientId || ''); const [doctorId, setDoctorId] = useState(d.doctors[0].id); const [tests, setTests] = useState([]); const [note, setNote] = useState(''); const [err, setErr] = useState('');
  const [mode, setMode] = useState('bill'); const [method, setMethod] = useState('cash'); const [received, setReceived] = useState('');
  const billing = can('billing.edit');
  const matches = q.length > 1 ? d.patients.filter((p) => !p.deleted && (p.name.toLowerCase().includes(q.toLowerCase()) || p.fileNo.toLowerCase().includes(q.toLowerCase()))).slice(0, 5) : [];
  const chosen = d.patients.find((p) => p.id === pid);
  const toggle = (id) => setTests(tests.includes(id) ? tests.filter((x) => x !== id) : [...tests, id]);
  const lines = billing && mode !== 'none' ? labLines({ testIds: tests, lang }) : [];
  const tot = invoiceTotals({ items: lines, discount: 0, payments: [] });
  const paid = mode === 'now' ? Math.max(0, Number(received === '' ? tot.total : received) || 0) : 0;
  const submit = async () => {
    if (!pid) return setErr(t('Choose a patient first.')); if (!tests.length) return setErr(t('Pick at least one test.'));
    if (mode === 'now' && paid > tot.total + 0.009) return setErr(t('The amount received is more than the total.'));
    const orderId = uid('lo');
    let inv = null;
    if (lines.length) {
      inv = { id: uid('i'), no: nextInvoiceNo(d.invoices), date: today(), ...billFor({ source: 'lab', patientId: pid, items: lines, doctorId, mode, method, received: paid, ref: orderId, today: today(), uid }) };
      await save('invoices', inv);
      log('lab order billed', 'invoice', `${inv.no} ${chosen.name}`);
    }
    await save('labOrders', { id: orderId, patientId: pid, doctorId, tests, date: today(), status: 'ordered', note, results: {}, invoiceId: inv ? inv.id : undefined });
    log('lab order created', 'lab', `${chosen.name}: ${tests.length} tests`);
    if (inv && onBilled) onBilled({ invoice: inv, patient: chosen });
    onClose();
  };
  return (
    <Modal title={t('New lab order')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Create order')}</button></>}>
      {chosen ? <div className="summary"><b>{chosen.name}</b> · {chosen.fileNo} {!patientId && <button className="btn sm" onClick={() => { setPid(''); setQ(''); }}>{t('Change')}</button>}</div> : (
        <><input className="search" placeholder={t('Search patient by name or file number')} value={q} onChange={(e) => setQ(e.target.value)} />
          {matches.length > 0 && <ul className="pick-list">{matches.map((p) => <li key={p.id} onClick={() => setPid(p.id)}><b>{p.name}</b> <span className="muted">{p.fileNo}</span></li>)}</ul>}</>
      )}
      <Field label={t('Ordering doctor')}><select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}</select></Field>
      <h4>{t('Tests')}</h4>
      <div className="chips">{LAB_TESTS.map((x) => <button key={x.id} className={`chip ${tests.includes(x.id) ? 'on' : ''}`} onClick={() => toggle(x.id)}>{lang === 'ar' ? x.ar : x.en}</button>)}</div>
      {tests.length > 0 && <ul className="hist">{tests.map((id) => { const x = testById(id); return <li key={id}>{lang === 'ar' ? x.ar : x.en} <b>{money(x.price)}</b></li>; })}</ul>}
      <Field label={t('Note (optional)')}><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {billing ? (
        <>
          <Field label={t('Billing')}>
            <div className="chips">{BILL_MODES.map((m) => <button key={m} className={`chip ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)}>{t({ bill: 'Add to bill (unpaid)', now: 'Collect now', none: 'No bill' }[m])}</button>)}</div>
          </Field>
          {mode !== 'none' && tests.length > 0 && (
            <>
              <div className="charge-sum">
                <div><span>{t('Subtotal')}</span><b>{money(tot.sub)}</b></div>
                <div><span>{t('VAT 14%')}</span><b>{money(tot.vat)}</b></div>
                <div className="big"><span>{t('Total')}</span><b>{money(tot.total)}</b></div>
              </div>
              {mode === 'now' && (
                <>
                  <Field label={t('Payment method')}><div className="chips">{['cash', 'card', 'wallet'].map((m) => <button key={m} className={`chip ${method === m ? 'on' : ''}`} onClick={() => setMethod(m)}>{t({ cash: 'Cash', card: 'Card', wallet: 'Wallet' }[m])}</button>)}</div></Field>
                  <div className="form-grid">
                    <Field label={t('Amount received')}><input type="number" min="0" value={received === '' ? tot.total : received} onChange={(e) => setReceived(e.target.value)} dir="ltr" /></Field>
                    <Field label={t('Change')}><input value={money(changeFor(paid, tot.total))} readOnly dir="ltr" /></Field>
                  </div>
                </>
              )}
              <p className="tiny muted">{t('The tests go on an invoice at the prices above, and it shows in Accounts like any other.')}</p>
            </>
          )}
        </>
      ) : <p className="tiny muted">{t('Your role cannot record charges.')}</p>}
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export function ResultModal({ order, onClose, readOnly }) {
  const d = useData(); const { t, lang, pick, date } = useT();
  const p = d.patients.find((x) => x.id === order.patientId); const [vals, setVals] = useState({ ...order.results });
  const doctor = d.doctors.find((x) => x.id === order.doctorId);
  const allIn = order.tests.every((id) => vals[id] !== undefined && vals[id] !== '' && !Number.isNaN(Number(vals[id])));
  const store = async () => { await save('labOrders', { ...order, results: vals, status: 'resulted', resultedAt: today() }); log('lab results entered', 'lab', p?.name); onClose(); };
  const text = () => [`${d.settings.clinic[lang === 'ar' ? 'nameAr' : 'name']}`, `${t('Lab results')} · ${p?.name} · ${date(order.date)}`, ...order.tests.map((id) => { const x = testById(id); const f = flagOf(x, vals[id], p); return `${lang === 'ar' ? x.ar : x.en}: ${vals[id] ?? '-'} ${x.unit}${f && f !== 'normal' && f !== 'nochild' ? ` (${t(FLAG_LABEL[f])})` : ''}`; }), t('Please review these results with your doctor.')].join('\n');
  return (
    <Modal wide title={`${t('Lab results')} · ${p?.name}`} onClose={onClose} foot={<>
      {order.status === 'resulted' && <a className="btn" href={waLink(p?.phone, text())} target="_blank" rel="noreferrer"><Icon name="send" size={14} /> {t('Send on WhatsApp')}</a>}
      <button className="btn" onClick={onClose}>{t('Close')}</button>
      {!readOnly && <button className="btn primary" disabled={!allIn} onClick={store}>{t('Save results')}</button>}</>}>
      <p className="muted">{date(order.date)} · {pick(doctor || {}, 'name')} {order.note ? `· ${order.note}` : ''}</p>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>{t('Test')}</th><th>{t('Result')}</th><th>{t('Reference (adult)')}</th><th>{t('Flag')}</th></tr></thead><tbody>
        {order.tests.map((id) => { const x = testById(id); const f = flagOf(x, vals[id], p); return (
          <tr key={id}><td><b>{lang === 'ar' ? x.ar : x.en}</b></td>
            <td>{readOnly ? <b>{vals[id]} {x.unit}</b> : <span className="row-gap"><input style={{ width: 90 }} dir="ltr" inputMode="decimal" value={vals[id] ?? ''} onChange={(e) => setVals({ ...vals, [id]: e.target.value })} /> {x.unit}</span>}</td>
            <td className="mono">{fmtRange(rangeFor(x, p))} {x.unit}</td>
            <td>{f ? <Badge status={f === 'nochild' ? 'collected' : f} label={t(FLAG_LABEL[f])} /> : ''}</td></tr>); })}
      </tbody></table></div>
      <p className="tiny muted">{t('Reference ranges are typical adult values for the demo flag only. Your lab’s own ranges apply, and children get no automatic flag. A doctor interprets every result.')}</p>
    </Modal>
  );
}

export default function Lab() {
  const d = useData(); const { t, lang, pick, date } = useT(); const edit = can('clinical.edit');
  const [filter, setFilter] = useState('all'); const [neu, setNeu] = useState(false); const [open, setOpen] = useState(null); const [receipt, setReceipt] = useState(null);
  const orders = [...(d.labOrders || [])].filter((o) => !o.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const shown = orders.filter((o) => filter === 'all' || o.status === filter);
  const count = (s) => orders.filter((o) => o.status === s).length;
  const abnormal = (o) => o.status === 'resulted' && o.tests.some((id) => { const f = flagOf(testById(id), o.results[id], d.patients.find((p) => p.id === o.patientId)); return f === 'low' || f === 'high'; });
  const pname = (id) => d.patients.find((p) => p.id === id)?.name || '-';
  const dash = (n) => (lang === 'ar' ? n.toLocaleString('ar-EG') : n);
  const FILT = [['all', 'All'], ['ordered', 'Ordered'], ['collected', 'Sample collected'], ['resulted', 'Resulted']];
  const mark = async (o) => { await save('labOrders', { ...o, status: 'collected', collectedAt: today() }); log('lab sample collected', 'lab', pname(o.patientId)); };
  return (
    <>
      <div className="topbar"><div><h1>{t('Lab')}</h1><p className="muted">{t('Orders, results and flags for the clinic’s own tests.')}</p></div>
        {edit && <button className="btn primary" onClick={() => setNeu(true)}><Icon name="plus" size={16} /> {t('New lab order')}</button>}</div>
      <div className="stats">
        <div className="stat"><span className="k">{t('Waiting for sample')}</span><b>{dash(count('ordered'))}</b><small>{t('ordered, not collected')}</small></div>
        <div className="stat"><span className="k">{t('Waiting for results')}</span><b>{dash(count('collected'))}</b><small>{t('sample collected')}</small></div>
        <div className="stat"><span className="k">{t('Flagged results')}</span><b className={orders.filter(abnormal).length ? 'neg' : ''}>{dash(orders.filter(abnormal).length)}</b><small>{t('outside the adult reference range')}</small></div>
      </div>
      <section className="card">
        <div className="chips" style={{ marginBottom: 10 }}>{FILT.map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{t(l)}</button>)}</div>
        {shown.length === 0 ? <Empty>{t('No lab orders here.')}</Empty> : (
          <div className="scroll-x"><table className="tbl stack"><thead><tr><th>{t('Date')}</th><th>{t('Patient')}</th><th>{t('Tests')}</th><th>{t('Status')}</th><th /></tr></thead><tbody>
            {shown.map((o) => (
              <tr key={o.id}><td data-label={t('Date')} style={{ whiteSpace: 'nowrap' }}>{date(o.date)}</td><td data-label={t('Patient')}><b>{pname(o.patientId)}</b><small className="sub">{pick(d.doctors.find((x) => x.id === o.doctorId) || {}, 'name')}</small></td>
                <td data-label={t('Tests')}>{o.tests.map((id) => (lang === 'ar' ? testById(id).ar : testById(id).en)).join('، ')}</td>
                <td data-label={t('Status')}><Badge status={o.status} label={t({ ordered: 'Ordered', collected: 'Sample collected', resulted: 'Resulted' }[o.status])} />{abnormal(o) && <> <Badge status="high" label={t('Flagged')} /></>}{o.invoiceId && (d.invoices.find((i) => i.id === o.invoiceId)?.no || null) && <span className="tag">{d.invoices.find((i) => i.id === o.invoiceId).no}</span>}</td>
                <td className="actions" data-label="">
                  {o.status === 'ordered' && edit && <button className="btn sm" onClick={() => mark(o)}>{t('Sample collected')}</button>}
                  {o.status !== 'resulted' && edit && <button className="btn sm primary" onClick={() => setOpen({ o, ro: false })}>{t('Enter results')}</button>}
                  {o.status === 'resulted' && <button className="btn sm" onClick={() => setOpen({ o, ro: true })}>{t('View')}</button>}</td></tr>))}
          </tbody></table></div>
        )}
      </section>
      <div className="infobox">{t('Honest note: this tracks orders and results typed in by staff. It is not connected to a lab analyzer or an outside lab, and the flags use typical adult ranges. An order can put its tests on an invoice at the catalogue price.')}</div>
      {neu && <OrderModal onClose={() => setNeu(false)} onBilled={setReceipt} />}
      {open && <ResultModal order={open.o} readOnly={open.ro} onClose={() => setOpen(null)} />}
      {receipt && (
        <Modal title={t('Receipt')} onClose={() => setReceipt(null)} wide foot={<><button className="btn" onClick={() => setReceipt(null)}>{t('Close')}</button><button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button></>}>
          <ReceiptPrint invoice={receipt.invoice} patient={receipt.patient} clinic={d.settings.clinic} doctor={d.doctors.find((x) => x.id === receipt.invoice.doctorId)} />
        </Modal>
      )}
    </>
  );
}
