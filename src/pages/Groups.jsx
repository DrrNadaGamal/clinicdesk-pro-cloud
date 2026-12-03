import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData, can } from '../store.js';
import { useT } from '../i18n.jsx';
import { Avatar, Empty } from '../ui.jsx';
import { diagnosisGroups } from '../util.js';

export default function Groups() {
  const d = useData(); const { t, date } = useT(); const nav = useNavigate();
  const groups = useMemo(() => diagnosisGroups(d.visits || []), [d.visits]);
  const [sel, setSel] = useState(null); const [q, setQ] = useState('');
  if (!can('clinical.view')) return <Empty>{t('Medical notes are hidden for your role.')}</Empty>;
  const filtered = groups.filter((g) => !q || g.label.toLowerCase().includes(q.toLowerCase()));
  const g = groups.find((x) => x.key === sel) || null;
  const patient = (id) => d.patients.find((p) => p.id === id);
  return (
    <>
      <div className="topbar"><div><h1>{t('Diagnosis groups')}</h1><p className="muted">{t('Patients are grouped automatically from the diagnosis written on each visit.')}</p></div></div>
      <div className="grid2">
        <section className="card">
          <input className="search" placeholder={t('Filter diagnoses')} value={q} onChange={(e) => setQ(e.target.value)} />
          {filtered.length === 0 ? <Empty>{t('No diagnoses recorded yet.')}</Empty> : (
            <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Diagnosis')}</th><th>{t('Patients')}</th><th>{t('Visits')}</th><th>{t('Last seen')}</th></tr></thead>
              <tbody>{filtered.map((x) => (
                <tr key={x.key} className={sel === x.key ? 'selrow' : ''} onClick={() => setSel(x.key)}>
                  <td><b>{x.label}</b></td><td>{x.patientCount}</td><td>{x.visits}</td><td style={{ whiteSpace: 'nowrap' }}>{date(x.last)}</td>
                </tr>))}</tbody></table></div>
          )}
        </section>
        <section className="card">
          <div className="card-h"><h2>{g ? g.label : t('Choose a diagnosis')}</h2>{g && <span className="tag">{g.patientCount} {t('Patients')}</span>}</div>
          {!g ? <Empty>{t('Pick a diagnosis to see its patients.')}</Empty> : (
            <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Patient')}</th><th>{t('Phone')}</th><th>{t('Visits')}</th><th>{t('Last visit')}</th></tr></thead>
              <tbody>{[...g.patients.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last)).map(([pid, pc]) => {
                const p = patient(pid); if (!p || p.deleted) return null;
                return (
                  <tr key={pid} onClick={() => nav(`/patients/${pid}`)}>
                    <td><span className="who"><Avatar name={p.name} /><Link to={`/patients/${pid}`}>{p.name}</Link></span> <span className="muted mono small">{p.fileNo}</span></td>
                    <td dir="ltr" className="mono">{p.phone}</td><td>{pc.count}</td><td style={{ whiteSpace: 'nowrap' }}>{date(pc.last)}</td>
                  </tr>
                );
              })}</tbody></table></div>
          )}
        </section>
      </div>
    </>
  );
}
