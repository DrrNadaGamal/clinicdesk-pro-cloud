import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon, Badge, Empty, Avatar, Modal } from '../ui.jsx';
import { getBlob } from '../store.js';
import { today, ageOf } from '../util.js';
import { patientByPhone, codeMatches, portalData, canCancel, cancelReason } from '../portal.js';
import { SERVER } from '../mode.js';
import { usePublicData, pubPortal, pubPortalCancel } from '../server.jsx';

const STATUS = { pending: 'Waiting for the clinic to confirm', scheduled: 'Confirmed', checked_in: 'Checked in', in_progress: 'With the doctor', completed: 'Completed', cancelled: 'Cancelled', declined: 'Could not be confirmed', no_show: 'Missed' };
const FLAG = { normal: 'Normal', low: 'Low', high: 'High', nochild: '' };
// Messages are stored as keys, never as already-translated text, so switching language re-renders them correctly.
const ERR = { no_patient: 'No patient with this phone number. Ask the clinic for a code.', bad_code: 'That code, or the date of birth, does not match. Ask the clinic for a new code.', locked: 'Locked after five wrong tries. Ask the clinic for a new code.', too_many: 'Too many attempts. Try again in a few minutes.' };
const NOTE = { cancelled: 'Cancelled. The clinic sees it straight away.', too_late: 'This appointment is too close to cancel here. Call the clinic.', not_cancellable: 'This appointment cannot be cancelled here.' };

export default function Portal() {
  const d = useData(); const pub = usePublicData(); const { t, lang, pick, date, money } = useT();
  const [sess, setSess] = useState(() => { try { return JSON.parse(sessionStorage.getItem('cdp-portal') || 'null'); } catch { return null; } });
  const [srv, setSrv] = useState(null);
  const [phone, setPhone] = useState(''); const [code, setCode] = useState(''); const [dob, setDob] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [tab, setTab] = useState('appointments'); const [note, setNote] = useState('');
  const [file, setFile] = useState(null); const [fileUrl, setFileUrl] = useState(null); const [fileErr, setFileErr] = useState(''); const [offline, setOffline] = useState(null);
  const clinic = (SERVER ? pub.settings && pub.settings.clinic : d.settings && d.settings.clinic) || {};
  const hours = Number((d.settings && d.settings.portalCancelHours) || 24);
  const view = SERVER ? srv : (sess ? portalData(d, sess.patientId) : null);

  // The record is also kept on the phone, so the patient can still read it with no connection.
  const saveCache = (v) => { try { localStorage.setItem('cdp-portal-cache', JSON.stringify({ at: Date.now(), view: v })); } catch {} };
  // A patient who signed in a moment ago keeps the same record until the token runs out (30 minutes).
  useEffect(() => {
    if (!SERVER) return;
    const tok = sessionStorage.getItem('cdp-portal-token');
    if (!tok) return;
    pubPortal({ token: tok })
      .then((o) => { if (o.view) { setSrv(o.view); saveCache(o.view); } })
      .catch(() => {
        try { const c = JSON.parse(localStorage.getItem('cdp-portal-cache') || 'null'); if (c && c.view) { setSrv(c.view); setOffline(c.at); } } catch {}
      });
  }, []);

  // Opening one of the patient's own files: from the clinic server, or from this phone in the offline demo.
  const openFile = async (f) => {
    setFile(f); setFileUrl(null); setFileErr('');
    try {
      let blob = null;
      if (SERVER) {
        const r = await fetch('/api/public/portal/file?id=' + encodeURIComponent(f.id), { headers: { 'x-portal-token': sessionStorage.getItem('cdp-portal-token') || '' } });
        if (!r.ok) { setFileErr(r.status === 404 ? 'no_bytes' : 'failed'); return; }
        blob = await r.blob();
      } else {
        blob = await getBlob(f.id);
        if (!blob) { setFileErr('no_bytes'); return; }
      }
      setFileUrl(URL.createObjectURL(blob));
    } catch { setFileErr('failed'); }
  };
  const closeFile = () => { if (fileUrl) URL.revokeObjectURL(fileUrl); setFile(null); setFileUrl(null); setFileErr(''); };

  const signIn = async () => {
    setErr(''); setBusy(true);
    try {
      if (SERVER) {
        const o = await pubPortal({ phone, code, dob });
        if (o.error) setErr(o.locked ? 'locked' : (ERR[o.error] ? o.error : 'bad_code'));
        else { sessionStorage.setItem('cdp-portal-token', o.token); setSrv(o.view); saveCache(o.view); setOffline(null); }
        return;
      }
      const p = patientByPhone(d.patients, phone);
      if (!p) return setErr('no_patient');
      if (!codeMatches(p, code)) return setErr('bad_code');
      sessionStorage.setItem('cdp-portal', JSON.stringify({ patientId: p.id }));
      setSess({ patientId: p.id });
      await log('portal sign-in', 'portal', p.name);
    } catch (e) {
      setErr(e.message === 'locked' ? 'locked' : e.message === 'too_many_attempts' ? 'too_many' : 'bad_code');
    } finally { setBusy(false); }
  };
  const out = () => { sessionStorage.removeItem('cdp-portal'); sessionStorage.removeItem('cdp-portal-token'); setSess(null); setSrv(null); setPhone(''); setCode(''); setDob(''); };

  const cancel = async (a) => {
    if (SERVER) {
      try {
        const o = await pubPortalCancel({ token: sessionStorage.getItem('cdp-portal-token'), apptId: a.id });
        if (o.view) { setSrv(o.view); saveCache(o.view); }
        setNote('cancelled');
      } catch (e) { setNote(e.message === 'too_late' ? 'too_late' : 'not_cancellable'); }
      return;
    }
    const why = cancelReason(a, Date.now(), hours);
    if (why) return setNote(why === 'too_late' ? 'too_late' : 'not_cancellable');
    await save('appointments', { ...a, status: 'cancelled', cancelledBy: 'patient', cancelledAt: Date.now() }, { pub: true });
    await log('appointment cancelled by patient', 'appointment', `${view.patient.name} ${a.date} ${a.time}`);
    setNote('cancelled');
  };

  const shell = (body) => (
    <div className="public">
      <header className="pub-head"><div className="brand dark"><span className="mark"><Icon name="plus" /></span><div><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{t('My records')}</small></div></div><LangSwitch /></header>
      <main className="pub-main">{body}</main>
    </div>
  );

  if (!sess && !srv) return shell(
    <section className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
      <div className="card-h"><h2><Icon name="users" size={17} /> {t('Patient portal')}</h2></div>
      <p className="muted">{t('Enter the phone number the clinic has for you, and the code they gave you.')}</p>
      <label className="vital"><span>{t('Phone')}</span><input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" placeholder="+20 10 0000 1007" /></label>
      <label className="vital" style={{ marginTop: 10 }}><span>{t('Code from the clinic')}</span><input value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" inputMode="numeric" placeholder="123456" /></label>
      <label className="vital" style={{ marginTop: 10 }}><span>{t('Date of birth')}</span><input type="date" value={dob} onChange={(e) => setDob(e.target.value)} dir="ltr" /></label>
      {err && <p className="err">{t(ERR[err] || err)}</p>}
      <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || !phone || !code || (!dob && SERVER)} onClick={signIn}>{busy ? t('Checking…') : t('Open my records')}</button>
      <p className="tiny muted">{t('Two things are checked: the code the clinic gave you, and your date of birth. Five wrong tries lock the code and the clinic has to issue a new one. This is not national-ID verification, so never share the code.')}</p>
      <p className="tiny muted"><Link to="/book">{t('Book an appointment')}</Link></p>
      <p className="tiny muted">{t('Add this page to your phone\'s home screen to open it like an app.')}</p>
    </section>
  );

  if (!view) return shell(<section className="card"><p className="muted">{t('This record is no longer available. Ask the clinic.')}</p><button className="btn" onClick={out}>{t('Back')}</button></section>);

  const p = view.patient;
  const upcoming = view.appointments.filter((a) => ['pending', 'scheduled'].includes(a.status) && a.date >= today());
  const past = view.appointments.filter((a) => !upcoming.includes(a));

  return shell(<>
    <section className="card">
      <div className="row-gap" style={{ justifyContent: 'space-between' }}>
        <div className="row-gap"><Avatar name={p.name} /><div><b>{p.name}</b><small className="sub">{t('File no.')} {p.fileNo} · {ageOf(p.birth)} {t('years')}</small></div></div>
        <button className="btn sm" onClick={out}>{t('Sign out')}</button>
      </div>
      {view.allergies && <p className="warnbox" style={{ marginTop: 10 }}>{t('Allergy')}: {view.allergies}</p>}
      <div className="chips" style={{ marginTop: 10 }}>
        {[['appointments', t('Appointments')], ['prescriptions', t('Prescriptions')], ['results', t('Lab results')], ['files', t('X-rays and reports')], ['bills', t('Bills')]].map(([k, label]) => (
          <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); setNote(''); }}>{label}</button>))}
      </div>
      {note && <p className="ok-s">{t(NOTE[note] || note)}</p>}
      {offline && <p className="warnbox">{t('No connection. This is the copy saved on this phone from {d}.', { d: date(new Date(offline).toISOString().slice(0, 10)) })}</p>}
    </section>

    {tab === 'appointments' && <section className="card">
      <div className="card-h"><h2>{t('Upcoming')}</h2><Link className="btn sm" to="/book">{t('Request another')}</Link></div>
      {upcoming.length === 0 ? <Empty>{t('No upcoming appointments.')}</Empty> : <table className="tbl"><tbody>{upcoming.map((a) => (
        <tr key={a.id}><td>{date(a.date)}<small className="sub">{a.time}</small></td><td>{pick(d.doctors.find((x) => x.id === a.doctorId) || {}, 'name')}</td>
          <td><Badge status={a.status} /><small className="sub">{t(STATUS[a.status] || a.status)}</small></td>
          <td className="actions">{canCancel(a, Date.now(), hours) ? <button className="btn sm danger-o" onClick={() => cancel(a)}>{t('Cancel')}</button> : <small className="muted">{t('Too close to cancel here')}</small>}</td></tr>))}</tbody></table>}
      <p className="tiny muted">{t('You can cancel here up to {h} hours before the appointment. Closer than that, call the clinic.', { h: hours })}</p>
      <div className="card-h" style={{ marginTop: 14 }}><h2>{t('Earlier')}</h2></div>
      {past.length === 0 ? <Empty>{t('Nothing earlier.')}</Empty> : <ul className="hist">{past.slice(0, 10).map((a) => <li key={a.id}>{date(a.date)} · {a.time} · {pick(d.doctors.find((x) => x.id === a.doctorId) || {}, 'name')} <small>{t(STATUS[a.status] || a.status)}</small></li>)}</ul>}
    </section>}

    {tab === 'prescriptions' && <section className="card">
      <div className="card-h"><h2>{t('Prescriptions')}</h2></div>
      {view.visits.length === 0 ? <Empty>{t('No visits yet.')}</Empty> : view.visits.slice(0, 12).map((v) => (
        <div key={v.id} className="portal-visit">
          <div className="row-gap" style={{ justifyContent: 'space-between' }}><b>{date(v.date)}</b><small className="muted">{pick(d.doctors.find((x) => x.id === v.doctorId) || {}, 'name')}</small></div>
          {(v.diagnosis || v.complaint) && <p className="small">{v.diagnosis || v.complaint}{(v.icd || []).length > 0 && <span className="mono muted"> · {v.icd.join(' · ')}</span>}</p>}
          {v.rx.length > 0 && <ul className="hist">{v.rx.map((r, i) => <li key={i}><b dir="ltr">{r.name}</b> {r.dose} {r.freq} {r.days ? `· ${r.days} ${t('days')}` : ''}</li>)}</ul>}
          {v.advice && <p className="tiny muted">{v.advice}</p>}
        </div>))}
      <p className="tiny muted">{t('These are the notes the clinic recorded for you. If something looks wrong, tell the clinic; do not change any medicine on your own.')}</p>
    </section>}

    {tab === 'results' && <section className="card">
      <div className="card-h"><h2>{t('Lab results')}</h2></div>
      {view.labs.length === 0 ? <Empty>{t('No lab orders yet.')}</Empty> : view.labs.slice(0, 10).map((o) => (
        <div key={o.id} className="portal-visit">
          <div className="row-gap" style={{ justifyContent: 'space-between' }}><b>{date(o.date)}</b><small className="muted">{o.status === 'resulted' ? t('Resulted') : t('In progress')}</small></div>
          <table className="tbl"><tbody>{o.tests.map((x) => (
            <tr key={x.id}><td>{lang === 'ar' && x.nameAr ? x.nameAr : x.name}</td><td className="mono" dir="ltr">{x.value === null ? '-' : `${x.value} ${x.unit}`}</td><td>{x.flag && FLAG[x.flag] ? <span className={x.flag === 'normal' ? 'ok-s' : 'err'}>{t(FLAG[x.flag])}</span> : null}</td></tr>))}</tbody></table>
        </div>))}
      <p className="tiny muted">{t('Reference ranges differ by lab and by age. Ask your doctor what a result means for you.')}</p>
    </section>}

    {tab === 'files' && <section className="card">
      <div className="card-h"><h2>{t('X-rays and reports')}</h2><span className="tag">{view.files.length}</span></div>
      {view.files.length === 0 ? <Empty>{t('No files yet.')}</Empty> : (
        <div className="thumbs">{view.files.map((f) => (
          <figure key={f.id} className="thumb" onClick={() => openFile(f)}>
            {f.thumb ? <img src={f.thumb} alt={f.title} /> : <div className="pdf">PDF</div>}
            <figcaption><b>{f.title}</b><small>{t({ xray: 'X-ray', photo: 'Photo', report: 'Lab / report' }[f.kind] || f.kind)} · {date(f.date)}</small></figcaption>
          </figure>))}</div>
      )}
      <p className="tiny muted">{t('These are the X-rays, photos and reports the clinic attached to your record. Tap one to open it.')}</p>
    </section>}

    {tab === 'bills' && <section className="card">
      <div className="card-h"><h2>{t('Bills')}</h2><span className="tag">{t('To pay')}: {money(view.balance)}</span></div>
      {view.invoices.length === 0 ? <Empty>{t('No invoices yet.')}</Empty> : <table className="tbl"><tbody>{view.invoices.slice(0, 15).map((i) => (
        <tr key={i.id}><td>{date(i.date)}</td><td className="mono" dir="ltr">{money(i.total)}</td><td className="mono" dir="ltr">{money(i.paid)}</td><td className="mono" dir="ltr"><b>{money(i.due)}</b></td></tr>))}</tbody></table>}
      <p className="tiny muted">{t('Payments are recorded at the clinic. Nothing is paid inside this page.')}</p>
    </section>}

    {file && <Modal title={file.title} onClose={closeFile} wide>
      {fileErr === 'no_bytes' ? <p className="muted">{t('This file is not stored on the clinic server yet. Ask the clinic for a copy.')}</p>
        : fileErr ? <p className="err">{t('Could not open this file. Try again in a moment.')}</p>
        : !fileUrl ? <p className="muted">{t('Opening…')}</p>
        : file.mime === 'application/pdf' ? <a className="btn primary" href={fileUrl} target="_blank" rel="noreferrer">{t('Open PDF')}</a>
        : <div className="viewer"><img src={fileUrl} alt={file.title} /></div>}
    </Modal>}

    <p className="tiny muted" style={{ textAlign: 'start' }}>{t('This portal shows the records this clinic keeps for you. It checks the code the clinic gave you and your date of birth. It is not a national identity check.')}</p>
  </>);
}
