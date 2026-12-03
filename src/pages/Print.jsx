import { useT } from '../i18n.jsx';
import { Icon, Modal } from '../ui.jsx';
import { ageOf, invoiceTotals } from '../util.js';
import { examSummary } from '../exam.js';
import { icdByCode, icdLabel } from '../icd10.js';

function Letterhead({ clinic, doctor }) {
  const { t, lang, pick } = useT();
  return (
    <header className="lh">
      <div className="lh-mark"><Icon name="plus" size={26} /></div>
      <div className="lh-main">
        <h2>{lang === 'ar' ? clinic.nameAr : clinic.name}</h2>
        <p>{lang === 'ar' ? clinic.taglineAr : clinic.tagline}</p>
      </div>
      {doctor && <div className="lh-doc"><b>{pick(doctor, 'name')}</b><span>{pick(doctor, 'specialty')}</span><span>{t('Room')} {doctor.room}</span></div>}
    </header>
  );
}
function Footer({ clinic }) {
  const { t, lang } = useT();
  return <footer className="lf"><span>{lang === 'ar' ? clinic.addressAr : clinic.address}</span><span>{clinic.phone}</span><span className="tiny">{t('Demo document with synthetic data')}</span></footer>;
}

const rxKey = (v) => JSON.stringify([(v.rx || []).map((r) => [r.name, r.dose, r.freq, r.days]), v.advice || '', v.diagnosis || '']);
export function PrescriptionModal({ visit: live, patient, doctor, clinic, onClose, onIssue }) {
  const { t, date, lang } = useT();
  const kept = live.issued;
  const visit = kept ? { ...live, ...kept } : live;
  const changed = !!kept && rxKey(kept) !== rxKey(live);
  const canIssue = onIssue && (!kept || changed);
  return (
    <Modal title={t('Prescription')} onClose={onClose} wide foot={<><button className="btn" onClick={onClose}>{t('Close')}</button>{canIssue && <button className="btn" onClick={async () => { await onIssue(live); onClose(); }}>{kept ? t('Issue a new copy and keep it') : t('Issue and keep a copy with this visit')}</button>}<button className="btn primary" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print / save as PDF')}</button></>}>
      {kept && <p className="tiny muted no-print">{t('Copy kept with this visit')}: {date(new Date(kept.at).toISOString().slice(0, 10))} · {kept.by}{changed ? ` · ${t('The visit was edited after this copy. Issue a new copy to update it.')}` : ''}</p>}
      <div className="print-area sheet">
        <Letterhead clinic={clinic} doctor={doctor} />
        <div className="rx-meta">
          <div><span>{t('Patient')}</span><b>{patient.name}</b></div>
          <div><span>{t('Age')}</span><b>{ageOf(patient.birth)}</b></div>
          <div><span>{t('File no.')}</span><b>{patient.fileNo}</b></div>
          <div><span>{t('Date')}</span><b>{date(visit.date)}</b></div>
        </div>
        {patient.allergies && <div className="rx-allergy">{t('Allergy')}: {patient.allergies}</div>}
        {visit.diagnosis && <p className="rx-dx"><span>{t('Diagnosis')}</span> {visit.diagnosis}</p>}
        {(visit.icd || []).length > 0 && <p className="rx-dx"><span>{t('ICD-10')}</span> {(visit.icd || []).map((c) => icdLabel(icdByCode(c) || { code: c, en: c }, lang)).join(' · ')}</p>}
        {(() => {
          const s = examSummary(visit.exam);
          if (!s) return null;
          return (
            <div className="rx-exam">
              {s.vitals.length > 0 && <p><span>{t('Vitals')}</span> {s.vitals.map((x) => `${t(x.label)} ${x.text}${x.unit ? ` ${x.unit}` : ''}`).join(' · ')}</p>}
              {s.findings.length > 0 && <p><span>{t('Examination')}</span> {s.findings.map((f) => `${t(f.label)}: ${f.state === 'a' ? t('Abnormal') : t('Normal')}`).join(' · ')}</p>}
              {s.note && <p dir="auto"><span>{t('Examination notes')}</span> {s.note}</p>}
            </div>
          );
        })()}
        <div className="rx-sym">℞</div>
        <ol className="rx-list">
          {(visit.rx || []).length === 0 && <li className="muted">{t('No medications.')}</li>}
          {(visit.rx || []).map((r, i) => <li key={i}><b dir="ltr">{r.name}</b><span>{[r.dose, r.freq, r.days ? `${r.days} ${t('days')}` : ''].filter(Boolean).join(' · ')}</span></li>)}
        </ol>
        {visit.advice && <p className="rx-note"><span>{t('Advice')}</span> {visit.advice}</p>}
        <div className="rx-sign"><div className="line" /><span>{t('Doctor signature and stamp')}</span></div>
        <Footer clinic={clinic} />
      </div>
    </Modal>
  );
}

export function ReceiptPrint({ invoice, patient, clinic, doctor }) {
  const { t, date, money, lang, pick } = useT();
  const tot = invoiceTotals(invoice);
  const method = invoice.payments?.[0]?.method || 'cash';
  return (
    <div className="print-area sheet receipt">
      <header className="rc-head">
        <h2>{lang === 'ar' ? clinic.nameAr : clinic.name}</h2>
        <p>{lang === 'ar' ? clinic.addressAr : clinic.address} · {clinic.phone}</p>
      </header>
      <div className="rc-title"><span>{t('Receipt')}</span><b>{invoice.no}</b></div>
      <div className="rx-meta">
        <div><span>{t('Patient')}</span><b>{patient?.name}</b></div>
        <div><span>{t('File no.')}</span><b>{patient?.fileNo}</b></div>
        <div><span>{t('Date')}</span><b>{date(invoice.date)}</b></div>
        <div><span>{t('Doctor')}</span><b>{doctor ? pick(doctor, 'name') : '-'}</b></div>
      </div>
      <table className="tbl inv">
        <thead><tr><th>{t('Description')}</th><th>{t('Qty')}</th><th>{t('Price')}</th><th>{t('Amount')}</th></tr></thead>
        <tbody>{invoice.items.map((i, k) => <tr key={k}><td>{i.desc}</td><td>{i.qty}</td><td>{money(i.price)}</td><td>{money(i.qty * i.price)}</td></tr>)}</tbody>
      </table>
      <div className="totals">
        <div><span>{t('Subtotal')}</span><b>{money(tot.sub)}</b></div>
        <div><span>{t('VAT 14%')}</span><b>{money(tot.vat)}</b></div>
        <div><span>{t('Total')}</span><b>{money(tot.total)}</b></div>
        {tot.paid > 0
          ? <div><span>{t('Paid')} · {t(method === 'card' ? 'Card' : method === 'wallet' ? 'Wallet' : 'Cash')}</span><b>{money(tot.paid)}</b></div>
          : <div><span>{t('Status')}</span><b>{t('Unpaid')}</b></div>}
        {tot.due > 0 && <div className="big"><span>{t('Balance due')}</span><b>{money(tot.due)}</b></div>}
      </div>
      <Footer clinic={clinic} />
    </div>
  );
}

export function InvoicePrint({ invoice, patient, clinic }) {
  const { t, date, money } = useT(); const tot = invoiceTotals(invoice);
  return (
    <div className="print-area sheet">
      <Letterhead clinic={clinic} />
      <div className="rx-meta">
        <div><span>{t('Invoice')}</span><b>{invoice.no}</b></div>
        <div><span>{t('Patient')}</span><b>{patient?.name}</b></div>
        <div><span>{t('Date')}</span><b>{date(invoice.date)}</b></div>
        <div><span>{t('Status')}</span><b>{t(tot.status === 'paid' ? 'Paid' : tot.status === 'partial' ? 'Partly paid' : 'Unpaid')}</b></div>
      </div>
      <table className="tbl inv">
        <thead><tr><th>{t('Description')}</th><th>{t('Qty')}</th><th>{t('Price')}</th><th>{t('Amount')}</th></tr></thead>
        <tbody>{invoice.items.map((i, k) => <tr key={k}><td>{i.desc}</td><td>{i.qty}</td><td>{money(i.price)}</td><td>{money(i.qty * i.price)}</td></tr>)}</tbody>
      </table>
      <div className="totals">
        <div><span>{t('Subtotal')}</span><b>{money(tot.sub)}</b></div>
        {tot.disc > 0 && <div><span>{t('Discount')}</span><b>-{money(tot.disc)}</b></div>}
        <div><span>{t('VAT 14%')}</span><b>{money(tot.vat)}</b></div>
        <div className="big"><span>{t('Total')}</span><b>{money(tot.total)}</b></div>
        <div><span>{t('Paid')}</span><b>{money(tot.paid)}</b></div>
        <div className="big"><span>{t('Balance due')}</span><b>{money(tot.due)}</b></div>
      </div>
      {invoice.plan && (
        <>
          <h4>{t('Installment plan')}</h4>
          <table className="tbl inv"><thead><tr><th>#</th><th>{t('Due date')}</th><th>{t('Amount')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{invoice.plan.installments.map((x, k) => <tr key={x.id}><td>{k + 1}</td><td>{date(x.due)}</td><td>{money(x.amount)}</td><td>{x.paidAt ? t('Paid') : t('Due')}</td></tr>)}</tbody></table>
        </>
      )}
      <Footer clinic={clinic} />
    </div>
  );
}
