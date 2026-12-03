import { useState } from 'react';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';

export const CONDS = {
  healthy: { en: 'Healthy', fill: '#ffffff', mark: null },
  cavity: { en: 'Cavity', fill: '#f1dcc4', mark: '#8a4b12' },
  filled: { en: 'Filling', fill: '#d4e4f6', mark: '#2b6cb0' },
  crown: { en: 'Crown', fill: '#f8e6a8', mark: '#c99a1a' },
  rootcanal: { en: 'Root canal', fill: '#ffffff', mark: '#c13b4a' },
  implant: { en: 'Implant', fill: '#e8eaed', mark: '#5b6770' },
  missing: { en: 'Missing', fill: 'none', mark: '#9aa9b3' },
};
const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const KIND = (n) => { const d = n % 10; return d <= 2 ? 'incisor' : d === 3 ? 'canine' : d <= 5 ? 'premolar' : 'molar'; };
const NAMES = { incisor: 'Incisor', canine: 'Canine', premolar: 'Premolar', molar: 'Molar' };
const W = { incisor: 34, canine: 36, premolar: 38, molar: 50 };

function Tooth({ n, x, upper, data, sel, onSel }) {
  const k = KIND(n), w = W[k], c = CONDS[data?.cond || 'healthy'];
  const crownH = 40, rootH = 34; const cx = x + 27;
  const crownY = upper ? 40 : 6, rootY = upper ? 6 : 46;
  const roots = k === 'molar' ? 2 : 1;
  const rootPath = (i) => {
    const rx = cx - w / 2 + (roots === 1 ? w / 2 : w * (i === 0 ? 0.28 : 0.72));
    const y0 = upper ? crownY : crownY + crownH, y1 = upper ? rootY : rootY + rootH;
    const y2 = upper ? rootY + 4 : rootY + rootH - 4;
    return `M${rx - 6},${y0} Q${rx - 3},${(y0 + y1) / 2} ${rx},${y2} Q${rx + 3},${(y0 + y1) / 2} ${rx + 6},${y0} Z`;
  };
  const miss = data?.cond === 'missing';
  return (
    <g onClick={() => onSel(n)} style={{ cursor: 'pointer' }} role="button" aria-label={`tooth ${n}`} opacity={miss ? 0.8 : 1}>
      {sel && <rect x={x + 1} y={0} width={52} height={112} rx={10} fill="#0e7c7b" opacity=".1" stroke="#0e7c7b" strokeDasharray="3 3" />}
      {!miss && Array.from({ length: roots }, (_, i) => <path key={i} d={rootPath(i)} fill={data?.cond === 'implant' ? '#b7bec4' : '#efe3cf'} stroke={data?.cond === 'rootcanal' ? '#c13b4a' : '#cdbf9f'} strokeWidth={data?.cond === 'rootcanal' ? 2 : 1} />)}
      {data?.cond === 'implant' && !miss && <g stroke="#5b6770" strokeWidth="2">{[0, 1, 2, 3].map((i) => <line key={i} x1={cx - 7} x2={cx + 7} y1={rootY + 8 + i * 7} y2={rootY + 8 + i * 7} />)}</g>}
      <rect x={cx - w / 2} y={crownY} width={w} height={crownH} rx={k === 'incisor' ? 9 : 13} fill={c.fill} stroke={miss ? '#9aa9b3' : '#8fa3af'} strokeWidth="1.6" strokeDasharray={miss ? '4 3' : undefined} />
      {data?.cond === 'cavity' && <circle cx={cx + 3} cy={crownY + 14} r="6.5" fill={c.mark} />}
      {data?.cond === 'filled' && <rect x={cx - 8} y={crownY + 11} width="16" height="16" rx="4" fill={c.mark} />}
      {data?.cond === 'crown' && <rect x={cx - w / 2 + 3} y={crownY + 3} width={w - 6} height={crownH - 6} rx="9" fill="none" stroke={c.mark} strokeWidth="3" />}
      {miss && <g stroke="#9aa9b3" strokeWidth="2"><line x1={cx - 9} y1={crownY + 12} x2={cx + 9} y2={crownY + 28} /><line x1={cx + 9} y1={crownY + 12} x2={cx - 9} y2={crownY + 28} /></g>}
      {data?.note && <circle cx={cx + w / 2 - 2} cy={crownY + 2} r="4" fill="#e9b949" stroke="#fff" />}
      <text x={cx} y={upper ? 100 : 106} fontSize="11" textAnchor="middle" fill="#3c5261" fontWeight="600">{n}</text>
    </g>
  );
}

export default function Dental({ patient }) {
  const d = useData(); const { t, ts } = useT();
  const rec = d.dental.find((x) => x.id === patient.id) || { id: patient.id, teeth: {}, history: [] };
  const [sel, setSel] = useState(null); const [note, setNote] = useState('');
  const edit = can('clinical.edit');
  const pick = (n) => { setSel(n); setNote(rec.teeth[n]?.note || ''); };
  const apply = async (cond, nt = note) => {
    const teeth = { ...rec.teeth }; if (cond === 'healthy' && !nt) delete teeth[sel]; else teeth[sel] = { cond, note: nt };
    await save('dental', { ...rec, teeth, history: [{ ts: Date.now(), tooth: sel, cond, by: d.session.name }, ...(rec.history || [])].slice(0, 40) });
    log('updated dental chart', 'dental', `${patient.name}: tooth ${sel} ${CONDS[cond].en}`);
  };
  const row = (list, upper, y) => <g transform={`translate(0,${y})`}>{list.map((n, i) => <Tooth key={n} n={n} x={i * 54 + (i >= 8 ? 14 : 0)} upper={upper} data={rec.teeth[n]} sel={sel === n} onSel={pick} />)}</g>;
  const counts = Object.values(rec.teeth).reduce((m, x) => ({ ...m, [x.cond]: (m[x.cond] || 0) + 1 }), {});
  const q = sel && (sel < 20 ? 'Upper right' : sel < 30 ? 'Upper left' : sel < 40 ? 'Lower left' : 'Lower right');
  return (
    <div className="dental">
      <div className="chart-wrap">
        <div className="jaw-label">{t('Upper jaw')}</div>
        <svg viewBox="0 0 892 270" width="100%" direction="ltr" className="teeth-svg" role="img" aria-label="Dental chart">
          <line x1="446" y1="0" x2="446" y2="270" stroke="#c9d6de" strokeDasharray="4 4" />
          {row(UPPER, true, 0)}{row(LOWER, false, 140)}
        </svg>
        <div className="jaw-label">{t('Lower jaw')}</div>
        <div className="legend wrap">{Object.entries(CONDS).map(([k, c]) => <span key={k}><i style={{ background: k === 'healthy' ? '#fff' : c.mark || '#ccc', border: '1px solid #9aa9b3' }} /> {t(c.en)}{counts[k] ? ` (${counts[k]})` : ''}</span>)}</div>
      </div>
      <aside className="tooth-panel card">
        {!sel ? <p className="muted">{t('Tap a tooth to record its condition.')}</p> : (
          <>
            <h3>{t('Tooth')} {sel}</h3>
            <p className="muted">{t(q)} · {t(NAMES[KIND(sel)])}</p>
            <div className="cond-grid">
              {Object.entries(CONDS).map(([k, c]) => <button key={k} disabled={!edit} className={`cond ${(rec.teeth[sel]?.cond || 'healthy') === k ? 'on' : ''}`} onClick={() => apply(k)}>{t(c.en)}</button>)}
            </div>
            <label className="field"><span>{t('Note for this tooth')}</span><textarea rows="2" value={note} disabled={!edit} onChange={(e) => setNote(e.target.value)} /></label>
            {edit && <button className="btn" onClick={() => apply(rec.teeth[sel]?.cond || 'healthy', note)}>{t('Save note')}</button>}
          </>
        )}
        <h4>{t('Chart history')}</h4>
        <ul className="hist">{(rec.history || []).slice(0, 6).map((h, i) => <li key={i}><b>{h.tooth}</b> {t(CONDS[h.cond].en)} <small>{ts(h.ts)} · {h.by}</small></li>)}{!(rec.history || []).length && <li className="muted">-</li>}</ul>
      </aside>
    </div>
  );
}
