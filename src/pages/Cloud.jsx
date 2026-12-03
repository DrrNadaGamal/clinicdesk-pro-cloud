import { useState } from 'react';
import { useData, connectCloud, createCloudClinic, disconnectCloud, syncNow, pendingCount, can, log, hasLocalData, localRecordCount, serverRecordCount, pushAll, takeServerCopy } from '../store.js';
import { readCloud } from '../sync.js';
import { useT } from '../i18n.jsx';
import { Icon, Field } from '../ui.jsx';

const when = (ts, lang) => (ts ? new Date(ts).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

export default function Cloud() {
  const d = useData(); const { t, lang, pick } = useT();
  const [cfg, setCfg] = useState(() => readCloud());
  const [mode, setMode] = useState('signin');
  const [url, setUrl] = useState(() => readCloud()?.url || 'http://localhost:8787');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [clinicName, setClinicName] = useState(d.settings?.clinic?.name || ''); const [name, setName] = useState(d.session?.name || '');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const [join, setJoin] = useState(null);

  const edit = can('settings.edit');
  const pending = pendingCount();

  const fail = (e) => {
    const map = { bad_credentials: 'Wrong email or password.', email_taken: 'That email already has an account.', email_invalid: 'Enter a valid email address.', password_short: 'The password needs at least 8 characters.', clinic_name_required: 'Enter the clinic name.', name_required: 'Enter your name.', too_many_attempts: 'Too many attempts. Try again in a few minutes.' };
    setErr(t(map[e.message] || 'Could not reach the server. Check the address and that the server is running.'));
  };

  const signIn = async () => {
    setErr(''); setNote(''); setBusy(true);
    try {
      await connectCloud(url, email.trim(), password); setCfg(readCloud());
      const theirs = await serverRecordCount();
      if (hasLocalData() && theirs > 0) { setJoin({ theirs, mine: localRecordCount() }); setBusy(false); return; }
      pushAll(); const r = await syncNow(); setCfg(readCloud()); setNote(t('Connected. Synced {n} change(s) up and {m} down.', { n: r.pushed || 0, m: r.pulled || 0 })); log('cloud connected', 'settings', email.trim());
    }
    catch (e) { fail(e); } finally { setBusy(false); }
  };

  const create = async () => {
    setErr(''); setNote(''); setBusy(true);
    try { await createCloudClinic(url, clinicName.trim(), name.trim(), email.trim(), password); setCfg(readCloud()); const r = await syncNow(); setCfg(readCloud()); setNote(t('Clinic account created. Uploaded {n} record(s) to the server.', { n: r.pushed || 0 })); log('clinic account created', 'settings', clinicName.trim()); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };

  const runSync = async () => {
    setErr(''); setNote(''); setBusy(true);
    try { const r = await syncNow(); setCfg(readCloud()); setNote(t('Synced {n} change(s) up and {m} down.', { n: r.pushed || 0, m: r.pulled || 0 })); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };

  const joinTakeTheirs = async () => {
    setBusy(true); setErr('');
    try { await takeServerCopy(); const r = await syncNow(); setCfg(readCloud()); setJoin(null); setNote(t('This browser now holds the clinic copy from the server ({m} records).', { m: r.pulled || 0 })); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };
  const joinPushMine = async () => {
    setBusy(true); setErr('');
    try { pushAll(); const r = await syncNow(); setCfg(readCloud()); setJoin(null); setNote(t('This browser sent its own records to the clinic ({n}).', { n: r.pushed || 0 })); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };

  const off = () => { disconnectCloud(); setCfg(null); setNote(t('Disconnected. This browser keeps its own copy and works offline again.')); };

  return (
    <>
      <div className="topbar">
        <div><h1>{t('Cloud')}</h1><p className="muted">{t('Share one database between the devices of one clinic, with accounts the server checks.')}</p></div>
      </div>

      <div className="grid2">
        <section className="card">
          <div className="card-h"><h2>{cfg ? t('Connected') : t('Connect a server')}</h2>{cfg && <span className="tag">{cfg.clinic?.name}</span>}</div>

          {join ? (
            <>
              <p><b>{t('This browser already has its own data.')}</b></p>
              <p className="muted small">{t('The clinic on the server holds {a} record(s); this browser holds {b}. Pick which copy to keep.', { a: join.theirs, b: join.mine })}</p>
              <div className="row-gap" style={{ marginTop: 10 }}>
                <button className="btn primary" disabled={busy} onClick={joinTakeTheirs}>{t('Take the clinic copy from the server')}</button>
                <button className="btn" disabled={busy} onClick={joinPushMine}>{t('Keep this browser and send it up')}</button>
              </div>
            </>
          ) : cfg ? (
            <>
              <div className="summary"><b>{pick(cfg.user || {}, 'name')}</b> · {t(cfg.user?.role || '')} · <span dir="ltr">{cfg.user?.email}</span></div>
              <table className="tbl"><tbody>
                <tr><td>{t('Server')}</td><td className="mono" dir="ltr">{cfg.url}</td></tr>
                <tr><td>{t('Clinic')}</td><td>{cfg.clinic?.name}</td></tr>
                <tr><td>{t('Last sync')}</td><td>{when(cfg.lastSync, lang)}</td></tr>
                <tr><td>{t('Waiting to send')}</td><td><b>{pending}</b> {t('record(s)')}</td></tr>
              </tbody></table>
              <div className="row-gap" style={{ marginTop: 12 }}>
                <button className="btn primary" disabled={busy || !edit} onClick={runSync}><Icon name="wifi" size={16} /> {t('Sync now')}</button>
                <button className="btn" disabled={busy || !edit} onClick={off}>{t('Disconnect')}</button>
              </div>
            </>
          ) : (
            <>
              <Field label={t('Server address')}><input value={url} onChange={(e) => setUrl(e.target.value)} dir="ltr" placeholder="https://sync.example.com" /></Field>
              <div className="chips" style={{ marginBottom: 12 }}>
                <button className={`chip ${mode === 'signin' ? 'on' : ''}`} onClick={() => { setMode('signin'); setErr(''); }}>{t('Sign in')}</button>
                <button className={`chip ${mode === 'create' ? 'on' : ''}`} onClick={() => { setMode('create'); setErr(''); }}>{t('New clinic account')}</button>
              </div>
              {mode === 'create' && <>
                <Field label={t('Clinic name')}><input value={clinicName} onChange={(e) => setClinicName(e.target.value)} /></Field>
                <Field label={t('Your name')}><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
              </>}
              <div className="form-grid">
                <Field label={t('Email')}><input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" autoComplete="username" /></Field>
                <Field label={t('Password')}><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" autoComplete="current-password" /></Field>
              </div>
              {err && <p className="err">{err}</p>}
              <button className="btn primary block" disabled={busy || !edit || !email || !password} onClick={mode === 'signin' ? signIn : create}>
                <Icon name="check" size={16} /> {busy ? t('Working...') : mode === 'signin' ? t('Sign in and sync') : t('Create the account')}
              </button>
              {!edit && <p className="muted small">{t('Your role cannot change the clinic connection.')}</p>}
            </>
          )}
          {note && <p className="muted small" style={{ marginTop: 10 }}>{note}</p>}
        </section>

        <div className="stack">
          <section className="card">
            <div className="card-h"><h2>{t('What this changes')}</h2></div>
            <ul className="hist">
              <li>{t('Every device of the clinic signs in to the same server and sees the same records.')}</li>
              <li>{t('Roles are checked by the server, not only inside the browser.')}</li>
              <li>{t('The app still works offline: edits wait on the device and go up when it reconnects.')}</li>
              <li>{t('When two devices edit the same record, the later edit wins.')}</li>
            </ul>
            <p className="muted small">{t('Until a server is connected, this app stays exactly as it was: one browser, no server, nothing leaves the device.')}</p>
          </section>
          <div className="infobox">{t('Honest note: the sync server is a small Node service this project ships with. On the internet it needs HTTPS, backups and someone to watch it. That is a hosting decision, not a switch.')}</div>
        </div>
      </div>
    </>
  );
}
