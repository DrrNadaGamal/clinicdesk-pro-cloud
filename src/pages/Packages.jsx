import { useState } from 'react';
import { useData, save, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Field, Empty } from '../ui.jsx';
import { today, uid } from '../util.js';
import { SESSION_TEMPLATES, remaining, packageState, useSession, perSession, valueLeft, packageTotals } from '../packages.js';

const addMonths = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setMonth(x.getMonth() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

function PackageForm({ patient, onClose }) {
  const { t } = useT();
  const [f, setF] = useState({ template: 'physio10', name: '', sessions: 10, price: '', start: today(), expires: addMonths(today(), 6), note: '' });
  const [err, setErr] = useState('');
  const pick = (key) => {
    const tpl = SESSION_TEMPLATES.find((x) => x.key === key);
    setF({ ...f, template: key, sessions: tpl ? tpl.sessions : f.sessions });
  };
  const go = async () => {
    if (!(Number(f.sessions) > 0)) return setErr(t('A package needs at least one session.'));
    if (f.price !== '' && !(Number(f.price) >= 0)) return setErr(t('Enter a price of zero or more.'));
    const tpl = SESSION_TEMPLATES.find((x) => x.key === f.template);
    const name = f.name.trim() || (tpl ? tpl.en : t('Package'));
    const nameAr = f.name.trim() ? '' : (tpl ? tpl.ar : '');
    await save('packages', {
      id: uid('pk'), patientId: patient.id, name, nameAr, sessions: Number(f.sessions), used: 0,
      price: Number(f.price) || 0, start: f.start, expires: f.expires, note: f.note, log: [],
    });
    log('package sold', 'package', `${name} · ${patient.name}`); onClose();
  };
  return (
    <Modal title={t('New package')} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={go}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Package')} span><select value={f.template} onChange={(e) => pick(e.target.value)}>{SESSION_TEMPLATES.map((x) => <option key={x.key} value={x.key}>{t(x.en)}</option>)}</select></Field>
        <Field label={t('Sessions')}><input type="number" min="1" value={f.sessions} onChange={(e) => setF({ ...f, sessions: e.target.value })} /></Field>
        <Field label={t('Price')}><input type="number" min="0" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <Field label={t('Start')}><input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label={t('Expires')}><input type="date" value={f.expires} onChange={(e) => setF({ ...f, expires: e.target.value })} /></Field>
        <Field label={t('Note')} span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Packages({ patient }) {
  const d = useData(); const { t, date, money, pick } = useT();
  const edit = can('billing.edit');
  const [adding, setAdding] = useState(false);
  const T = today();
  const mine = (d.packages || []).filter((p) => p.patientId === patient.id && !p.deleted).sort((a, b) => b.start.localeCompare(a.start));
  const tot = packageTotals(mine, T);
  const nameOf = (p) => (pick(p, 'name'));

  const useOne = async (p) => {
    if (remaining(p) <= 0) return;
    const next = useSession(p, { at: T, by: d.session?.name });
    await save('packages', next);
    log('session used', 'package', `${p.name} · ${remaining(next)} ${t('left')}`);
  };
  const bill = async (p) => {
    const no = 'INV-' + (Math.max(1000, ...d.invoices.map((i) => Number(String(i.no).replace(/\D/g, '')) || 0)) + 1);
    await save('invoices', {
      id: uid('i'), no, patientId: patient.id, date: T,
      items: [{ desc: p.name, qty: 1, price: Number(p.price) || 0 }], discount: 0, payments: [], plan: null, packageId: p.id,
    });
    log('package billed', 'invoice', `${no} · ${p.name}`);
  };

  return (
    <section className="card">
      <div className="card-h"><h2>{t('Packages and sessions')}</h2>
        {edit && <button className="btn sm primary" onClick={() => setAdding(true)}><Icon name="plus" size={14} /> {t('New package')}</button>}</div>
      <p className="muted">{t('A package is paid for up front and each visit uses one session. The clinic records the money and the sessions; nothing is charged automatically.')}</p>
      {mine.length === 0 ? <Empty>{t('No packages for this patient yet.')}</Empty> : (
        <>
          <div className="stats">
            <div className="stat"><span className="k">{t('Packages')}</span><b>{tot.count}</b></div>
            <div className="stat"><span className="k">{t('Active')}</span><b>{tot.active}</b></div>
            <div className="stat"><span className="k">{t('Sessions left')}</span><b>{tot.left}</b></div>
            <div className="stat"><span className="k">{t('Value left')}</span><b>{money(tot.valueLeft)}</b></div>
          </div>
          <div className="scroll-x"><table className="tbl hover">
            <thead><tr><th>{t('Package')}</th><th>{t('Start')}</th><th>{t('Expires')}</th><th className="num">{t('Sessions')}</th><th className="num">{t('Used')}</th><th className="num">{t('Left')}</th><th className="num">{t('Value left')}</th><th>{t('Status')}</th><th /></tr></thead>
            <tbody>{mine.map((p) => {
              const st = packageState(p, T);
              return (
                <tr key={p.id}>
                  <td><b>{nameOf(p)}</b>{p.note && <small className="sub">{p.note}</small>}</td>
                  <td>{date(p.start)}</td><td>{date(p.expires)}</td>
                  <td className="num">{p.sessions}</td><td className="num">{p.used || 0}</td>
                  <td className="num"><b>{remaining(p)}</b></td>
                  <td className="num">{money(valueLeft(p))}</td>
                  <td><span className="tag">{t(st === 'active' ? 'Active' : st === 'used' ? 'Finished' : 'Expired')}</span></td>
                  <td className="actions">
                    {edit && st === 'active' && <button className="btn sm primary" onClick={() => useOne(p)}>{t('Use a session')}</button>}
                    {edit && <button className="btn sm" onClick={() => bill(p)}>{t('Bill it')}</button>}
                    {edit && <button className="x" title={t('Move to recycle bin')} onClick={() => softDelete('packages', p, p.name)}><Icon name="trash" size={14} /></button>}
                  </td>
                </tr>);
            })}</tbody></table></div>
          {mine.some((p) => (p.log || []).length > 0) && (
            <div style={{ marginTop: 12 }}>
              <h4>{t('Sessions used')}</h4>
              <ul className="hist">{mine.flatMap((p) => (p.log || []).map((l) => <li key={l.id}><b>{nameOf(p)}</b> · {date(l.at)}{l.by ? ` · ${l.by}` : ''}{l.note ? ` · ${l.note}` : ''}</li>))}</ul>
            </div>
          )}
        </>
      )}
      {adding && <PackageForm patient={patient} onClose={() => setAdding(false)} />}
    </section>
  );
}
