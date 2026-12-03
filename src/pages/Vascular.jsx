import { useState } from 'react';
import { useData, save, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Field, Empty } from '../ui.jsx';
import { today, uid } from '../util.js';

// Arterial segments of the map. Paths are hand-drawn thick strokes, front view, patient's right on image left.
export const VESSELS = [
  { k: 'carotid_r', en: 'Carotid (right)', short: 'Carotid', path: 'M170,50 L192,112', lx: 165, ly: 42, la: 'middle' },
  { k: 'carotid_l', en: 'Carotid (left)', short: 'Carotid', path: 'M230,50 L208,112', lx: 235, ly: 42, la: 'middle' },
  { k: 'subclavian_r', en: 'Subclavian (right)', short: 'Subclavian', path: 'M190,122 L118,148', lx: 112, ly: 140, la: 'end' },
  { k: 'subclavian_l', en: 'Subclavian (left)', short: 'Subclavian', path: 'M210,122 L282,148', lx: 288, ly: 140, la: 'start' },
  { k: 'aorta', en: 'Aorta', short: 'Aorta', path: 'M200,110 L200,300', w: 18, lx: 214, ly: 208, la: 'start' },
  { k: 'renal_r', en: 'Renal (right)', short: 'Renal', path: 'M191,248 L152,258', lx: 146, ly: 250, la: 'end' },
  { k: 'renal_l', en: 'Renal (left)', short: 'Renal', path: 'M209,248 L248,258', lx: 254, ly: 250, la: 'start' },
  { k: 'iliac_r', en: 'Iliac (right)', short: 'Iliac', path: 'M196,300 L162,362', lx: 148, ly: 330, la: 'end' },
  { k: 'iliac_l', en: 'Iliac (left)', short: 'Iliac', path: 'M204,300 L238,362', lx: 252, ly: 330, la: 'start' },
  { k: 'femoral_r', en: 'Femoral (right)', short: 'Femoral', path: 'M162,362 L150,442', lx: 136, ly: 404, la: 'end' },
  { k: 'femoral_l', en: 'Femoral (left)', short: 'Femoral', path: 'M238,362 L250,442', lx: 264, ly: 404, la: 'start' },
  { k: 'popliteal_r', en: 'Popliteal (right)', short: 'Popliteal', path: 'M150,442 L147,482', lx: 133, ly: 464, la: 'end' },
  { k: 'popliteal_l', en: 'Popliteal (left)', short: 'Popliteal', path: 'M250,442 L253,482', lx: 267, ly: 464, la: 'start' },
  { k: 'tibial_r', en: 'Tibial (right)', short: 'Tibial', path: 'M147,482 L145,540', lx: 131, ly: 524, la: 'end' },
  { k: 'tibial_l', en: 'Tibial (left)', short: 'Tibial', path: 'M253,482 L255,540', lx: 269, ly: 524, la: 'start' },
];
export const VCONDS = {
  normal: { en: 'Normal flow', color: '#b9c8d2' },
  mild: { en: 'Stenosis <50%', color: '#e9b949' },
  severe: { en: 'Stenosis ≥50%', color: '#e07b39' },
  occlusion: { en: 'Occlusion', color: '#c13b4a' },
  stent: { en: 'Stent', color: '#2b6cb0' },
  bypass: { en: 'Bypass graft', color: '#2e8b57' },
};
export const PROC_TYPES = { diagnostic_cath: 'Diagnostic catheterization', angioplasty: 'Balloon angioplasty', stent: 'Stent placement', bypass: 'Bypass graft', thrombectomy: 'Thrombectomy', other: 'Other' };
export const ACCESS = { femoral_r: 'Femoral (right)', femoral_l: 'Femoral (left)', radial_r: 'Radial (right)', radial_l: 'Radial (left)', brachial: 'Brachial' };
const HEMATOMA = ['none', 'small', 'large'];
const PULSES = ['present', 'reduced', 'absent'];
const ANTICOAG = ['Aspirin', 'Clopidogrel', 'Heparin', 'Enoxaparin', 'Warfarin', 'Rivaroxaban', 'Apixaban'];

const vesselName = (k, t) => t(VESSELS.find((v) => v.k === k)?.en || k);

function ProcedureForm({ patient, proc, onClose }) {
  const d = useData(); const { t, pick } = useT();
  const myDoc = d.doctors.find((x) => x.id === d.session.doctorId)?.id || d.doctors[0].id;
  const [v, setV] = useState(proc ? { ...proc } : { patientId: patient.id, doctorId: myDoc, date: today(), type: 'diagnostic_cath', status: 'completed', access: 'femoral_r', vessel: 'iliac_r', stenosis: '', contrastMl: '', creatinine: '', egfr: '', anticoag: '', hematoma: 'none', pulses: 'present', nextVisit: '', notes: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = async () => {
    if (!v.date) return setErr(t('Choose a time slot.'));
    const rec = await save('procedures', { ...v, id: v.id || uid('c') });
    log(proc ? 'procedure updated' : 'procedure added', 'procedure', `${patient.name}: ${PROC_TYPES[rec.type]}`); onClose();
  };
  return (
    <Modal title={proc ? t('Edit procedure') : t('New procedure')} onClose={onClose} wide foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Date')}><input type="date" value={v.date} onChange={set('date')} /></Field>
        <Field label={t('Doctor')}><select value={v.doctorId} onChange={set('doctorId')}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}</select></Field>
        <Field label={t('Type')}><select value={v.type} onChange={set('type')}>{Object.entries(PROC_TYPES).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></Field>
        <Field label={t('Status')}><select value={v.status} onChange={set('status')}><option value="scheduled">{t('Scheduled')}</option><option value="completed">{t('Completed')}</option></select></Field>
        <Field label={t('Access site')}><select value={v.access} onChange={set('access')}>{Object.entries(ACCESS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></Field>
        <Field label={t('Target vessel')}><select value={v.vessel} onChange={set('vessel')}>{VESSELS.map((x) => <option key={x.k} value={x.k}>{t(x.en)}</option>)}</select></Field>
        <Field label={t('Stenosis %')}><input type="number" min="0" max="100" value={v.stenosis} onChange={set('stenosis')} dir="ltr" /></Field>
        <Field label={t('Contrast (ml)')}><input type="number" min="0" value={v.contrastMl} onChange={set('contrastMl')} dir="ltr" /></Field>
        <Field label={t('Creatinine (mg/dL)')}><input type="number" step="0.1" value={v.creatinine} onChange={set('creatinine')} dir="ltr" /></Field>
        <Field label={t('eGFR')}><input type="number" step="1" value={v.egfr} onChange={set('egfr')} dir="ltr" /></Field>
        <Field label={t('Anticoagulants / antiplatelets')} span><input list="anticoag" value={v.anticoag} onChange={set('anticoag')} dir="ltr" /></Field>
      </div>
      <datalist id="anticoag">{ANTICOAG.map((x) => <option key={x} value={x} />)}</datalist>
      <h4>{t('Post-procedure follow-up')}</h4>
      <div className="form-grid">
        <Field label={t('Puncture-site hematoma')}><select value={v.hematoma} onChange={set('hematoma')}>{HEMATOMA.map((h) => <option key={h} value={h}>{t(h[0].toUpperCase() + h.slice(1))}</option>)}</select></Field>
        <Field label={t('Distal pulses')}><select value={v.pulses} onChange={set('pulses')}>{PULSES.map((p2) => <option key={p2} value={p2}>{t(p2[0].toUpperCase() + p2.slice(1))}</option>)}</select></Field>
        <Field label={t('Next follow-up')}><input type="date" value={v.nextVisit} onChange={set('nextVisit')} /></Field>
        <Field label={t('Clinical notes')} span><textarea rows="2" value={v.notes || ''} onChange={set('notes')} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Vascular({ patient }) {
  const d = useData(); const { t, ts, date } = useT();
  const rec = d.vascular.find((x) => x.id === patient.id) || { id: patient.id, vessels: {}, history: [] };
  const procs = d.procedures.filter((p) => p.patientId === patient.id && !p.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const [sel, setSel] = useState(null); const [note, setNote] = useState(''); const [pf, setPf] = useState(null);
  const edit = can('clinical.edit');
  const pickSeg = (k) => { setSel(k); setNote(rec.vessels[k]?.note || ''); };
  const apply = async (cond, nt = note) => {
    const vessels = { ...rec.vessels }; if (cond === 'normal' && !nt) delete vessels[sel]; else vessels[sel] = { cond, note: nt };
    await save('vascular', { ...rec, vessels, history: [{ ts: Date.now(), seg: sel, cond, by: d.session.name }, ...(rec.history || [])].slice(0, 40) });
    log('updated arterial map', 'vascular', `${patient.name}: ${vesselName(sel, (x) => x)} ${VCONDS[cond].en}`);
  };
  const counts = Object.values(rec.vessels).reduce((m, x) => ({ ...m, [x.cond]: (m[x.cond] || 0) + 1 }), {});
  return (
    <div className="stack">
      <p className="tiny muted">{t('Demo note: this module records what the doctor enters. It does not interpret images or give medical advice.')} {t('Record ABI, Doppler results and creatinine in the visit form; they chart in the Trends tab.')}</p>
      <div className="dental">
        <div className="chart-wrap">
          <div className="jaw-label">{t('Arterial map')}</div>
          <svg viewBox="0 0 400 560" direction="ltr" className="teeth-svg" role="img" aria-label="Arterial map" style={{ maxWidth: 440, display: 'block', margin: '0 auto', width: '100%' }}>
            <text x="60" y="200" fontSize="16" fill="#8aa0ad" fontWeight="700">R</text>
            <text x="330" y="200" fontSize="16" fill="#8aa0ad" fontWeight="700">L</text>
            {VESSELS.map((s) => {
              const cond = rec.vessels[s.k]?.cond || 'normal';
              return (
                <g key={s.k} onClick={() => pickSeg(s.k)} style={{ cursor: 'pointer' }} role="button" aria-label={s.en}>
                  {sel === s.k && <path d={s.path} stroke="#0e7c7b" strokeWidth={(s.w || 12) + 8} strokeLinecap="round" fill="none" opacity="0.25" />}
                  <path d={s.path} stroke="transparent" strokeWidth="26" fill="none" />
                  <path d={s.path} stroke={VCONDS[cond].color} strokeWidth={s.w || 12} strokeLinecap="round" fill="none" />
                  {rec.vessels[s.k]?.note && <circle cx={Number(s.path.match(/L(-?\d+),(-?\d+)/)[1])} cy={Number(s.path.match(/L(-?\d+),(-?\d+)/)[2])} r="5" fill="#e9b949" stroke="#fff" />}
                  <text x={s.lx} y={s.ly} fontSize="11.5" fill={sel === s.k ? '#0a5f5e' : '#6b8291'} textAnchor={s.la} fontWeight={sel === s.k ? 700 : 500}>{t(s.short)}</text>
                </g>
              );
            })}
          </svg>
          <div className="legend wrap">{Object.entries(VCONDS).filter(([k]) => k !== 'normal').map(([k, c]) => <span key={k}><i style={{ background: c.color, border: '1px solid #9aa9b3' }} /> {t(c.en)}{counts[k] ? ` (${counts[k]})` : ''}</span>)}</div>
        </div>
        <aside className="tooth-panel card">
          {!sel ? <p className="muted">{t('Tap a vessel to record its condition.')}</p> : (
            <>
              <h3>{vesselName(sel, t)}</h3>
              <div className="cond-grid">
                {Object.entries(VCONDS).map(([k, c]) => <button key={k} disabled={!edit} className={`cond ${(rec.vessels[sel]?.cond || 'normal') === k ? 'on' : ''}`} onClick={() => apply(k)}>{t(c.en)}</button>)}
              </div>
              <label className="field"><span>{t('Note for this vessel')}</span><textarea rows="2" value={note} disabled={!edit} onChange={(e) => setNote(e.target.value)} /></label>
              {edit && <button className="btn" onClick={() => apply(rec.vessels[sel]?.cond || 'normal', note)}>{t('Save note')}</button>}
            </>
          )}
          <h4>{t('Chart history')}</h4>
          <ul className="hist">{(rec.history || []).slice(0, 6).map((h, i) => <li key={i}><b>{vesselName(h.seg, t)}</b> {t(VCONDS[h.cond].en)} <small>{ts(h.ts)} · {h.by}</small></li>)}{!(rec.history || []).length && <li className="muted">-</li>}</ul>
        </aside>
      </div>
      <section className="card">
        <div className="card-h"><h2>{t('Procedures')}</h2>{edit && <button className="btn sm primary" onClick={() => setPf({})}><Icon name="plus" size={14} /> {t('New procedure')}</button>}</div>
        {procs.length === 0 ? <Empty>{t('No procedures recorded.')}</Empty> : (
          <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Date')}</th><th>{t('Type')}</th><th>{t('Target vessel')}</th><th>{t('Access site')}</th><th>{t('Contrast')}</th><th>{t('Status')}</th><th></th></tr></thead>
            <tbody>{procs.map((p) => (
              <tr key={p.id} onClick={() => setPf(p)}>
                <td style={{ whiteSpace: 'nowrap' }}>{date(p.date)}</td><td><b>{t(PROC_TYPES[p.type])}</b>{p.stenosis !== '' && p.stenosis != null && <span className="tag" dir="ltr">{p.stenosis}%</span>}</td>
                <td>{vesselName(p.vessel, t)}</td><td>{t(ACCESS[p.access] || p.access)}</td><td dir="ltr">{p.contrastMl ? `${p.contrastMl} ml` : '-'}</td><td><Badge status={p.status} /></td>
                {edit && <td className="actions"><button className="btn sm danger-o" onClick={(e) => { e.stopPropagation(); softDelete('procedures', p, `${patient.name}: ${PROC_TYPES[p.type]}`); }}><Icon name="trash" size={13} /></button></td>}
              </tr>))}</tbody></table></div>
        )}
        {procs.some((p) => p.nextVisit) && <p className="small muted">{t('Next follow-up')}: {procs.filter((p) => p.nextVisit).sort((a, b) => a.nextVisit.localeCompare(b.nextVisit)).map((p) => `${date(p.nextVisit)} (${t(PROC_TYPES[p.type])})`)[0]}</p>}
      </section>
      {pf !== null && <ProcedureForm patient={patient} proc={pf.id ? pf : null} onClose={() => setPf(null)} />}
    </div>
  );
}
