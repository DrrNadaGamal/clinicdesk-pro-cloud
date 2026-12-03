import { useState } from 'react';
import { useData, save, patchSettings, restore, hardDelete, can, log, PERMS, wipeAll, signOut } from '../store.js';
import { useT } from '../i18n.jsx';
import { Icon, Avatar, Empty, Field, Modal } from '../ui.jsx';
import { uid } from '../util.js';

const PERM_LABEL = {
  'patients.view': 'See patient list and basic details', 'patients.edit': 'Add and edit patients', 'clinical.view': 'See medical notes, prescriptions, dental chart, X-rays',
  'clinical.edit': 'Write medical notes and upload X-rays', 'appointments.manage': 'Manage appointments and messages', 'billing.view': 'See invoices and installments',
  'billing.edit': 'Create invoices, take payments', 'reports.view': 'See expenses and profit reports', 'trash.manage': 'Use the recycle bin',
  'team.manage': 'Manage team and permissions', 'log.view': 'See the activity log', 'settings.edit': 'Edit clinic settings',
};
const ROLES = ['admin', 'doctor', 'receptionist', 'accountant'];
const ROLE_L = { admin: 'Owner / admin', doctor: 'Doctor', receptionist: 'Receptionist', accountant: 'Accountant' };

export function Team() {
  const d = useData(); const { t, pick } = useT(); const s = d.settings;
  const [adding, setAdding] = useState(false); const [nu, setNu] = useState({ name: '', role: 'receptionist' });
  const toggle = async (role, perm) => {
    if (role === 'admin' && (perm === 'team.manage')) return;
    const next = { ...s.perms, [role]: { ...s.perms[role], [perm]: !s.perms[role][perm] } };
    await save('settings', { ...s, perms: next }); log('permission changed', 'team', `${role}: ${perm} ${next[role][perm] ? 'on' : 'off'}`);
  };
  const addUser = async () => { if (nu.name.trim().length < 3) return; await save('settings', { ...s, users: [...s.users, { id: uid('u'), name: nu.name.trim(), nameAr: nu.name.trim(), role: nu.role, title: t(ROLE_L[nu.role]), titleAr: t(ROLE_L[nu.role]) }] }); log('employee added', 'team', nu.name); setAdding(false); setNu({ name: '', role: 'receptionist' }); };
  const setRole = async (u, role) => { await save('settings', { ...s, users: s.users.map((x) => (x.id === u.id ? { ...x, role } : x)) }); log('employee role changed', 'team', `${u.name} → ${role}`); };
  const rm = async (u) => { await save('settings', { ...s, users: s.users.filter((x) => x.id !== u.id) }); log('employee removed', 'team', u.name); };
  return (
    <>
      <div className="topbar"><div><h1>{t('Team & permissions')}</h1><p className="muted">{t('Choose what each role can see and do.')}</p></div><button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> {t('Add employee')}</button></div>
      <section className="card"><div className="card-h"><h2>{t('Employees')}</h2></div>
        <table className="tbl"><tbody>{s.users.map((u) => (
          <tr key={u.id}><td><span className="who"><Avatar name={u.name} /><b>{pick(u, 'name')}</b></span></td>
            <td><select value={u.role} disabled={u.id === d.session.id} onChange={(e) => setRole(u, e.target.value)}>{ROLES.map((r) => <option key={r} value={r}>{t(ROLE_L[r])}</option>)}</select></td>
            <td className="actions">{u.id !== d.session.id && <button className="btn sm danger-o" onClick={() => rm(u)}>{t('Remove')}</button>}</td></tr>))}</tbody></table>
      </section>
      <section className="card"><div className="card-h"><h2>{t('Permissions by role')}</h2></div>
        <div className="scroll-x"><table className="tbl perm"><thead><tr><th>{t('Permission')}</th>{ROLES.map((r) => <th key={r}>{t(ROLE_L[r])}</th>)}</tr></thead>
          <tbody>{PERMS.map((p) => <tr key={p}><td>{t(PERM_LABEL[p])}</td>{ROLES.map((r) => <td key={r}><input type="checkbox" checked={!!s.perms[r][p]} disabled={r === 'admin' && p === 'team.manage'} onChange={() => toggle(r, p)} /></td>)}</tr>)}</tbody></table></div>
        <p className="tiny muted">{t('Demo note: permissions are enforced inside this browser app. A production deployment needs a server with real sign-in for them to be secure.')}</p>
      </section>
      {adding && <Modal title={t('Add employee')} onClose={() => setAdding(false)} foot={<><button className="btn" onClick={() => setAdding(false)}>{t('Cancel')}</button><button className="btn primary" onClick={addUser}>{t('Save')}</button></>}>
        <div className="form-grid"><Field label={t('Full name')} span><input value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} autoFocus /></Field>
          <Field label={t('Role')}><select value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{t(ROLE_L[r])}</option>)}</select></Field></div></Modal>}
    </>
  );
}

export function Trash() {
  const d = useData(); const { t, ts } = useT();
  const items = [
    ...d.patients.filter((x) => x.deleted).map((x) => ({ store: 'patients', rec: x, kind: 'Patient', label: `${x.name} (${x.fileNo})` })),
    ...d.appointments.filter((x) => x.deleted).map((x) => ({ store: 'appointments', rec: x, kind: 'Appointment', label: `${x.date} ${x.time}` })),
    ...d.visits.filter((x) => x.deleted).map((x) => ({ store: 'visits', rec: x, kind: 'Visit', label: `${x.date} ${x.diagnosis}` })),
    ...d.invoices.filter((x) => x.deleted).map((x) => ({ store: 'invoices', rec: x, kind: 'Invoice', label: x.no })),
    ...d.expenses.filter((x) => x.deleted).map((x) => ({ store: 'expenses', rec: x, kind: 'Expense', label: `${x.category} ${x.amount}` })),
    ...d.attachments.filter((x) => x.deleted).map((x) => ({ store: 'attachments', rec: x, kind: 'File', label: x.title })),
  ].sort((a, b) => b.rec.deleted - a.rec.deleted);
  return (
    <>
      <div className="topbar"><div><h1>{t('Recycle bin')}</h1><p className="muted">{t('Deleted items stay here until you remove them for good.')}</p></div></div>
      <section className="card">{items.length === 0 ? <Empty>{t('The recycle bin is empty.')}</Empty> : (
        <table className="tbl"><tbody>{items.map((it) => (
          <tr key={it.rec.id}><td><span className="tag">{t(it.kind)}</span></td><td><b>{it.label}</b></td><td className="muted">{ts(it.rec.deleted)}</td>
            <td className="actions"><button className="btn sm primary" onClick={() => restore(it.store, it.rec, it.label)}>{t('Restore')}</button><button className="btn sm danger-o" onClick={() => { log('deleted permanently', it.store, it.label); hardDelete(it.store, it.rec.id); }}>{t('Delete forever')}</button></td></tr>))}</tbody></table>
      )}</section>
    </>
  );
}

export function ActivityLog() {
  const d = useData(); const { t, ts } = useT(); const [q, setQ] = useState('');
  const rows = [...d.activity].sort((a, b) => b.ts - a.ts).filter((a) => !q || `${a.user} ${a.action} ${a.label}`.toLowerCase().includes(q.toLowerCase())).slice(0, 120);
  return (
    <>
      <div className="topbar"><div><h1>{t('Activity log')}</h1><p className="muted">{t('Who did what, and when.')}</p></div></div>
      <section className="card"><input className="search" placeholder={t('Filter the log')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="scroll-x"><table className="tbl"><thead><tr><th>{t('When')}</th><th>{t('Who')}</th><th>{t('Action')}</th><th>{t('Details')}</th></tr></thead>
          <tbody>{rows.map((a) => <tr key={a.id}><td className="muted nowrap">{ts(a.ts)}</td><td>{a.user}<span className="tag">{t(a.role)}</span></td><td>{t(a.action)}</td><td className="muted">{a.label}</td></tr>)}</tbody></table></div></section>
    </>
  );
}

export function Settings() {
  const d = useData(); const { t, pick } = useT(); const s = d.settings; const [c, setC] = useState(s.clinic); const [saved, setSaved] = useState(false); const [copied, setCopied] = useState('');
  const [payers, setPayers] = useState(s.payers || []); const [payersSaved, setPayersSaved] = useState(false);
  const [branches, setBranches] = useState(s.branches || []); const [branchesSaved, setBranchesSaved] = useState(false);
  const set = (k) => (e) => { setC({ ...c, [k]: e.target.value }); setSaved(false); };
  const base = `${location.origin}${location.pathname}#/wa`;
  const copy = async (url) => { await navigator.clipboard?.writeText(url); setCopied(url); };
  const exportJSON = () => {
    const out = {}; for (const k of ['patients', 'doctors', 'appointments', 'visits', 'invoices', 'expenses', 'dental', 'activity']) out[k] = d[k];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'clinicdesk-backup.json'; a.click();
  };
  return (
    <>
      <div className="topbar"><div><h1>{t('Settings')}</h1><p className="muted">{t('Clinic details appear on prescriptions and invoices.')}</p></div></div>
      <section className="card"><div className="form-grid">
        <Field label={t('Clinic name (English)')}><input value={c.name} onChange={set('name')} /></Field><Field label={t('Clinic name (Arabic)')}><input value={c.nameAr} onChange={set('nameAr')} dir="rtl" /></Field>
        <Field label={t('Tagline (English)')}><input value={c.tagline} onChange={set('tagline')} /></Field><Field label={t('Tagline (Arabic)')}><input value={c.taglineAr} onChange={set('taglineAr')} dir="rtl" /></Field>
        <Field label={t('Phone')}><input value={c.phone} onChange={set('phone')} dir="ltr" /></Field><Field label={t('Address (English)')}><input value={c.address} onChange={set('address')} /></Field>
        <Field label={t('Address (Arabic)')} span><input value={c.addressAr} onChange={set('addressAr')} dir="rtl" /></Field></div>
        <div className="row-gap"><button className="btn primary" onClick={async () => { await save('settings', { ...s, clinic: c }); log('clinic settings changed', 'settings', c.name); setSaved(true); }}>{t('Save')}</button>{saved && <span className="ok-s">{t('Saved')}</span>}</div></section>
      <section className="card"><div className="card-h"><h2>{t('Booking links')}</h2></div>
        <p className="muted">{t('Put one of these in your Instagram bio, on an ad, or in a WhatsApp message. Each opens the booking chat; the doctor links skip the "which doctor" question.')}</p>
        <table className="tbl"><tbody>
          <tr><td><b>{t('All doctors')}</b></td><td className="mono small-p" dir="ltr">{base}</td>
            <td className="actions"><button className="btn sm" onClick={() => copy(base)}>{copied === base ? t('Copied') : t('Copy link')}</button><a className="btn sm" href={base} target="_blank" rel="noreferrer">{t('Open')}</a></td></tr>
          {d.doctors.map((doc) => { const url = `${base}?d=${doc.id}`; return (
            <tr key={doc.id}><td><b>{pick(doc, 'name')}</b><small className="sub">{pick(doc, 'specialty')}</small></td><td className="mono small-p" dir="ltr">{url}</td>
              <td className="actions"><button className="btn sm" onClick={() => copy(url)}>{copied === url ? t('Copied') : t('Copy link')}</button><a className="btn sm" href={url} target="_blank" rel="noreferrer">{t('Open')}</a></td></tr>); })}
        </tbody></table>
      </section>
      <section className="card"><div className="card-h"><h2>{t('Insurance payers')}</h2></div>
        <p className="muted">{t('Add the insurers this clinic deals with and the share each one covers. The share is a default: you can change it on any invoice.')}</p>
        <table className="tbl"><thead><tr><th>{t('Payer')}</th><th style={{ width: 110 }}>{t('Coverage %')}</th><th>{t('Note')}</th><th /></tr></thead><tbody>
          {payers.map((p, i) => (
            <tr key={p.id}>
              <td><input value={p.name} onChange={(e) => setPayers(payers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
              <td><input type="number" min="0" max="100" value={p.coverage} onChange={(e) => setPayers(payers.map((x, j) => (j === i ? { ...x, coverage: Number(e.target.value) } : x)))} /></td>
              <td><input value={p.note || ''} onChange={(e) => setPayers(payers.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} /></td>
              <td className="actions"><button className="x" onClick={() => setPayers(payers.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button></td>
            </tr>))}
        </tbody></table>
        <div className="row-gap"><button className="btn" onClick={() => setPayers([...payers, { id: uid('pay'), name: '', coverage: 80, note: '' }])}>{t('Add payer')}</button>
          <button className="btn primary" onClick={async () => { await patchSettings({ payers: payers.filter((p) => p.name.trim()) }); log('insurance payers changed', 'settings', String(payers.length)); setPayersSaved(true); }}>{t('Save')}</button>{payersSaved && <span className="ok-s">{t('Saved')}</span>}</div></section>
      <section className="card"><div className="card-h"><h2>{t('Branches')}</h2></div>
        <p className="muted">{t('Branches let you keep separate lists per clinic location. Appointments, invoices and stock moves record the branch they were made in, and the switcher in the top bar filters the lists.')}</p>
        <table className="tbl"><thead><tr><th>{t('Branch name')}</th><th>{t('Address')}</th><th>{t('Phone')}</th><th /></tr></thead><tbody>
          {branches.map((b, i) => (
            <tr key={b.id}>
              <td><input value={b.name} onChange={(e) => setBranches(branches.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
              <td><input value={b.address || ''} onChange={(e) => setBranches(branches.map((x, j) => (j === i ? { ...x, address: e.target.value } : x)))} /></td>
              <td><input value={b.phone || ''} onChange={(e) => setBranches(branches.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} dir="ltr" /></td>
              <td className="actions"><button className="x" onClick={() => setBranches(branches.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button></td>
            </tr>))}
        </tbody></table>
        <div className="row-gap"><button className="btn" onClick={() => setBranches([...branches, { id: uid('br'), name: '', address: '', phone: '' }])}>{t('Add branch')}</button>
          <button className="btn primary" onClick={async () => { await patchSettings({ branches: branches.filter((b) => b.name.trim()) }); log('branches changed', 'settings', String(branches.length)); setBranchesSaved(true); }}>{t('Save')}</button>{branchesSaved && <span className="ok-s">{t('Saved')}</span>}</div></section>
      <section className="card"><div className="card-h"><h2>{t('Your data')}</h2></div>
        <p className="muted">{t('All data lives in this browser only. Export a backup, or reset the demo to its original synthetic data.')}</p>
        <div className="row-gap"><button className="btn" onClick={exportJSON}>{t('Export backup (JSON)')}</button>
          <button className="btn danger-o" onClick={async () => { if (confirm(t('Reset all demo data? Everything you added will be lost.'))) { await wipeAll(); location.reload(); } }}>{t('Reset demo data')}</button></div></section>
    </>
  );
}
