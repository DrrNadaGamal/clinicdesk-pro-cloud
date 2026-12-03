import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData, save, log, getState } from '../store.js';
import { useT } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';
import { Icon } from '../ui.jsx';
import { today, addDays, freeSlots, isWorkingDay, uid, waLink, messageText } from '../util.js';
import { SERVICES } from '../seed.js';
import { newRef } from './Appointments.jsx';
import { detectIntent, matchDoctor, matchService, parseDay, parsePhone, parseTime, parseName, resolveDay, nearestSlot } from '../waNlu.js';

// A WhatsApp-shaped booking assistant. The conversation runs in this page: it reads the clinic's real
// free slots, understands what the patient types (Egyptian Arabic or English) and writes a real booking
// request into the same schedule. Answering on the clinic's own WhatsApp number without a person needs
// the WhatsApp Business API and a server, which this demo does not have.
export default function WhatsAppBooking() {
  const d = useData(); const { t, lang, pick, day } = useT();
  const clinic = d.settings.clinic;
  const [params] = useSearchParams();
  const [msgs, setMsgs] = useState([]);
  const [step, setStep] = useState('doctor');
  const [sel, setSel] = useState({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' });
  const [text, setText] = useState(''); const [done, setDone] = useState(null);
  const endRef = useRef(null);
  const stateRef = useRef(sel); stateRef.current = sel;
  const doneRef = useRef(done); doneRef.current = done;
  const say = (who, body) => setMsgs((m) => [...m, { who, body, id: uid('m') }]);

  useEffect(() => {
    const preset = d.doctors.find((x) => x.id === params.get('d'));
    if (preset) {
      setMsgs([
        { who: 'bot', body: t('Welcome to {clinic}. I am the booking assistant. I can book you an appointment here in the chat.', { clinic: lang === 'ar' ? clinic.nameAr : clinic.name }), id: uid('m') },
        { who: 'bot', body: t('You are booking with {doctor}. What do you need? {services}', { doctor: pick(preset, 'name'), services: preset.services.map((s) => (lang === 'ar' ? SERVICES[s].ar : SERVICES[s].en)).join(' · ') }), id: uid('m') },
      ]);
      setSel({ doctorId: preset.id, service: preset.services[0], date: null, time: null, name: '', phone: '' }); setStep('service'); setDone(null);
      return;
    }
    setMsgs([{ who: 'bot', body: t('Welcome to {clinic}. I am the booking assistant. I can book you an appointment here in the chat.', { clinic: lang === 'ar' ? clinic.nameAr : clinic.name }), id: uid('m') },
      { who: 'bot', body: t('Which doctor do you want?'), id: uid('m') }]);
    setStep('doctor'); setSel({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' }); setDone(null);
  }, [lang]); // eslint-disable-line

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  // if the patient gives a name and phone but leaves without booking, keep them for a follow-up
  useEffect(() => () => {
    const s = stateRef.current;
    if (!doneRef.current && (s.phone || (s.name && s.phone))) saveLead(s, 'left the chat before booking');
  }, []); // eslint-disable-line

  const doc = d.doctors.find((x) => x.id === sel.doctorId);
  const svc = (k) => (lang === 'ar' ? SERVICES[k].ar : SERVICES[k].en);
  const svcPrice = (k) => SERVICES[k]?.price;
  const days = doc ? Array.from({ length: 21 }, (_, i) => addDays(today(), i)).filter((k) => isWorkingDay(doc, k)).slice(0, 6) : [];
  const slots = doc && sel.date ? freeSlots(doc, sel.date, getState().appointments).slice(0, 8) : [];

  const saveLead = async (s, note) => {
    if (!s.phone) return null;
    return save('waLeads', { id: uid('l'), name: s.name || '', phone: s.phone, doctorId: s.doctorId || null, service: s.service || null, date: s.date || null, note, status: 'open', ts: Date.now() }, { pub: true });
  };

  const chooseDoctor = (x) => { say('me', pick(x, 'name')); setSel({ ...sel, doctorId: x.id, service: x.services[0] }); setStep('service'); say('bot', t('What do you need? {services}', { services: x.services.map(svc).join(' · ') })); };
  const chooseService = (s) => { say('me', svc(s)); setSel({ ...sel, service: s }); setStep('day'); say('bot', t('Which day suits you?')); };
  const chooseDay = (k) => { say('me', day(k)); setSel({ ...sel, date: k }); setStep('slot'); say('bot', t('These times are free on {day}:', { day: day(k) })); };
  const chooseSlot = (s) => {
    say('me', s); setSel({ ...sel, time: s });
    if (sel.name) { setStep('phone'); return say('bot', t('Thanks, {name}. What is your phone number (WhatsApp)?', { name: sel.name })); }
    setStep('name'); say('bot', t('Almost done. What is your full name?'));
  };

  const listSlots = (dateKey) => {
    setSel((s) => ({ ...s, date: dateKey, time: null }));
    const free = freeSlots(doc, dateKey, getState().appointments).slice(0, 8);
    setStep('slot');
    if (free.length === 0) { say('bot', t('No free times that day. Try another day.')); setStep('day'); return; }
    say('bot', t('These times are free on {day}:', { day: day(dateKey) }));
  };

  const bookWith = async (phone) => {
    const st = getState();
    const fresh = freeSlots(doc, sel.date, st.appointments);
    if (!fresh.includes(sel.time)) {
      say('bot', t('Sorry, that time was taken while we were talking. These are still free on {day}:', { day: day(sel.date) }));
      setStep('slot'); setSel((s) => ({ ...s, time: null }));
      return;
    }
    const a = await save('appointments', { id: uid('a'), ref: newRef(), patientId: null, guest: { name: sel.name, phone }, doctorId: sel.doctorId, date: sel.date, time: sel.time, service: sel.service, status: 'pending', source: 'whatsapp', createdAt: Date.now() }, { pub: true });
    log('whatsapp booking request', 'appointment', `${sel.name} ${sel.date} ${sel.time}`);
    setSel((s) => ({ ...s, phone })); setDone(a); setStep('done');
    say('bot', t('Booked: {name}, {doctor}, {day} at {time}. Your reference is {ref}. The clinic will confirm it here.', { name: sel.name, doctor: pick(doc, 'name'), day: day(sel.date), time: sel.time, ref: a.ref }));
  };

  const setStatus = async (status, note) => {
    if (!done) return;
    const upd = await save('appointments', { ...done, status });
    log(`patient ${note} from the chat`, 'appointment', done.ref);
    setDone(upd);
  };

  const cancelBooking = async () => {
    await setStatus('cancelled', 'cancelled');
    say('bot', t('Your appointment {ref} is cancelled and the time is free again for someone else.', { ref: done.ref }));
    setStep('doctor'); setSel({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' }); setDone(null);
    say('bot', t('Which doctor do you want?'));
  };

  const restart = () => { setMsgs([{ who: 'bot', body: t('Starting again. Which doctor do you want?'), id: uid('m') }]); setStep('doctor'); setSel({ doctorId: null, service: null, date: null, time: null, name: '', phone: '' }); setDone(null); };

  // one place that reads what the patient typed, whatever step the chat is on
  const handle = async () => {
    const v = text.trim(); if (!v) return;
    setText(''); say('me', v);
    const intent = detectIntent(v);

    if (done) {
      if (intent === 'cancel') return cancelBooking();
      if (intent === 'reschedule') {
        await setStatus('cancelled', 'moved');
        say('bot', t('Sure. Which day would you like instead?'));
        setSel({ ...sel, date: null, time: null }); setDone(null); setStep('day'); return;
      }
      if (intent === 'thanks') return say('bot', t('You are welcome.'));
      return say('bot', t('Your booking reference is {ref}. You can type "cancel" to cancel it or "another time" to move it.', { ref: done.ref }));
    }

    if (intent === 'price') {
      const s = sel.service || (doc ? doc.services[0] : 'consult');
      return say('bot', t('A {service} is {price}.', { service: svc(s), price: `${svcPrice(s)} EGP` }));
    }
    if (intent === 'hours' && doc) return say('bot', t('{doctor} sees patients from {start} to {end}.', { doctor: pick(doc, 'name'), start: doc.start, end: doc.end }));
    if (intent === 'cancel' && !done) {
      await saveLead(sel, 'said they would not book');
      say('bot', t('No problem. If you change your mind, the booking page is always open.'));
      return setStep('doctor');
    }
    if (intent === 'thanks') return say('bot', t('You are welcome.'));

    const docHit = matchDoctor(v, d.doctors);
    if (docHit && step !== 'name' && step !== 'phone') return chooseDoctor(docHit);

    const phone = parsePhone(v);
    if (phone) {
      if (sel.name && sel.date && sel.time) return bookWith(phone);
      setSel({ ...sel, phone });
      if (!sel.name) { setStep('name'); return say('bot', t('Thanks. What is your full name?')); }
      if (!sel.date) { setStep('day'); return say('bot', t('Which day suits you?')); }
    }

    const dayParsed = parseDay(v);
    if (dayParsed && doc) {
      const key = resolveDay(dayParsed);
      if (key) {
        if (!isWorkingDay(doc, key)) { say('bot', t('The doctor does not work on {day}. These days are open:', { day: day(key) })); return setStep('day'); }
        const asked = parseTime(v);
        if (asked) {
          const near = nearestSlot(asked, freeSlots(doc, key, getState().appointments));
          if (near) { setSel((s) => ({ ...s, date: key, time: near })); setStep('name'); return say('bot', t('{time} on {day} is free. What is your full name?', { time: near, day: day(key) })); }
        }
        return listSlots(key);
      }
    }

    const time = parseTime(v);
    if (time && doc) {
      const dateKey = sel.date || [today(), ...days].find((k) => nearestSlot(time, freeSlots(doc, k, getState().appointments)));
      if (!dateKey) { say('bot', t('I could not find a free time near {time}. Which day suits you?', { time })); return setStep('day'); }
      const free = freeSlots(doc, dateKey, getState().appointments);
      const pickTime = nearestSlot(time, free);
      if (!pickTime) { say('bot', t('That time is taken. These are free on {day}:', { day: day(dateKey) })); setSel((s) => ({ ...s, date: dateKey })); return setStep('slot'); }
      setSel((s) => ({ ...s, date: dateKey, time: pickTime }));
      setStep('name'); return say('bot', t('{time} on {day} is free. What is your full name?', { time: pickTime, day: day(dateKey) }));
    }

    if (step === 'service' && doc) { const s = matchService(v, doc.services); if (s) return chooseService(s); }
    if (step === 'slot') {
      const nm = parseName(v);
      if (nm) { setSel((s) => ({ ...s, name: nm })); return say('bot', t('Nice to meet you, {name}. Which of the times above suits you?', { name: nm })); }
    }
    if (step === 'name') {
      const nm = parseName(v);
      if (nm) { setSel((s) => ({ ...s, name: nm })); setStep('phone'); return say('bot', t('Thanks, {name}. What is your phone number (WhatsApp)?', { name: nm })); }
    }
    if (step === 'phone') return say('bot', t('That does not look like a phone number. Try again, for example 01000000000.'));
    const earlyName = parseName(v);
    if (earlyName && !sel.name) { setSel((s) => ({ ...s, name: earlyName })); return say('bot', t('Nice to meet you, {name}. Let us continue.', { name: earlyName })); }

    say('bot', t('I did not catch that. You can type a day like "tomorrow" or "Sunday", a time like "6:30", or pick one of the options.'));
  };

  const reminderPreview = done ? messageText('reminder', lang, { patient: sel.name, doctor: doc, appt: done, clinic }) : '';

  return (
    <div className="wa-page">
      <header className="wa-head">
        <Link to="/" className="wa-back" aria-label="Back"><Icon name="out" size={18} /></Link>
        <span className="wa-ava"><Icon name="send" size={18} /></span>
        <div className="wa-who"><b>{lang === 'ar' ? clinic.nameAr : clinic.name}</b><small>{t('Booking assistant · replies instantly')}</small></div>
        <LangSwitch />
      </header>

      <main className="wa-body">
        {msgs.map((m) => <div key={m.id} className={`wa-bub ${m.who}`}>{m.body}</div>)}

        {step === 'doctor' && <div className="wa-quick">{d.doctors.map((x) => <button key={x.id} onClick={() => chooseDoctor(x)}>{pick(x, 'name')} · {pick(x, 'specialty')}</button>)}</div>}
        {step === 'service' && doc && <div className="wa-quick">{doc.services.map((s) => <button key={s} onClick={() => chooseService(s)}>{svc(s)}</button>)}</div>}
        {step === 'day' && <div className="wa-quick">{days.map((k) => <button key={k} onClick={() => chooseDay(k)}>{day(k)}</button>)}</div>}
        {step === 'slot' && <div className="wa-quick">{slots.length === 0 ? <button onClick={() => { setStep('day'); say('bot', t('No free times that day. Try another day.')); }}>{t('Pick another day')}</button> : slots.map((s) => <button key={s} onClick={() => chooseSlot(s)}>{s}</button>)}</div>}
        {done && (
          <div className="wa-done">
            <p><b>{t('Reference')}: {done.ref}</b></p>
            <a className="btn primary" href={waLink(clinic.phone, t('Booking {ref}: {name}, {doctor}, {day} at {time}', { ref: done.ref, name: sel.name, doctor: pick(doc, 'name'), day: day(sel.date), time: sel.time }))} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> {t('Send it to the clinic on WhatsApp')}</a>
            <button className="btn" onClick={restart}>{t('Book another')}</button>
          </div>
        )}
        {done && done.status === 'pending' && (
          <div className="wa-remind">
            <p className="wa-remind-h"><Icon name="bell" size={14} /> {t('Reminder the patient receives before the visit')}</p>
            <p className="wa-remind-msg">{reminderPreview}</p>
            <div className="wa-remind-btns">
              <button className="on" onClick={async () => { await setStatus('scheduled', 'confirmed'); say('bot', t('Thank you, {name}. Your appointment {ref} is confirmed.', { name: sel.name, ref: done.ref })); }}>{t('I will come')}</button>
              <button onClick={async () => { await setStatus('cancelled', 'cancelled'); say('bot', t('Your appointment {ref} is cancelled and the time is free again for someone else.', { ref: done.ref })); }}>{t('Cancel it')}</button>
              <button onClick={async () => { await setStatus('cancelled', 'moved'); say('bot', t('Sure. Which day would you like instead?')); setSel({ ...sel, date: null, time: null }); setDone(null); setStep('day'); }}>{t('Move it')}</button>
            </div>
            <small className="tiny">{t('These are the two buttons the patient gets in WhatsApp; here they update the real appointment, and a cancelled time goes back to the free slots.')}</small>
          </div>
        )}

        <div ref={endRef} />
      </main>

      <footer className="wa-foot">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handle()} placeholder={t('Type a message…')} />
        <button className="wa-send" onClick={handle} aria-label="Send"><Icon name="send" size={18} /></button>
      </footer>
      <p className="wa-note">
        {t('This chat is a simulation of a WhatsApp booking bot running in the page: it reads the clinic’s real free times and writes a real booking request into the schedule. Running it on the clinic’s own WhatsApp number needs the WhatsApp Business API and a server.')}
      </p>
    </div>
  );
}
