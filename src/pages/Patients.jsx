import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Avatar, Field, Empty } from '../ui.jsx';
import { ageOf, invoiceTotals, uid, today, freeSlots, isNationalId, waLink } from '../util.js';
import { SERVICES } from '../seed.js';

export function PatientForm({ patient, onClose, onSaved }) {
  const d = useData(); const { t, lang, pick, date: fdate } = useT();
  const [f, setF] = useState(patient || { name: '', birth: '', sex: 'F', phone: '', allergies: '', nationalId: '', source: 'walk-in' });
  const [err, setErr] = useState('');
  const [book, setBook] = useState(false);
  const [b, setB] = useState({ doctorId: d.doctors[0].id, date: today(), time: '', service: '' });
  const doc = d.doctors.find((x) => x.id === b.doctorId);
  const slots = doc ? freeSlots(doc, b.date, d.appointments) : [];
  const submit = async () => {
    if (f.name.trim().length < 3) return setErr(t('Enter the full name.'));
    if (!/^\+?[\d\s-]{8,}$/.test(f.phone)) return setErr(t('Enter a valid phone number.'));
    if (!isNationalId(f.nationalId)) return setErr(t('The national ID has to be 14 digits, or left empty.'));
    const dup = d.patients.find((p) => !p.deleted && p.id !== f.id && p.phone.replace(/\D/g, '') === f.phone.replace(/\D/g, ''));
    if (dup && !patient) return setErr(t('A patient with this phone number already exists: {name}', { name: dup.name }));
    if (!patient && book && !b.time) return setErr(t('Pick a time for the first appointment, or turn the booking off.'));
    const n = Math.max(1000, ...d.patients.map((p) => Number(p.fileNo.replace(/\D/g, '')) || 0));
    const rec = await save('patients', { ...f, name: f.name.trim(), nationalId: (f.nationalId || '').trim(), id: f.id || uid('p'), fileNo: f.fileNo || `CD-${n + 1}`, createdAt: f.createdAt || Date.now() });
    log(patient ? 'patient updated' : 'patient added', 'patient', rec.name);
    if (!patient && book && b.time) {
      await save('appointments', { id: uid('a'), patientId: rec.id, doctorId: b.doctorId, date: b.date, time: b.time, service: b.service || doc.services[0], status: 'scheduled', source: f.source || 'walk-in', createdAt: Date.now() });
      log('appointment booked', 'appointment', `${rec.name}: ${b.date} ${b.time}`);
    }
    onSaved ? onSaved(rec) : onClose();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setBk = (k) => (e) => setB({ ...b, [k]: e.target.value, ...(k === 'doctorId' || k === 'date' ? { time: '' } : {}) });
  return (
    <Modal title={patient ? t('Edit patient') : t('New patient')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Full name')} span><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label={t('Date of birth')}><input type="date" value={f.birth} onChange={set('birth')} /></Field>
        <Field label={t('Sex')}><select value={f.sex} onChange={set('sex')}><option value="F">{t('Female')}</option><option value="M">{t('Male')}</option></select></Field>
        <Field label={t('Phone (WhatsApp)')}><input value={f.phone} onChange={set('phone')} placeholder="+20 10 0000 0000" dir="ltr" /></Field>
        <Field label={t('National ID')}><input value={f.nationalId || ''} onChange={set('nationalId')} placeholder="14" dir="ltr" inputMode="numeric" /></Field>
        <Field label={t('How the patient arrived')}><select value={f.source || 'walk-in'} onChange={set('source')}>{['walk-in', 'referral', 'online', 'insurance'].map((k) => <option key={k} value={k}>{t({ 'walk-in': 'Walk-in', referral: 'Referral', online: 'Online booking', insurance: 'Insurance' }[k])}</option>)}</select></Field>
        {can('clinical.view') && <Field label={t('Allergies')}><input value={f.allergies} onChange={set('allergies')} /></Field>}
      </div>
      {!patient && (
        <>
          <label className="check-row"><input type="checkbox" checked={book} onChange={(e) => setBook(e.target.checked)} /> {t('Book the first appointment now')}</label>
          {book && (
            <div className="form-grid">
              <Field label={t('Doctor')}><select value={b.doctorId} onChange={setBk('doctorId')}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}</select></Field>
              <Field label={t('Date')}><input type="date" value={b.date} onChange={setBk('date')} /></Field>
              <Field label={t('Service')}><select value={b.service || doc.services[0]} onChange={setBk('service')}>{doc.services.map((k) => <option key={k} value={k}>{lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en}</option>)}</select></Field>
              <Field label={t('Time')}>
                <select value={b.time} onChange={setBk('time')}>
                  <option value="">{slots.length ? t('Pick a time') : t('No free time that day')}</option>
                  {slots.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Field>
            </div>
          )}
        </>
      )}
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Patients() {
  const d = useData(); const { t, money } = useT(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [adding, setAdding] = useState(false); const [page, setPage] = useState(0);
  const all = d.patients.filter((p) => !p.deleted);
  const dxMap = {};
  if (can('clinical.view')) d.visits.forEach((v) => { if (!v.deleted && v.diagnosis) dxMap[v.patientId] = (dxMap[v.patientId] || '') + ' ' + v.diagnosis.toLowerCase(); });
  const list = all.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '@@') || p.fileNo.toLowerCase().includes(q.toLowerCase()) || (p.nationalId || '').includes(q.trim()) || (dxMap[p.id] || '').includes(q.toLowerCase()));
  const PAGE = 14; const rows = list.slice(page * PAGE, page * PAGE + PAGE);
  const lastVisit = (id) => d.visits.filter((v) => v.patientId === id && !v.deleted).map((v) => v.date).sort().pop();
  const bal = (id) => d.invoices.filter((i) => i.patientId === id && !i.deleted).reduce((s, i) => s + Math.max(0, invoiceTotals(i).due), 0);
  return (
    <>
      <div className="topbar"><div><h1>{t('Patients')}</h1><p className="muted">{all.length} {t('registered patients')}</p></div>
        {can('patients.edit') && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> {t('New patient')}</button>}</div>
      <section className="card">
        <input className="search" placeholder={t('Search by name, phone, file, national ID or diagnosis')} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        {rows.length === 0 ? <Empty>{t('No patients match.')}</Empty> : (
          <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('File no.')}</th><th>{t('Patient')}</th><th>{t('National ID')}</th><th>{t('Age')}</th><th>{t('Phone')}</th><th>{t('Last visit')}</th><th />{can('billing.view') && <th>{t('Balance')}</th>}</tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id} onClick={() => nav(`/patients/${p.id}`)}><td className="mono">{p.fileNo}</td><td><span className="who"><Avatar name={p.name} /><Link to={`/patients/${p.id}`}>{p.name}</Link></span></td><td className="mono small" dir="ltr">{p.nationalId || '-'}</td><td>{ageOf(p.birth)}</td><td dir="ltr" className="mono">{p.phone}</td><td>{lastVisit(p.id) || '-'}</td><td className="actions"><a className="btn sm" href={waLink(p.phone, '')} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title={t('WhatsApp')}><Icon name="send" size={14} /></a></td>{can('billing.view') && <td>{bal(p.id) > 0 ? <b className="neg">{money(bal(p.id))}</b> : '-'}</td>}</tr>
            ))}</tbody></table></div>
        )}
        <div className="pager"><button className="btn sm" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button><span>{page + 1} / {Math.max(1, Math.ceil(list.length / PAGE))}</span><button className="btn sm" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)}>›</button></div>
      </section>
      {adding && <PatientForm onClose={() => setAdding(false)} onSaved={(p) => nav(`/patients/${p.id}`)} />}
    </>
  );
}
