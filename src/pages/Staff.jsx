import { useState } from 'react';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Empty, Field, Avatar } from '../ui.jsx';
import { today, addDays, uid, downloadCSV } from '../util.js';
import { monthReport, conflicts } from '../staffcalc.js';

const DAYS = [6, 0, 1, 2, 3, 4, 5]; // Saturday first
const DAY_EN = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };
const DAY_AR = { 0: 'الأحد', 1: 'الاثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة', 6: 'السبت' };

function DoctorModal({ doc, onClose }) {
  const d = useData(); const { t, lang, pick } = useT();
  const [f, setF] = useState({ days: doc.days || [6, 0, 1, 2, 3, 4], start: doc.start, end: doc.end, commission: doc.commission ?? 0, fixed: doc.fixed ?? 0 });
  const dn = (k) => (lang === 'ar' ? DAY_AR[k] : DAY_EN[k]);
  const toggle = (k) => setF({ ...f, days: f.days.includes(k) ? f.days.filter((x) => x !== k) : [...f.days, k] });
  const bad = f.end <= f.start || f.days.length === 0 || Number(f.commission) < 0 || Number(f.commission) > 100 || Number(f.fixed) < 0;
  const clash = conflicts(d, doc.id, { ...f, off: doc.off }, today());
  const store = async () => { await save('doctors', { ...doc, days: f.days, start: f.start, end: f.end, commission: Number(f.commission) || 0, fixed: Number(f.fixed) || 0 }); log('doctor schedule changed', 'staff', doc.name); onClose(); };
  return (
    <Modal title={`${t('Schedule and pay')} · ${pick(doc, 'name')}`} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" disabled={bad} onClick={store}>{t('Save')}</button></>}>
      <h4>{t('Working days')}</h4>
      <div className="chips">{DAYS.map((k) => <button key={k} className={`chip ${f.days.includes(k) ? 'on' : ''}`} onClick={() => toggle(k)}>{dn(k)}</button>)}</div>
      <div className="form-grid">
        <Field label={t('From')}><input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label={t('To')}><input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
        <Field label={t('Commission (% of collected, before VAT)')}><input type="number" min="0" max="100" value={f.commission} onChange={(e) => setF({ ...f, commission: e.target.value })} /></Field>
        <Field label={t('Fixed monthly pay (EGP)')}><input type="number" min="0" value={f.fixed} onChange={(e) => setF({ ...f, fixed: e.target.value })} /></Field>
      </div>
      {f.end <= f.start && <p className="err">{t('The end time must be after the start time.')}</p>}
      {clash.length > 0 && <div className="infobox">{t('{n} upcoming appointments fall outside the new schedule. They are not moved or cancelled; contact those patients.', { n: clash.length })}</div>}
    </Modal>
  );
}

function LeaveModal({ onClose }) {
  const d = useData(); const { t, pick } = useT();
  const [doctorId, setDoctorId] = useState(d.doctors[0].id); const [from, setFrom] = useState(addDays(today(), 1)); const [to, setTo] = useState(addDays(today(), 1)); const [reason, setReason] = useState('');
  const doc = d.doctors.find((x) => x.id === doctorId); const off = [...(doc.off || []), { from, to }];
  const clash = conflicts(d, doctorId, { days: doc.days || [6, 0, 1, 2, 3, 4], start: doc.start, end: doc.end, off }, from).filter((a) => a.date >= from && a.date <= to);
  const store = async () => { await save('doctors', { ...doc, off: [...(doc.off || []), { id: uid('lv'), from, to, reason: reason.trim() }] }); log('time off added', 'staff', `${doc.name} ${from} to ${to}`); onClose(); };
  return (
    <Modal title={t('Add time off')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" disabled={to < from} onClick={store}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Doctor')}><select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}</select></Field>
        <Field label={t('Reason (optional)')}><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Field label={t('From')}><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} /></Field>
        <Field label={t('To')}><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <p className="tiny muted">{t('Patients cannot book this doctor on these days, on the booking page or in the WhatsApp chat.')}</p>
      {clash.length > 0 && <div className="infobox">{t('{n} existing appointments fall in this period. They are not cancelled; contact those patients.', { n: clash.length })}</div>}
    </Modal>
  );
}

export default function Staff() {
  const d = useData(); const { t, lang, pick, date, money } = useT(); const T = today();
  const [month, setMonth] = useState(T.slice(0, 7)); const [edit, setEdit] = useState(null); const [leave, setLeave] = useState(false);
  const dn = (k) => (lang === 'ar' ? DAY_AR[k] : DAY_EN[k]); const dash = (n) => (lang === 'ar' ? n.toLocaleString('ar-EG') : n);
  const rep = monthReport(d, month);
  const leaves = d.doctors.flatMap((x) => (x.off || []).map((o) => ({ ...o, doc: x }))).filter((o) => o.to >= T).sort((a, b) => a.from.localeCompare(b.from));
  const rmLeave = async (x) => { await save('doctors', { ...x.doc, off: (x.doc.off || []).filter((o) => o.id !== x.id) }); log('time off removed', 'staff', x.doc.name); };
  const csv = () => downloadCSV(`staff-report-${month}.csv`, [['Doctor', 'Completed visits', 'No-shows', 'Cancelled', 'Collected net of VAT (EGP)', 'Commission %', 'Commission (EGP)', 'Fixed pay (EGP)', 'Total payable (EGP)'], ...rep.rows.map((r) => [r.doc.name, r.completed, r.noShow, r.cancelled, r.net, r.rate, r.commission, r.fixed, r.payable]), ['Total', '', '', '', rep.totals.net, '', rep.totals.commission, '', rep.totals.payable]]);
  const shiftMonth = (n) => { const x = new Date(month + '-15T12:00:00'); x.setMonth(x.getMonth() + n); setMonth(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); };
  return (
    <>
      <div className="topbar"><div><h1>{t('Staff & commission')}</h1><p className="muted">{t('Doctor schedules, time off, and the monthly pay report.')}</p></div>
        <button className="btn primary" onClick={() => setLeave(true)}><Icon name="plus" size={16} /> {t('Add time off')}</button></div>
      <section className="card"><div className="card-h"><h2><Icon name="cal" size={17} /> {t('Weekly schedule')}</h2></div>
        <div className="scroll-x"><table className="tbl sched"><thead><tr><th>{t('Doctor')}</th>{DAYS.map((k) => <th key={k}>{dn(k)}</th>)}<th /></tr></thead><tbody>
          {d.doctors.map((x) => { const days = x.days || [6, 0, 1, 2, 3, 4]; return (
            <tr key={x.id}><td><span className="who"><Avatar name={x.name} /><span><b>{pick(x, 'name')}</b><small className="sub">{pick(x, 'specialty')}</small></span></span></td>
              {DAYS.map((k) => <td key={k}>{days.includes(k) ? <span className="shift" style={{ '--c': x.color }}>{x.start}–{x.end}</span> : <span className="muted">–</span>}</td>)}
              <td className="actions"><button className="btn sm" onClick={() => setEdit(x)}>{t('Edit')}</button></td></tr>); })}
        </tbody></table></div>
        <div className="sched-cards">{d.doctors.map((x) => { const days = x.days || [6, 0, 1, 2, 3, 4]; return (
          <div className="sched-card" key={x.id} style={{ '--c': x.color }}><div className="row-gap" style={{ justifyContent: 'space-between' }}><b>{pick(x, 'name')}</b><button className="btn sm" onClick={() => setEdit(x)}>{t('Edit')}</button></div>
            <small className="muted">{pick(x, 'specialty')} · {x.start}–{x.end}</small>
            <div className="chips">{DAYS.map((k) => <span key={k} className={`chip ${days.includes(k) ? 'on' : 'off'}`}>{dn(k)}</span>)}</div></div>); })}</div>
      </section>
      <section className="card"><div className="card-h"><h2>{t('Time off')}</h2></div>
        {leaves.length === 0 ? <Empty>{t('No upcoming time off.')}</Empty> : <ul className="hist">{leaves.map((o) => <li key={o.id}><b>{pick(o.doc, 'name')}</b> · {date(o.from)}{o.to !== o.from ? ` → ${date(o.to)}` : ''} {o.reason ? `· ${o.reason}` : ''} <button className="btn sm danger-o" onClick={() => rmLeave(o)}>{t('Remove')}</button></li>)}</ul>}
      </section>
      <section className="card"><div className="card-h"><h2><Icon name="wallet" size={17} /> {t('Monthly pay report')}</h2>
        <div className="row-gap no-print"><button className="btn sm" onClick={() => shiftMonth(-1)}>‹</button><b className="mono">{month}</b><button className="btn sm" onClick={() => shiftMonth(1)}>›</button><button className="btn sm" onClick={csv}><Icon name="upload" size={14} /> CSV</button><button className="btn sm" onClick={() => window.print()}><Icon name="print" size={14} /> {t('Print')}</button></div></div>
        <div className="scroll-x"><table className="tbl stack"><thead><tr><th>{t('Doctor')}</th><th>{t('Completed')}</th><th>{t('No-shows')}</th><th>{t('Collected (net of VAT)')}</th><th>{t('Commission')}</th><th>{t('Fixed pay')}</th><th>{t('Total payable')}</th></tr></thead><tbody>
          {rep.rows.map((r) => <tr key={r.doc.id}><td data-label={t('Doctor')}><b>{pick(r.doc, 'name')}</b></td><td data-label={t('Completed')}>{dash(r.completed)}</td><td data-label={t('No-shows')}>{dash(r.noShow)}</td><td data-label={t('Collected (net of VAT)')}>{money(r.net)}</td><td data-label={t('Commission')}>{money(r.commission)} <small className="muted">({dash(r.rate)}%)</small></td><td data-label={t('Fixed pay')}>{money(r.fixed)}</td><td data-label={t('Total payable')}><b>{money(r.payable)}</b></td></tr>)}
          <tr className="total-row"><td data-label=""><b>{t('Total')}</b></td><td data-label="" /><td data-label="" /><td data-label={t('Collected (net of VAT)')}><b>{money(rep.totals.net)}</b></td><td data-label={t('Commission')}><b>{money(rep.totals.commission)}</b></td><td data-label="" /><td data-label={t('Total payable')}><b>{money(rep.totals.payable)}</b></td></tr>
        </tbody></table></div>
        {rep.unassigned > 0 && <p className="tiny muted">{t('Not linked to a doctor (invoices made without an appointment): {n}. Not included above.', { n: money(rep.unassigned) })}</p>}
        <p className="tiny muted">{t('Commission is a percentage of the money actually collected this month on that doctor’s appointments, with VAT taken out. Rates here are demo values: set your own agreement per doctor with Edit.')}</p>
      </section>
      {edit && <DoctorModal doc={edit} onClose={() => setEdit(null)} />}
      {leave && <LeaveModal onClose={() => setLeave(false)} />}
    </>
  );
}
