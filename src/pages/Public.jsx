import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData, save, log } from '../store.js';
import { SERVER, usePublicData, PublicLoading, pubBook, pubBooking, pubCheckin } from '../server.jsx';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon, Badge, Avatar, QR } from '../ui.jsx';
import { today, addDays, freeSlots, isWorkingDay, uid, waLink, timeToMin, minToTime, checkInLink, checkInPage, checkInState, nextQueueNo, aheadOf } from '../util.js';
import { SERVICES } from '../seed.js';
import { newRef } from './Appointments.jsx';

export function Book() { const d = usePublicData(); return d.loading ? <PublicLoading failed={d.failed} /> : <BookView d={d} />; }
function BookView({ d }) {
  const { t, lang, pick, day, date: fdate } = useT(); const clinic = d.settings.clinic;
  const [doctorId, setDoctorId] = useState(null); const [service, setService] = useState(null); const [date, setDate] = useState(null); const [time, setTime] = useState(null);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [err, setErr] = useState(''); const [done, setDone] = useState(null);
  const [q, setQ] = useState({ ref: '', phone: '' }); const [found, setFound] = useState(undefined);
  const [spec, setSpec] = useState('all');
  const specs = [...new Set(d.doctors.map((x) => x.specialty))];
  const shown = d.doctors.filter((x) => spec === 'all' || x.specialty === spec);
  const doc = d.doctors.find((x) => x.id === doctorId);
  const days = doc ? Array.from({ length: 21 }, (_, i) => addDays(today(), i)).filter((k) => isWorkingDay(doc, k)).slice(0, 10) : [];
  const slots = doc && date ? freeSlots(doc, date, d.appointments) : [];
  const isTurn = !!doc && doc.bookingMode === 'turn';
  const turn = (() => {
    if (!isTurn || !date) return null;
    const booked = d.appointments.filter((a) => !a.deleted && a.doctorId === doc.id && a.date === date && a.status !== 'cancelled' && a.status !== 'declined').length;
    const max = doc.maxPerDay || null;
    return { no: booked + 1, booked, max, approx: minToTime(timeToMin(doc.start) + booked * doc.slot), full: !!max && booked >= max };
  })();
  const svc = (k) => (lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en);

  const submit = async () => {
    if (name.trim().length < 3) return setErr(t('Enter your full name.'));
    if (!/^\+?[\d\s-]{8,}$/.test(phone)) return setErr(t('Enter a valid phone number.'));
    if (!isTurn && !freeSlots(doc, date, d.appointments).includes(time)) { setTime(null); return setErr(t('That time was just taken. Please pick another.')); }
    if (isTurn && turn?.full) return setErr(t('This day is full. Please pick another day.'));
    if (SERVER) {
      try { const r = await pubBook({ name: name.trim(), phone: phone.trim(), doctorId, date, time, service, bookingType: isTurn ? 'turn' : 'slot' }); setDone(r.appt); }
      catch (e) { if (e.message === 'taken') { setTime(null); setErr(t('That time was just taken. Please pick another.')); } else if (e.message === 'full') setErr(t('This day is full. Please pick another day.')); else setErr(t('Could not send the request. Please try again.')); }
      return;
    }
    const a = await save('appointments', { id: uid('a'), ref: newRef(), patientId: null, guest: { name: name.trim(), phone: phone.trim() }, doctorId, date, time, service, status: 'pending', source: 'online', bookingType: isTurn ? 'turn' : 'slot', turnNo: isTurn ? turn.no : null, createdAt: Date.now() }, { pub: true });
    log('online booking request', 'appointment', `${name.trim()} ${date} ${time}`); setDone(a);
  };
  const lookup = async () => {
    if (SERVER) { try { const r = await pubBooking({ ref: q.ref, phone: q.phone }); setFound(r.found ? r.appt : null); } catch { setFound(null); } return; }
    const dig = q.phone.replace(/\D/g, '');
    setFound(d.appointments.find((a) => !a.deleted && a.ref.toLowerCase() === q.ref.trim().toLowerCase() && ((a.guest?.phone || d.patients.find((p) => p.id === a.patientId)?.phone || '').replace(/\D/g, '') === dig)) || null);
  };
  const live = found ? (SERVER ? found : d.appointments.find((a) => a.id === found.id)) : null;
  const STATUS_NOTE = { pending: 'Waiting for the clinic to confirm. You will get a message.', scheduled: 'Confirmed. See you then!', checked_in: 'You are checked in.', in_progress: 'The doctor is ready for you.', completed: 'Visit completed.', cancelled: 'This booking was cancelled.', declined: 'The clinic could not confirm this time. Please book another slot.', no_show: 'Marked as missed.' };

  return (
    <div className="public">
      <header className="pub-head"><div className="brand dark"><span className="mark"><Icon name="plus" /></span><div><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{lang === 'ar' ? clinic.taglineAr : clinic.tagline}</small></div></div><LangSwitch /></header>
      <main className="pub-main">
        {done ? (
          <section className="card done">
            <div className="big-check"><Icon name="check" size={34} /></div>
            <h1>{t('Request sent')}</h1>
            <p>{t('The clinic will confirm your appointment by message.')}</p>
            <div className="ref">{done.ref}</div>
            <QR text={checkInLink(done.ref)} size={150} label={`${t('Booking')} ${done.ref}`} />
            <p className="qr-note">{t('Scan this code when you arrive to check yourself in, or show it at reception. The clinic still confirms the time by message.')}</p>
            <p className="muted">{day(done.date)} · {done.time}<br />{pick(doc, 'name')} · {svc(done.service)}</p>
            {done.turnNo && <p className="summary">{t('Your turn number')}: <b>{done.turnNo}</b> · {t('come around')} {done.time}</p>}
            <div className="row-gap center">
              <a className="btn" href={waLink(clinic.phone, `${t('Booking')} ${done.ref}`)} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> {t('Message the clinic')}</a>
              <button className="btn primary" onClick={() => { setDone(null); setTime(null); setDate(null); setDoctorId(null); setService(null); setName(''); setPhone(''); }}>{t('Book another')}</button>
            </div>
          </section>
        ) : (
          <>
            <h1>{t('Book an appointment')}</h1>
            <p className="muted">{t('Choose a doctor and a time. It takes one minute. No account needed.')}</p>
            <section className="card step"><h2><span className="n">1</span> {t('Doctor')}</h2>
              <div className="spec-filter" role="group" aria-label={t('Specialty')}>
                <button className={`chip ${spec === 'all' ? 'on' : ''}`} onClick={() => setSpec('all')}>{t('All')}</button>
                {specs.map((s) => <button key={s} className={`chip ${spec === s ? 'on' : ''}`} onClick={() => setSpec(s)}>{pick(d.doctors.find((x) => x.specialty === s), 'specialty')}</button>)}
              </div>
              <div className="doc-grid">{shown.map((x) => { const freeToday = freeSlots(x, today(), d.appointments).length > 0 || (x.bookingMode === 'turn' && isWorkingDay(x, today())); return <button key={x.id} className={`doc-card ${doctorId === x.id ? 'on' : ''}`} onClick={() => { setDoctorId(x.id); setService(x.services[0]); setDate(null); setTime(null); }} style={{ '--c': x.color }}><Avatar name={x.name} /><b>{pick(x, 'name')}</b><small>{pick(x, 'specialty')}</small><span className={`free-tag ${freeToday ? '' : 'none'}`}>{freeToday ? t('Free times today') : t('Not available today')}</span></button>; })}</div></section>
            {doc && <section className="card step"><h2><span className="n">2</span> {t('Service and day')}</h2>
              <div className="chips">{doc.services.map((s) => <button key={s} className={`chip ${service === s ? 'on' : ''}`} onClick={() => setService(s)}>{svc(s)}</button>)}</div>
              <div className="days">{days.map((k) => <button key={k} className={`day ${date === k ? 'on' : ''}`} onClick={() => { setDate(k); setTime(null); }}><small>{new Date(k + 'T12:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short' })}</small><b>{new Date(k + 'T12:00').getDate().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')}</b><small>{new Date(k + 'T12:00').toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { month: 'short' })}</small></button>)}</div></section>}
            {doc && date && !isTurn && <section className="card step"><h2><span className="n">3</span> {t('Time')}</h2>
              {slots.length === 0 ? <p className="muted">{t('No free times on this day. Try another day.')}</p> : <div className="slots">{slots.map((s) => <button key={s} className={`slot ${time === s ? 'on' : ''}`} onClick={() => setTime(s)}>{s}</button>)}</div>}</section>}
            {doc && date && isTurn && <section className="card step"><h2><span className="n">3</span> {t('Your turn')}</h2>
              {turn?.full ? <p className="muted">{t('This day is full. Please pick another day.')}</p> : (
                <>
                  <div className="turncard"><div className="no">{turn.no}</div><div><b>{t('Turn number')} {turn.no}</b>
                    <p className="muted small">{t('Approximate time')}: {turn.approx}{turn.max ? ` · ${turn.booked} ${t('of')} ${turn.max} ${t('booked')}` : ''}</p></div></div>
                  <button className="btn primary" onClick={() => setTime(turn.approx)}>{t('Take this turn')}</button>
                  <p className="tiny muted">{t('This clinic works by turn number on this day, not fixed times. Your number comes in the confirmation message.')}</p>
                </>
              )}</section>}
            {time && <section className="card step"><h2><span className="n">4</span> {t('Your details')}</h2>
              <div className="form-grid"><label className="field"><span>{t('Full name')}</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
                <label className="field"><span>{t('Phone (WhatsApp)')}</span><input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" inputMode="tel" placeholder="+20 10 0000 0000" autoComplete="tel" /></label></div>
              <div className="summary">{pick(doc, 'name')} · {day(date)} · <b>{time}</b></div>
              {err && <p className="err">{err}</p>}
              <button className="btn primary block" onClick={submit}>{t('Request this appointment')}</button></section>}
            {err && !time && <p className="err">{err}</p>}
          </>
        )}
        <section className="card step"><h2><Icon name="clock" size={17} /> {t('Check my booking')}</h2>
          <div className="form-grid"><label className="field"><span>{t('Booking reference')}</span><input value={q.ref} onChange={(e) => setQ({ ...q, ref: e.target.value })} placeholder="CD-XXXXX" dir="ltr" /></label>
            <label className="field"><span>{t('Phone used to book')}</span><input value={q.phone} onChange={(e) => setQ({ ...q, phone: e.target.value })} dir="ltr" inputMode="tel" /></label></div>
          <button className="btn" onClick={lookup}>{t('Check')}</button>
          {found === null && <p className="err">{t('No booking found with these details.')}</p>}
          {live && <div className="lookup"><Badge status={live.status} /><b>{day(live.date)} · {live.time}</b><span className="muted">{pick(d.doctors.find((x) => x.id === live.doctorId), 'name')}</span><p>{t(STATUS_NOTE[live.status])}</p>{(live.status === 'scheduled' || live.status === 'pending') && <QR text={checkInLink(live.ref)} size={120} label={live.ref} />}</div>}
        </section>
        {!SERVER && <p className="tiny muted center">{t('Demo: bookings are stored in this browser and appear in the clinic app opened in the same browser.')} <Link to="/">{t('Open the clinic app')}</Link> · <Link to="/wa">{t('Try the WhatsApp booking chat')}</Link></p>}
      </main>
    </div>
  );
}

// ---- waiting-room screen ----
// Audio is a bonus, never a blocker: a TV or tablet blocks sound until someone taps the toggle once.
function chime() {
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = new C(); const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = 880; o.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.22, c.currentTime + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.9);
    o.start(); o.stop(c.currentTime + 0.95);
    setTimeout(() => { try { c.close(); } catch { /* already closed */ } }, 1500);
  } catch { /* no audio here */ }
}
function speak(text, lang) {
  try {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch { /* no voice here */ }
}

export function Queue() { const d = usePublicData(1500); return d.loading ? <PublicLoading failed={d.failed} /> : <QueueView d={d} />; }
function QueueView({ d }) {
  const { t, pick, lang } = useT(); const [now, setNow] = useState(new Date());
  const [sound, setSound] = useState(false);
  const spoken = useRef(new Set());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  const T = today(); const first = (n) => { const w = (n || '').split(' ').filter(Boolean); return w.length > 1 ? `${w[0]} ${w[1][0]}.` : w[0]; };
  const name = (a) => first(a.patientId ? d.patients.find((p) => p.id === a.patientId)?.name : a.guest?.name);
  const todays = d.appointments.filter((a) => !a.deleted && a.date === T);
  const num = (n) => (lang === 'ar' ? Number(n).toLocaleString('ar-EG') : n);
  const docName = (id) => { const x = d.doctors.find((k) => k.id === id); return x ? pick(x, 'name') : ''; };
  const serving = todays.filter((a) => a.status === 'in_progress');
  const servingKey = serving.map((a) => `${a.id}:${a.queueNo}`).join(',');
  // v3.13: a newly called number gets a chime and is read out, so the room does not have to watch the screen.
  useEffect(() => {
    if (!sound) return;
    serving.forEach((a) => {
      const key = `${a.id}:${a.queueNo}`;
      if (spoken.current.has(key)) return;
      spoken.current.add(key);
      chime();
      speak(lang === 'ar' ? `رقم ${a.queueNo}، ${docName(a.doctorId)}` : `Number ${a.queueNo}, ${docName(a.doctorId)}`, lang === 'ar' ? 'ar-EG' : 'en-GB');
    });
  }, [servingKey, sound]);
  const avgWait = (list) => {
    const w = list.filter((a) => a.checkedAt).map((a) => Math.round((Date.now() - a.checkedAt) / 60000));
    return w.length ? Math.round(w.reduce((s, x) => s + x, 0) / w.length) : null;
  };
  return (
    <div className="queue">
      <header><div><b>{lang === 'ar' ? d.settings.clinic.nameAr : d.settings.clinic.name}</b><small>{t('Waiting room')}</small></div>
        <div className="q-tools"><button className={`q-sound ${sound ? 'on' : ''}`} onClick={() => { setSound(!sound); if (!sound) chime(); }} aria-pressed={sound} title={sound ? t('Sound on') : t('Sound off')}>{sound ? <Icon name="bell" size={18} /> : <Icon name="bell" size={18} />}<span>{sound ? t('Sound on') : t('Sound off')}</span></button>
          <div className="clock">{now.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</div><LangSwitch /></div></header>
      <div className="q-grid">
        {d.doctors.map((doc) => {
          const servingHere = todays.filter((a) => a.doctorId === doc.id && a.status === 'in_progress');
          const wait = todays.filter((a) => a.doctorId === doc.id && a.status === 'checked_in').sort((a, b) => a.queueNo - b.queueNo);
          const avg = avgWait(wait);
          return (
            <section key={doc.id} className={`q-card ${servingHere.length ? 'live' : ''}`} style={{ '--c': doc.color }}>
              <div className="q-doc"><b>{pick(doc, 'name')}</b><small>{pick(doc, 'specialty')} · {t('Room')} {doc.room}</small></div>
              <div className="q-now"><span>{t('Now serving')}</span>{servingHere.length ? servingHere.map((a) => <div key={a.id} className="big-no"><span className="no-in">{num(a.queueNo)}</span><small>{name(a)}</small></div>) : <div className="big-no dim">-</div>}</div>
              <div className="q-next"><span>{t('Waiting')} ({num(wait.length)}){avg !== null ? ` · ${t('about')} ${num(avg)} ${t('min')}` : ''}</span><div className="nums">{wait.slice(0, 6).map((a) => <i key={a.id}>{num(a.queueNo)}<small>{name(a)}</small></i>)}{wait.length === 0 && <em>{t('Nobody waiting')}</em>}</div></div>
            </section>
          );
        })}
      </div>
      <footer>
        <div className="q-foot">
          <QR text={checkInPage()} size={132} label={t('Scan this code to check in from your phone')} />
          <div><b>{t('Scan this code to check in from your phone')}</b><p>{t('Queue numbers update live when a patient checks in. Names are shortened for privacy.')}</p></div>
        </div>
      </footer>
    </div>
  );
}

// ---- patient self check-in (v3.13) ----
// The QR on a booking opens this page with the reference already in the link, so arriving is one tap
// instead of a line at reception. The desk's own check-in box still works for walk-ins.
export function CheckIn() { const d = usePublicData(); return d.loading ? <PublicLoading failed={d.failed} /> : <CheckInView d={d} />; }
function CheckInView({ d }) {
  const { t, lang, pick, day } = useT(); const clinic = d.settings.clinic;
  const [params] = useSearchParams();
  const urlRef = (params.get('ref') || '').toUpperCase();
  const [ref, setRef] = useState(urlRef);
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [verified, setVerified] = useState(SERVER ? false : !!urlRef);
  const [busy, setBusy] = useState(false);
  const [remote, setRemote] = useState(null);
  const T = today();
  const st = SERVER ? (remote ? { code: remote.code, appt: remote.appt } : { code: 'empty' }) : checkInState(d.appointments, ref, T);
  const a = SERVER ? (remote ? remote.appt : null) : (st.appt ? d.appointments.find((x) => x.id === st.appt.id) : null);
  const doc = SERVER ? (a ? a.doctor : null) : (a ? d.doctors.find((x) => x.id === a.doctorId) : null);
  // Server mode: the booking and its phone check live on the server; keep the patient's page fresh while it is open.
  useEffect(() => {
    if (!SERVER || !verified || !ref) return undefined;
    const i = setInterval(() => { pubCheckin({ ref, phone, action: 'status' }).then(setRemote).catch(() => {}); }, 3000);
    return () => clearInterval(i);
  }, [verified, ref, phone]);
  const nameOf = (x) => x.name || (x.patientId ? d.patients.find((p) => p.id === x.patientId)?.name : x.guest?.name) || '';
  const phoneOf = (x) => (x.patientId ? d.patients.find((p) => p.id === x.patientId)?.phone : x.guest?.phone) || '';
  const digits = (s) => String(s || '').replace(/\D/g, '');
  const svc = (k) => (SERVICES[k] ? (lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en) : k);
  const arNum = (n) => (lang === 'ar' ? Number(n).toLocaleString('ar-EG') : n);

  const find = async () => {
    setErr('');
    if (SERVER) {
      if (!ref.trim()) return setErr(t('Enter the booking reference from your message.'));
      setBusy(true);
      try {
        const r = await pubCheckin({ ref, phone, action: 'status' });
        if (r.code === 'not_found') return setErr(t('No booking found with this reference.') + ' ' + t('The phone number does not match this booking.'));
        if (r.code === 'other_day') return setErr(t('That booking is for {date}, not today.', { date: day(r.appt.date) }));
        setRemote(r); setVerified(true);
      } catch (e) { setErr(e.status === 429 ? t('Too many attempts. Try again in a few minutes.') : t('Could not reach the server.')); } finally { setBusy(false); }
      return;
    }
    const s = checkInState(d.appointments, ref, T);
    if (s.code === 'empty') return setErr(t('Enter the booking reference from your message.'));
    if (s.code === 'not_found') return setErr(t('No booking found with this reference.'));
    if (s.code === 'other_day') return setErr(t('That booking is for {date}, not today.', { date: day(s.appt.date) }));
    const typed = digits(phone);
    if (typed.length < 4 || !digits(phoneOf(s.appt)).endsWith(typed)) return setErr(t('The phone number does not match this booking.'));
    setVerified(true);
  };
  const arrive = async () => {
    if (!a || a.status !== 'scheduled') return;
    setBusy(true);
    if (SERVER) { try { setRemote(await pubCheckin({ ref, phone, action: 'arrive' })); } finally { setBusy(false); } return; }
    try {
      const extra = a.queueNo ? {} : { queueNo: nextQueueNo(d.appointments, a.doctorId, a.date) };
      await save('appointments', { ...a, ...extra, status: 'checked_in', checkedAt: a.checkedAt || Date.now(), arrival: 'self' }, { pub: true });
      log('self check-in', 'appointment', `${a.ref} ${nameOf(a)}`);
    } finally { setBusy(false); }
  };

  return (
    <div className="public">
      <header className="pub-head"><div className="brand dark"><span className="mark"><Icon name="plus" /></span><div><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{lang === 'ar' ? clinic.taglineAr : clinic.tagline}</small></div></div><LangSwitch /></header>
      <main className="pub-main">
        {!verified ? (
          <>
            <h1>{t('Check in for your appointment')}</h1>
            <p className="muted">{t('Enter the reference from your confirmation message. It takes a few seconds, and your queue number appears on the waiting-room screen.')}</p>
            <section className="card step">
              <div className="form-grid">
                <label className="field"><span>{t('Booking reference')}</span><input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="CD-XXXXX" dir="ltr" /></label>
                <label className="field"><span>{t('Phone used to book')}</span><input value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" inputMode="tel" onKeyDown={(e) => e.key === 'Enter' && find()} /></label>
              </div>
              {err && <p className="err">{err}</p>}
              <button className="btn primary block" onClick={find}>{t('Check my booking')}</button>
            </section>
            <p className="tiny muted center"><Link to="/book">{t('Book an appointment')}</Link> · <Link to="/queue">{t('Waiting-room screen')}</Link></p>
          </>
        ) : (
          <>
            {st.code === 'pending' && <section className="card"><h1>{t('Not confirmed yet')}</h1><p className="muted">{t('The clinic has not confirmed this booking yet. Please talk to reception when you arrive.')}</p></section>}
            {st.code === 'cancelled' && <section className="card"><h1>{t('This booking was cancelled')}</h1><p className="muted">{t('Please book a new time or talk to reception.')}</p><Link to="/book" className="btn">{t('Book an appointment')}</Link></section>}
            {st.code === 'finished' && <section className="card"><h1>{t('This visit is already finished')}</h1><p className="muted">{nameOf(st.appt)} · {day(st.appt.date)} · {st.appt.time}</p></section>}
            {st.code === 'ready' && a && (
              a.status === 'checked_in' ? (
                <section className="card done">
                  <div className="big-check"><Icon name="check" size={34} /></div>
                  <h1>{t('You are checked in')}</h1>
                  <div className="qnum-label">{t('Your queue number')}</div>
                  <div className="qnum">{lang === 'ar' ? Number(a.queueNo || 0).toLocaleString('ar-EG') : (a.queueNo || '-')}</div>
                  <p>{pick(doc, 'name')} · {t('Room')} {doc?.room || '-'}</p>
                  <p className="muted">{(SERVER ? (remote.ahead || 0) : aheadOf(d.appointments, a)) === 0 ? t('You are next.') : t('{n} waiting before you.', { n: arNum(SERVER ? remote.ahead : aheadOf(d.appointments, a)) })}</p>
                  <p className="tiny muted">{t('Watch the waiting-room screen for your number.')}</p>
                  <Link to="/queue" className="btn">{t('Open the waiting-room screen')}</Link>
                </section>
              ) : a.status === 'in_progress' ? (
                <section className="card done">
                  <div className="big-check"><Icon name="bell" size={34} /></div>
                  <h1>{t('The doctor is calling you')}</h1>
                  <p className="muted">{pick(doc, 'name')} · {t('Room')} {doc?.room || '-'}</p>
                </section>
              ) : (
                <section className="card done">
                  <h1>{t('Check in for your appointment')}</h1>
                  <p>{nameOf(a)}</p>
                  <p className="muted">{day(a.date)} · <b>{a.time}</b><br />{pick(doc, 'name')} · {t('Room')} {doc?.room || '-'} · {svc(a.service)}</p>
                  <button className="btn primary block" disabled={busy} onClick={arrive}>{busy ? t('Working...') : t('I am here')}</button>
                  <p className="tiny muted">{t('Tapping here puts you in the queue. Keep this page open to see your number.')}</p>
                </section>
              )
            )}
            {!SERVER && <p className="tiny muted center">{t('Demo: this page and the clinic app share data when both are open in the same browser. With cloud sync on, it works across devices.')}</p>}
          </>
        )}
      </main>
    </div>
  );
}
