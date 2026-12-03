import { useState } from 'react';
import { useData, save, softDelete, can, log, activeBranch } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Field, Empty, Avatar } from '../ui.jsx';
import { MessageModal, contactOf } from './Notify.jsx';
import { PatientForm } from './Patients.jsx';
import { today, addDays, freeSlots, isWorkingDay, live, uid, waLink, inBranch } from '../util.js';
import { SERVICES } from '../seed.js';

export const newRef = () => 'CD-' + Math.random().toString(36).slice(2, 7).toUpperCase();
export async function setStatus(d, a, status) {
  let extra = {};
  if (status === 'checked_in' && !a.queueNo) {
    const mx = Math.max(0, ...d.appointments.filter((x) => x.doctorId === a.doctorId && x.date === a.date && x.queueNo).map((x) => x.queueNo));
    extra = { queueNo: mx + 1 };
  }
  if (status === 'checked_in' && !a.checkedAt) extra.checkedAt = Date.now();
  if (status === 'in_progress' && !a.startedAt) extra.startedAt = Date.now();
  await save('appointments', { ...a, status, ...extra });
  log(`appointment ${status.replace('_', ' ')}`, 'appointment', contactOf(d, a).name);
}

function BookForm({ onClose, preset }) {
  const d = useData(); const { t, pick, lang } = useT();
  const [pid, setPid] = useState(''); const [q, setQ] = useState(''); const [newP, setNewP] = useState(false);
  const [doctorId, setDoctorId] = useState(preset?.doctorId || d.doctors[0].id); const [date, setDate] = useState(preset?.date || today());
  const doc = d.doctors.find((x) => x.id === doctorId); const [service, setService] = useState(doc.services[0]); const [time, setTime] = useState(''); const [err, setErr] = useState('');
  const slots = freeSlots(doc, date, d.appointments);
  const matches = q.length > 1 ? d.patients.filter((p) => !p.deleted && (p.name.toLowerCase().includes(q.toLowerCase()) || p.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '@@') || p.fileNo.toLowerCase().includes(q.toLowerCase()))).slice(0, 5) : [];
  const chosen = d.patients.find((p) => p.id === pid);
  const submit = async () => {
    if (!pid) return setErr(t('Choose a patient first.'));
    if (!time) return setErr(t('Choose a time slot.'));
    // re-check against the latest data so two receptionists cannot double-book
    if (!freeSlots(doc, date, d.appointments).includes(time)) return setErr(t('That slot was just taken. Pick another one.'));
    await save('appointments', { id: uid('a'), ref: newRef(), patientId: pid, doctorId, date, time, service, status: 'scheduled', source: 'staff', branchId: activeBranch(), createdAt: Date.now() });
    log('appointment booked', 'appointment', `${chosen.name} ${date} ${time}`); onClose();
  };
  return (
    <Modal title={t('New appointment')} onClose={onClose} wide foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Book')}</button></>}>
      <Field label={t('Patient')} span>
        {chosen ? <div className="picked"><Avatar name={chosen.name} /> <b>{chosen.name}</b> <span className="muted">{chosen.fileNo}</span><button className="x" onClick={() => setPid('')}><Icon name="x" size={14} /></button></div> : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search by name, phone or file number')} />
            {matches.length > 0 && <ul className="pick-list">{matches.map((p) => <li key={p.id} onClick={() => setPid(p.id)}><b>{p.name}</b> <span className="muted">{p.fileNo} · {p.phone}</span></li>)}</ul>}
            <button className="btn sm" onClick={() => setNewP(true)}><Icon name="plus" size={13} /> {t('New patient')}</button>
          </>
        )}
      </Field>
      <div className="form-grid">
        <Field label={t('Doctor')}><select value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setTime(''); setService(d.doctors.find((x) => x.id === e.target.value).services[0]); }}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')} · {pick(x, 'specialty')}</option>)}</select></Field>
        <Field label={t('Date')}><input type="date" value={date} min={today()} onChange={(e) => { setDate(e.target.value); setTime(''); }} /></Field>
        <Field label={t('Service')}><select value={service} onChange={(e) => setService(e.target.value)}>{doc.services.map((s) => <option key={s} value={s}>{lang === 'ar' ? SERVICES[s].ar : SERVICES[s].en}</option>)}</select></Field>
      </div>
      <Field label={t('Free times')} span>
        {!isWorkingDay(doc, date) ? <p className="muted">{t('The doctor does not work on this day.')}</p> : slots.length === 0 ? <p className="muted">{t('No free times left on this day.')}</p> : (
          <div className="slots">{slots.map((s) => <button key={s} className={`slot ${time === s ? 'on' : ''}`} onClick={() => setTime(s)}>{s}</button>)}</div>
        )}
      </Field>
      {err && <p className="err">{err}</p>}
      {newP && <PatientForm onClose={() => setNewP(false)} onSaved={(p) => { setPid(p.id); setNewP(false); }} />}
    </Modal>
  );
}

export default function Appointments() {
  const d = useData(); const { t, pick, day, lang } = useT();
  const [date, setDate] = useState(today()); const [docF, setDocF] = useState('all'); const [book, setBook] = useState(false); const [msg, setMsg] = useState(null);
  const pending = d.appointments.filter((a) => !a.deleted && inBranch(a, d.branch) && a.status === 'pending').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const leads = (d.waLeads || []).filter((l) => l.status === 'open').sort((a, b) => b.ts - a.ts).slice(0, 8);
  const docs = d.doctors.filter((x) => docF === 'all' || x.id === docF);
  const dayAppts = d.appointments.filter((a) => !a.deleted && inBranch(a, d.branch) && a.date === date && a.status !== 'pending' && a.status !== 'declined');
  const svc = (k) => (lang === 'ar' ? SERVICES[k]?.ar : SERVICES[k]?.en) || k;

  const confirm = async (a) => {
    let pid = a.patientId;
    if (!pid) {
      const dig = (a.guest.phone || '').replace(/\D/g, '');
      const ex = d.patients.find((p) => !p.deleted && p.phone.replace(/\D/g, '') === dig);
      if (ex) pid = ex.id; else {
        const n = Math.max(1000, ...d.patients.map((p) => Number(p.fileNo.replace(/\D/g, '')) || 0));
        pid = (await save('patients', { id: uid('p'), fileNo: `CD-${n + 1}`, name: a.guest.name, birth: '', sex: 'F', phone: a.guest.phone, allergies: '', createdAt: Date.now() })).id;
      }
    }
    const upd = await save('appointments', { ...a, patientId: pid, status: 'scheduled' });
    log('online booking confirmed', 'appointment', a.guest?.name || a.ref); setMsg({ a: upd, kind: 'confirm' });
  };
  const decline = async (a) => { const u = await save('appointments', { ...a, status: 'declined' }); log('online booking declined', 'appointment', a.guest?.name || a.ref); setMsg({ a: u, kind: 'declined' }); };
  const step = { scheduled: ['checked_in', 'Check in'], checked_in: ['in_progress', 'Call in'], in_progress: ['completed', 'Complete'] };
  const nudge = (l) => t('Hello {name}, this is {clinic}. You asked about an appointment{doctor} and it was not booked. Would you like the free times this week?', { name: l.name || '', clinic: d.settings.clinic.nameAr || d.settings.clinic.name, doctor: l.doctorId ? ` ${t('with')} ${pick(d.doctors.find((x) => x.id === l.doctorId), 'name')}` : '' });

  return (
    <>
      <div className="topbar"><div><h1>{t('Appointments')}</h1><p className="muted">{day(date)}</p></div>
        <div className="row-gap">
          <button className="btn sm" onClick={() => setDate(addDays(date, -1))}>‹</button><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /><button className="btn sm" onClick={() => setDate(addDays(date, 1))}>›</button>
          <button className="btn sm" onClick={() => setDate(today())}>{t('Today')}</button>
          <button className="btn primary" onClick={() => setBook(true)}><Icon name="plus" size={16} /> {t('New appointment')}</button>
        </div></div>
      {pending.length > 0 && (
        <section className="card online">
          <div className="card-h"><h2><Icon name="globe" size={17} /> {t('Online booking requests')} <span className="count">{pending.length}</span></h2></div>
          <table className="tbl"><tbody>{pending.map((a) => { const c = contactOf(d, a); return (
            <tr key={a.id}><td><b>{c.name}</b>{a.source === 'whatsapp' && <span className="tag">WhatsApp</span>}<small className="sub" dir="ltr">{c.phone}</small></td><td>{a.date} <span className="mono">{a.time}</span></td><td>{pick(d.doctors.find((x) => x.id === a.doctorId), 'name')}<small className="sub">{svc(a.service)}</small></td>
              <td className="actions"><button className="btn sm primary" onClick={() => confirm(a)}><Icon name="check" size={14} /> {t('Confirm')}</button><button className="btn sm danger-o" onClick={() => decline(a)}>{t('Decline')}</button></td></tr>); })}</tbody></table>
        </section>
      )}
      {leads.length > 0 && (
        <section className="card leads">
          <div className="card-h"><h2><Icon name="send" size={17} /> {t('Asked but did not book')} <span className="count">{leads.length}</span></h2></div>
          <p className="muted small-p">{t('Patients who gave a phone number in the booking chat and left before booking. The message opens ready to send in WhatsApp; nothing is sent automatically.')}</p>
          <table className="tbl"><tbody>{leads.map((l) => (
            <tr key={l.id}><td><b>{l.name || t('No name given')}</b><small className="sub" dir="ltr">{l.phone}</small></td>
              <td>{l.date || '-'}<small className="sub">{l.doctorId ? pick(d.doctors.find((x) => x.id === l.doctorId), 'name') : t('Any doctor')}</small></td>
              <td className="actions"><a className="btn sm primary" href={waLink(l.phone, nudge(l))} target="_blank" rel="noreferrer" onClick={() => { save('waLeads', { ...l, status: 'contacted' }); log('followed up a booking lead', 'message', l.phone); }}><Icon name="send" size={13} /> {t('Follow up on WhatsApp')}</a>
                <button className="btn sm" onClick={() => save('waLeads', { ...l, status: 'done' })}>{t('Done')}</button></td></tr>))}</tbody></table>
        </section>
      )}
      <div className="chips">
        <button className={`chip ${docF === 'all' ? 'on' : ''}`} onClick={() => setDocF('all')}>{t('All doctors')}</button>
        {d.doctors.map((x) => <button key={x.id} className={`chip ${docF === x.id ? 'on' : ''}`} onClick={() => setDocF(x.id)}><i className="dotc" style={{ background: x.color }} /> {pick(x, 'name')}</button>)}
      </div>
      <div className="board">
        {docs.map((doc) => {
          const list = dayAppts.filter((a) => a.doctorId === doc.id).sort((a, b) => a.time.localeCompare(b.time));
          const free = freeSlots(doc, date, d.appointments).length;
          return (
            <section className="card col" key={doc.id} style={{ borderTop: `4px solid ${doc.color}` }}>
              <div className="card-h"><div><h3>{pick(doc, 'name')}</h3><small className="muted">{pick(doc, 'specialty')} · {t('Room')} {doc.room}</small></div>
                <div className="right"><b>{list.filter(live).length}</b><small>{isWorkingDay(doc, date) ? `${free} ${t('free')}` : t('day off')}</small></div></div>
              {list.length === 0 ? <Empty>{isWorkingDay(doc, date) ? t('No appointments.') : t('The doctor does not work on this day.')}</Empty> : list.map((a) => { const c = contactOf(d, a); const nx = step[a.status]; return (
                <div className={`appt ${a.status}`} key={a.id}>
                  <div className="t mono">{a.time}</div>
                  <div className="b"><b>{c.name}</b>{a.queueNo ? <span className="q">#{a.queueNo}</span> : null}<small>{svc(a.service)}{a.source === 'online' ? ` · ${t('online')}` : ''}</small></div>
                  <div className="s"><Badge status={a.status} />
                    <div className="acts">
                      {nx && can('appointments.manage') && <button className="btn sm primary" onClick={() => setStatus(d, a, nx[0])}>{t(nx[1])}</button>}
                      {a.status === 'scheduled' && <><button className="btn sm" title={t('Remind')} onClick={() => setMsg({ a, kind: 'reminder' })}><Icon name="bell" size={13} /></button><button className="btn sm" onClick={() => setStatus(d, a, 'no_show')}>{t('No-show')}</button><button className="btn sm danger-o" onClick={() => setStatus(d, a, 'cancelled')}>{t('Cancel')}</button></>}
                    </div></div>
                </div>); })}
            </section>
          );
        })}
      </div>
      {book && <BookForm onClose={() => setBook(false)} preset={{ date }} />}
      {msg && <MessageModal appt={msg.a} kind={msg.kind} onClose={() => setMsg(null)} />}
    </>
  );
}
