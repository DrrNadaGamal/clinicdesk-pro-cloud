import { useState, useEffect } from 'react';
import { useData, save, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Empty, Field } from '../ui.jsx';
import { messageText, waLink, smsLink, today, addDays, live, uid, fmtDay, checkInLink } from '../util.js';
import { waReady, waGetConfig, waSaveConfig, waDisconnect, waSend, waMessages, toIntl, WA_STATUS } from '../whatsapi.js';

const pickDoctor = (d, a) => { const doc = d.doctors.find((x) => x.id === a.doctorId); return doc ? (doc.nameAr || doc.name) : ''; };

export const contactOf = (d, a) => (a.patientId ? d.patients.find((p) => p.id === a.patientId) : { name: a.guest?.name, phone: a.guest?.phone });

export function MessageModal({ appt, kind, onClose, wa, onSent }) {
  const d = useData(); const { t, lang: ui, ts } = useT();
  const [lang, setLang] = useState(ui); const c = contactOf(d, appt); const doctor = d.doctors.find((x) => x.id === appt.doctorId);
  const [text, setText] = useState(() => messageText(kind, ui, { patient: c.name, doctor, appt, clinic: d.settings.clinic, link: checkInLink(appt.ref) }));
  const swap = (l) => { setLang(l); setText(messageText(kind, l, { patient: c.name, doctor, appt, clinic: d.settings.clinic, link: checkInLink(appt.ref) })); };
  const [copied, setCopied] = useState(false);
  const [waNote, setWaNote] = useState(null); const [waBusy, setWaBusy] = useState(false);
  const sendViaApi = async () => {
    setWaBusy(true); setWaNote(null);
    try {
      const template = kind === 'confirm' ? 'appointment_confirmation' : kind === 'reminder' ? 'appointment_reminder' : 'appointment_reminder';
      const r = await waSend({ to: c.phone, template, lang, params: { patient: c.name, doctor: pickDoctor(d, appt), date: appt.date, time: appt.time } });
      await mark('whatsapp_api'); if (onSent) onSent();
      setWaNote(WA_STATUS[r.status] || { tone: 'warn', text: r.status });
    } catch (e) {
      setWaNote({ tone: 'bad', text: e.message === 'not_configured' ? 'This clinic has no WhatsApp Business number connected yet.' : String(e.message || e) });
    } finally { setWaBusy(false); }
  };
  const mark = async (channel) => { await save('outbox', { id: uid('o'), ts: Date.now(), apptId: appt.id, kind, channel, lang, to: c.name, phone: c.phone, text, by: d.session?.name }); log('message prepared', 'message', `${kind} to ${c.name} via ${channel}`); };
  const KIND = { confirm: 'Confirmation', reminder: 'Reminder', declined: 'Could not confirm' };
  return (
    <Modal title={`${t(KIND[kind])} · ${c.name}`} onClose={onClose} foot={<button className="btn" onClick={onClose}>{t('Close')}</button>}>
      <div className="seg"><button className={lang === 'ar' ? 'on' : ''} onClick={() => swap('ar')}>العربية</button><button className={lang === 'en' ? 'on' : ''} onClick={() => swap('en')}>English</button></div>
      <textarea className="msg" rows="5" value={text} onChange={(e) => setText(e.target.value)} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
      <div className="row-gap">
        <a className="btn primary" href={waLink(c.phone, text)} target="_blank" rel="noreferrer" onClick={() => mark('whatsapp')}><Icon name="send" size={15} /> {t('Open in WhatsApp')}</a>
        <a className="btn" href={smsLink(c.phone, text)} onClick={() => mark('sms')}>SMS</a>
        <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); mark('copy'); }}>{copied ? t('Copied') : t('Copy')}</button>
      </div>
      {wa && wa.connected && (
        <div className="row-gap" style={{ marginTop: 8 }}>
          <button className="btn" disabled={waBusy} onClick={sendViaApi}><Icon name="send" size={15} /> {waBusy ? t('Working...') : t('Send on WhatsApp Business')}</button>
        </div>
      )}
      {waNote && <p className={waNote.tone === 'bad' ? 'err' : 'tiny muted'}>{waNote.text}</p>}
      <p className="tiny muted">{t(wa && wa.connected
        ? 'Sending from here goes through the clinic WhatsApp number, if the server runs in live mode. Otherwise it is recorded only, and the note above says so.'
        : 'The message opens ready-to-send in your own WhatsApp or SMS app. Fully automatic sending needs a WhatsApp Business or SMS gateway account, which this demo does not have.')}</p>
    </Modal>
  );
}


// The two messages the owner reads on WhatsApp every day: a morning summary of the day's bookings
// and an end-of-day closing message. Built from the same schedule and invoices the app already has.
export function dayReport(kind, d, t, lang, dateKey, money) {
  const pick = (o, k) => (lang === 'ar' && o[k + 'Ar'] ? o[k + 'Ar'] : o[k]);
  const appts = (d.appointments || []).filter((a) => !a.deleted && a.date === dateKey && a.status !== 'declined');
  const lines = [];
  if (kind === 'morning') {
    lines.push(`${t('Morning summary')} · ${fmtDay(dateKey, lang)}`);
    for (const doc of d.doctors) {
      const list = appts.filter((a) => a.doctorId === doc.id && a.status !== 'cancelled').sort((a, b) => a.time.localeCompare(b.time));
      if (!list.length) continue;
      lines.push(`${pick(doc, 'name')}: ${list.length} · ${list.map((a) => a.time).join(', ')}`);
    }
    const total = appts.filter((a) => a.status !== 'cancelled').length;
    const pend = appts.filter((a) => a.status === 'pending').length;
    lines.push(`${t('Total')}: ${total}${pend ? ` · ${pend} ${t('waiting for confirmation')}` : ''}`);
  } else {
    const seen = appts.filter((a) => a.status === 'completed').length;
    const noShow = appts.filter((a) => a.status === 'no_show').length;
    const cancelled = appts.filter((a) => a.status === 'cancelled').length;
    const collected = (d.invoices || []).filter((i) => !i.deleted && i.date === dateKey)
      .reduce((s, i) => s + (i.payments || []).reduce((x, p) => x + Number(p.amount || 0), 0), 0);
    lines.push(`${t('End of day')} · ${fmtDay(dateKey, lang)}`);
    lines.push(`${t('Seen')}: ${seen}`);
    lines.push(`${t('No-shows')}: ${noShow}`);
    lines.push(`${t('Cancelled')}: ${cancelled}`);
    lines.push(`${t('Collected')}: ${money(collected)}`);
  }
  return lines.join('\n');
}

export function ReportModal({ kind, dateKey, onClose }) {
  const d = useData(); const { t, lang, money } = useT();
  const [text, setText] = useState(() => dayReport(kind, d, t, lang, dateKey, money));
  const [copied, setCopied] = useState(false);
  const phone = d.settings.clinic.phone;
  return (
    <Modal title={kind === 'morning' ? t('Morning summary') : t('End of day')} onClose={onClose} foot={<button className="btn" onClick={onClose}>{t('Close')}</button>}>
      <textarea className="msg" rows="8" value={text} onChange={(e) => setText(e.target.value)} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
      <div className="row-gap">
        <a className="btn primary" href={waLink(phone, text)} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> {t('Open in WhatsApp')}</a>
        <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(text); setCopied(true); }}>{copied ? t('Copied') : t('Copy')}</button>
      </div>
      <p className="tiny muted">{t('This is the text the clinic owner would receive on WhatsApp each morning and at closing. The app builds it from the real schedule and invoices; sending it by itself needs the WhatsApp Business API and a server.')}</p>
    </Modal>
  );
}


// The clinic's own WhatsApp Business number. Everything here is real state from the server:
// connected or not, live or test mode, and the status WhatsApp itself reports back.
function WhatsAppBusiness({ onState, tick }) {
  const { t, ts } = useT();
  const [st, setSt] = useState(null); const [msgs, setMsgs] = useState([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState(''); const [token, setToken] = useState(''); const [wabaId, setWabaId] = useState('');
  const ready = waReady();

  const load = async () => {
    if (!ready) return;
    try { const c = await waGetConfig(); setSt(c); onState && onState(c); if (c.connected) { const m = await waMessages(); setMsgs(m.messages || []); } }
    catch (e) { setErr(t('Could not reach the server.')); }
  };
  useEffect(() => { load(); }, [tick]);

  const save = async () => {
    setBusy(true); setErr(''); setNote('');
    try { const r = await waSaveConfig({ phoneNumberId: phoneNumberId.trim(), token: token.trim(), wabaId: wabaId.trim() }); setToken(''); setNote(t('Saved on the server. Paste the webhook address below into Meta. Verify token: {v}', { v: r.verifyToken })); await load(); }
    catch (e) { setErr(e.message === 'invalid_config' ? t('The phone number id and the token are both needed.') : String(e.message || e)); }
    finally { setBusy(false); }
  };
  const drop = async () => { setBusy(true); try { await waDisconnect(); await load(); setNote(t('Disconnected.')); } finally { setBusy(false); } };

  if (!ready) return (
    <section className="card reports">
      <div className="card-h"><h2><Icon name="send" size={17} /> {t('WhatsApp Business')}</h2><span className="tag">{t('not connected')}</span></div>
      <p className="muted">{t('Sending from the clinic number needs the app connected to its server first: Settings then Cloud. Until then messages open ready to send in your own WhatsApp.')}</p>
    </section>
  );

  const webhook = st && st.connected ? ((JSON.parse(localStorage.getItem('cdp-cloud') || '{}').url || '') + '/api/wa/webhook') : '';

  return (
    <section className="card reports">
      <div className="card-h"><h2><Icon name="send" size={17} /> {t('WhatsApp Business')}</h2>
        <span className="tag">{st && st.connected ? (st.live ? t('live') : t('test mode')) : t('not connected')}</span></div>
      {st && st.connected ? (
        <>
          <table className="tbl"><tbody>
            <tr><td>{t('Phone number id')}</td><td className="mono" dir="ltr">{st.phoneNumberId}</td></tr>
            {st.wabaId && <tr><td>{t('Business account id')}</td><td className="mono" dir="ltr">{st.wabaId}</td></tr>}
            <tr><td>{t('Webhook address')}</td><td className="mono small-p" dir="ltr">{webhook}</td></tr>
            <tr><td>{t('Verify token')}</td><td className="mono" dir="ltr">{st.verifyToken}</td></tr>
          </tbody></table>
          <div className="row-gap" style={{ marginTop: 10 }}><button className="btn" disabled={busy} onClick={drop}>{t('Disconnect WhatsApp')}</button><button className="btn" disabled={busy} onClick={load}>{t('Refresh')}</button></div>
          {msgs.length > 0 && <ul className="hist">{msgs.slice(0, 6).map((m) => <li key={m.id}><b dir="ltr">{m.to}</b> · {t(m.template)} <small>{ts(m.at)} · {t((WA_STATUS[m.status] || {}).text || m.status)}</small></li>)}</ul>}
          {msgs.length === 0 && <p className="muted small">{t('No messages through the API yet.')}</p>}
        </>
      ) : (
        <>
          <p className="muted">{t('Connect the clinic number from Meta (WhatsApp Business Platform). The token is stored on your server, never in this browser.')}</p>
          <div className="form-grid">
            <Field label={t('Phone number id')}><input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} dir="ltr" /></Field>
            <Field label={t('Business account id (optional)')}><input value={wabaId} onChange={(e) => setWabaId(e.target.value)} dir="ltr" /></Field>
            <Field label={t('Permanent token')} span><input type="password" value={token} onChange={(e) => setToken(e.target.value)} dir="ltr" autoComplete="off" /></Field>
          </div>
          <button className="btn primary" disabled={busy || !phoneNumberId || !token} onClick={save}><Icon name="check" size={15} /> {busy ? t('Working...') : t('Save on the server')}</button>
        </>
      )}
      {err && <p className="err">{err}</p>}
      {note && <p className="tiny muted">{note}</p>}
      <p className="tiny muted">{t('Honest note: templates must be approved in Meta before a patient can receive them, and the server sends nothing unless it runs in live mode. Until then every message is recorded as test mode.')}</p>
    </section>
  );
}

export default function Notify() {
  const d = useData(); const { t, pick, date, ts } = useT(); const T = today();
  const [msg, setMsg] = useState(null); const [day, setDay] = useState(addDays(T, 1)); const [rep, setRep] = useState(null); const [wa, setWa] = useState(null); const [waTick, setWaTick] = useState(0);
  const list = d.appointments.filter((a) => !a.deleted && a.date === day && (a.status === 'scheduled' || a.status === 'pending')).sort((a, b) => a.time.localeCompare(b.time));
  const sent = (a, k) => d.outbox.some((o) => o.apptId === a.id && o.kind === k);
  const kindOf = (a) => (a.status === 'pending' ? 'confirm' : 'reminder');
  const doneN = list.filter((a) => sent(a, kindOf(a))).length; const next = list.find((a) => !sent(a, kindOf(a)));
  const log_ = [...d.outbox].sort((a, b) => b.ts - a.ts).slice(0, 12);
  return (
    <>
      <div className="topbar"><div><h1>{t('Messages to patients')}</h1><p className="muted">{t('Confirmations and reminders in Arabic or English, ready to send on WhatsApp or SMS.')}</p></div>
        <div className="row-gap"><button className="btn sm" onClick={() => setDay(addDays(day, -1))}>‹</button><input type="date" value={day} onChange={(e) => setDay(e.target.value)} /><button className="btn sm" onClick={() => setDay(addDays(day, 1))}>›</button></div></div>
      <div className="infobox">{t('Honest note: the app prepares the message and opens your own WhatsApp or SMS. Automatic sending without a click needs a WhatsApp Business or SMS provider account.')}</div>
      <WhatsAppBusiness onState={setWa} tick={waTick} />
      <section className="card reports">
        <div className="card-h"><h2><Icon name="send" size={17} /> {t('WhatsApp daily reports')}</h2></div>
        <p className="muted">{t('A morning summary of the day\'s bookings and a closing message at the end of the day, written for WhatsApp.')}</p>
        <div className="row-gap">
          <button className="btn primary" onClick={() => setRep({ kind: 'morning', dateKey: T })}><Icon name="bell" size={14} /> {t('Morning summary')}</button>
          <button className="btn" onClick={() => setRep({ kind: 'close', dateKey: T })}><Icon name="check" size={14} /> {t('End of day')}</button>
        </div>
      </section>
      <section className="card reports">
        <div className="card-h"><h2><Icon name="bell" size={17} /> {t('Reminder queue')}</h2><span className="tag">{doneN}/{list.length}</span></div>
        <div className="rq-progress"><i style={{ width: (list.length ? (doneN / list.length) * 100 : 0) + '%' }} /></div>
        {list.length === 0 ? <p className="muted">{t('No appointments to remind on this day.')}</p> : next
          ? <div className="row-gap"><button className="btn primary" onClick={() => setMsg({ a: next, kind: kindOf(next) })}><Icon name="send" size={14} /> {t('Remind next')}: {contactOf(d, next).name} · {next.time}</button></div>
          : <p className="ok-s"><Icon name="check" size={14} /> {t('Everyone on this day has been messaged.')}</p>}
        <p className="tiny muted">{t('One tap per patient: the app opens WhatsApp with the text filled in and you press send. Sending without a click needs a WhatsApp Business or SMS account, which this demo does not have.')}</p>
      </section>
      <div className="grid2">
        <section className="card"><div className="card-h"><h2>{t('Appointments on {day}', { day: date(day) })}</h2></div>
          {list.length === 0 ? <Empty>{t('No appointments to remind on this day.')}</Empty> : (
            <table className="tbl"><tbody>{list.map((a) => { const c = contactOf(d, a); return (
              <tr key={a.id}><td className="mono">{a.time}</td><td><b>{c.name}</b><small className="sub">{pick(d.doctors.find((x) => x.id === a.doctorId), 'name')}</small></td>
                <td><Badge status={a.status} /></td>
                <td className="actions"><button className="btn sm primary" onClick={() => setMsg({ a, kind: a.status === 'pending' ? 'confirm' : 'reminder' })}><Icon name="bell" size={13} /> {a.status === 'pending' ? t('Confirm') : t('Remind')}</button>{sent(a, a.status === 'pending' ? 'confirm' : 'reminder') && <span className="ok-s"><Icon name="check" size={14} /></span>}</td></tr>); })}</tbody></table>
          )}
        </section>
        <section className="card"><div className="card-h"><h2>{t('Message log')}</h2></div>
          {log_.length === 0 ? <Empty>{t('Nothing sent yet.')}</Empty> : <ul className="hist">{log_.map((o) => <li key={o.id}><b>{o.to}</b> · {o.channel} <small>{ts(o.ts)} · {o.kind}</small></li>)}</ul>}
        </section>
      </div>
      {msg && <MessageModal appt={msg.a} kind={msg.kind} wa={wa} onSent={() => setWaTick((n) => n + 1)} onClose={() => setMsg(null)} />}
      {rep && <ReportModal kind={rep.kind} dateKey={rep.dateKey} onClose={() => setRep(null)} />}
    </>
  );
}
