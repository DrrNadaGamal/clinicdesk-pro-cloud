import { useMemo, useState } from 'react';
import { useData, save, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Field, Empty, Badge } from '../ui.jsx';
import { today, uid, waLink, addDays } from '../util.js';
import { INDICATORS, measurements, valueFor, percentileOf, zScore, bandOf, curves, ageInMonths } from '../growth.js';
import { cardFor, counts, nextDose, reminderText, VAX_BY_ID, DUE_WINDOW, addMonths } from '../vax.js';

const BAND_LABEL = { low: 'Below the 3rd percentile', high: 'Above the 97th percentile', lowNormal: 'Low-normal range', highNormal: 'High-normal range', normal: 'Within the normal range' };
const BAND_COLOR = { low: 'danger', high: 'danger', lowNormal: 'warn', highNormal: 'warn', normal: 'ok' };

export function GrowthChart({ sex, indicator, rows, height = 300 }) {
  const W = 560, H = height, P = { l: 46, r: 14, t: 14, b: 26 };
  const maxMonths = Math.min(60, Math.max(12, Math.ceil(Math.max(6, ...rows.map((r) => r.months || 0))) + 3));
  const cs = curves(indicator, sex, maxMonths);
  const vals = cs.flatMap((c) => c.points.map((p) => p.v)).concat(rows.map((r) => r.v));
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.05 || 1;
  const y0 = lo - pad, y1 = hi + pad;
  const X = (m) => P.l + (m / maxMonths) * (W - P.l - P.r);
  const Y = (v) => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b);
  const line = (c) => c.points.map((p) => `${X(p.m)},${Y(p.v)}`).join(' ');
  const band = (a, b) => `${a.points.map((p) => `${X(p.m)},${Y(p.v)}`).join(' ')} ${[...b.points].reverse().map((p) => `${X(p.m)},${Y(p.v)}`).join(' ')}`;
  const [p3, p15, p50, p85, p97] = cs;
  const step = maxMonths <= 12 ? 2 : maxMonths <= 24 ? 3 : 6;
  const xTicks = Array.from({ length: Math.floor(maxMonths / step) + 1 }, (_, i) => i * step);
  const yTicks = [y0, (y0 + y1) / 2, y1];
  const dec = y1 - y0 < 6 ? 1 : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="chart" direction="ltr" role="img">
      <polygon points={band(p3, p97)} fill="#d9f0ef" opacity=".55" />
      <polygon points={band(p15, p85)} fill="#bfe4e2" opacity=".6" />
      {[p3, p97].map((c, i) => <polyline key={'o' + i} points={line(c)} fill="none" stroke="#8ecac7" strokeWidth="1" strokeDasharray="3 3" />)}
      {[p15, p85].map((c, i) => <polyline key={'i' + i} points={line(c)} fill="none" stroke="#5fb0ad" strokeWidth="1" />)}
      <polyline points={line(p50)} fill="none" stroke="#0e7c7b" strokeWidth="1.6" strokeDasharray="5 3" />
      <text x={X(maxMonths) - 2} y={Y(p50.points[p50.points.length - 1].v) - 5} fontSize="9" fill="#0e7c7b" textAnchor="end">P50</text>
      {rows.length > 1 && <polyline points={rows.map((r) => `${X(r.months)},${Y(r.v)}`).join(' ')} fill="none" stroke="#c13b4a" strokeWidth="2.6" strokeLinejoin="round" />}
      {rows.map((r, i) => <circle key={i} cx={X(r.months)} cy={Y(r.v)} r={i === rows.length - 1 ? 5 : 3.4} fill="#fff" stroke="#c13b4a" strokeWidth="2" />)}
      {[y0, (y0 + y1) / 2, y1].map((v, i) => <g key={i}><line x1={P.l} x2={W - P.r} y1={Y(v)} y2={Y(v)} stroke="#e6edf1" /><text x={P.l - 6} y={Y(v) + 4} fontSize="10" fill="#8aa0ad" textAnchor="end">{v.toFixed(dec)}</text></g>)}
      {xTicks.map((m, i) => <text key={i} x={X(m)} y={H - 6} fontSize="10" fill="#8aa0ad" textAnchor="middle">{m}</text>)}
      <text x={W / 2} y={H - 6} fontSize="0" fill="none">{''}</text>
    </svg>
  );
}

const DRUGS = [
  { id: 'para', en: 'Paracetamol syrup 120 mg/5 ml', ar: 'باراسيتامول شراب ١٢٠ مجم / ٥ مل', mgPerMl: 24, per: 'dose', mgPerKg: 15, maxDay: 60, doses: 4 },
  { id: 'ibu', en: 'Ibuprofen syrup 100 mg/5 ml', ar: 'إيبوبروفين شراب ١٠٠ مجم / ٥ مل', mgPerMl: 20, per: 'dose', mgPerKg: 10, maxDay: 30, doses: 3 },
  { id: 'amox', en: 'Amoxicillin suspension 250 mg/5 ml', ar: 'أموكسيسيلين معلق ٢٥٠ مجم / ٥ مل', mgPerMl: 50, per: 'day', mgPerKg: 40, maxDay: 90, doses: 3 },
  { id: 'azi', en: 'Azithromycin suspension 200 mg/5 ml', ar: 'أزيثرومايسين معلق ٢٠٠ مجم / ٥ مل', mgPerMl: 40, per: 'dose', mgPerKg: 10, maxDay: 10, doses: 1 },
  { id: 'cet', en: 'Cetirizine syrup 5 mg/5 ml', ar: 'سيتيريزين شراب ٥ مجم / ٥ مل', mgPerMl: 1, per: 'day', mgPerKg: 0.25, maxDay: 0.5, doses: 1 },
  { id: 'custom', en: 'Other medicine (enter it yourself)', ar: 'دواء آخر (أدخله بنفسك)', mgPerMl: 0, per: 'dose', mgPerKg: 0, maxDay: 0, doses: 3 },
];

function DoseCalc({ weight }) {
  const { t, lang } = useT();
  const [drugId, setDrugId] = useState('para');
  const drug = DRUGS.find((x) => x.id === drugId);
  const [kg, setKg] = useState(weight || '');
  const [mgPerKg, setMgPerKg] = useState(drug.mgPerKg);
  const [mgPerMl, setMgPerMl] = useState(drug.mgPerMl);
  const [per, setPer] = useState(drug.per);
  const [doses, setDoses] = useState(drug.doses);
  const pickDrug = (id) => { const x = DRUGS.find((y) => y.id === id); setDrugId(id); setMgPerKg(x.mgPerKg); setMgPerMl(x.mgPerMl); setPer(x.per); setDoses(x.doses); };
  const w = Number(kg) || 0;
  const mgPerDay = w * Number(mgPerKg || 0);
  const mgPerDose = per === 'day' ? mgPerDay / (Number(doses) || 1) : mgPerDay;
  const mlPerDose = mgPerMl ? mgPerDose / Number(mgPerMl) : 0;
  const mlPerDay = mlPerDose * (Number(doses) || 1);
  const over = drug.maxDay && Number(mgPerKg) > drug.maxDay;
  const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const r2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
  return (
    <section className="card">
      <div className="card-h"><h2><Icon name="chart" size={17} /> {t('Weight-based dose calculator')}</h2><span className="tag">{t('mg/kg')}</span></div>
      <div className="form-grid">
        <Field label={t('Medicine')}><select value={drugId} onChange={(e) => pickDrug(e.target.value)}>{DRUGS.map((x) => <option key={x.id} value={x.id}>{lang === 'ar' ? x.ar : x.en}</option>)}</select></Field>
        <Field label={t('Child weight (kg)')}><input type="number" step="0.1" value={kg} onChange={(e) => setKg(e.target.value)} dir="ltr" /></Field>
        <Field label={per === 'day' ? t('Dose per kg per day (mg/kg/day)') : t('Dose per kg per dose (mg/kg/dose)')}><input type="number" step="0.01" value={mgPerKg} onChange={(e) => setMgPerKg(e.target.value)} dir="ltr" /></Field>
        <Field label={t('Concentration (mg per ml)')}><input type="number" step="0.1" value={mgPerMl} onChange={(e) => setMgPerMl(e.target.value)} dir="ltr" /></Field>
        <Field label={t('Doses per day')}><input type="number" min="1" max="6" value={doses} onChange={(e) => setDoses(e.target.value)} dir="ltr" /></Field>
        <Field label={t('Dose is written as')}><select value={per} onChange={(e) => setPer(e.target.value)}><option value="dose">{t('per dose')}</option><option value="day">{t('per day, divided')}</option></select></Field>
      </div>
      {w > 0 && mgPerMl > 0 ? (
        <div className="calc-out">
          <div><span>{t('Each dose')}</span><b>{r1(mlPerDose)} {t('ml')}</b><small>{r2(mgPerDose)} {t('mg')}</small></div>
          <div><span>{t('Per day')}</span><b>{r1(mlPerDay)} {t('ml')}</b><small>{r2(mgPerDay)} {t('mg')} · {doses}×</small></div>
          <div><span>{t('Daily mg/kg')}</span><b className={over ? 'neg' : ''}>{r2(mgPerKg)}</b><small>{drug.maxDay ? t('usual maximum {n} mg/kg/day', { n: drug.maxDay }) : t('no reference maximum in this preset')}</small></div>
        </div>
      ) : <p className="muted small">{t('Enter the child weight and the concentration to get the volume in ml.')}</p>}
      {over && <p className="warnbox">⚠ {t('This dose is above the usual maximum for this medicine. Check it before prescribing.')}</p>}
      <p className="tiny muted">{t('Reference values are typical starting points for children and can be changed. Always check the dose against your own formulary and the child’s condition; this calculator does not replace the doctor.')}</p>
    </section>
  );
}

function GiveModal({ patient, row, onClose }) {
  const d = useData(); const { t, lang } = useT();
  const [date, setDate] = useState(row.record?.date || today());
  const [batch, setBatch] = useState(row.record?.batch || '');
  const [notes, setNotes] = useState(row.record?.notes || '');
  const saveRec = async () => {
    await save('vaccinations', { id: row.record?.id || uid('vx'), patientId: patient.id, vaxId: row.dose.id, date, batch, notes, by: d.session?.name });
    log(row.record ? 'vaccination updated' : 'vaccination recorded', 'vaccination', `${patient.name}: ${row.dose.short}`);
    onClose();
  };
  return (
    <Modal title={`${t('Record a dose')} · ${lang === 'ar' ? row.dose.ar : row.dose.en}`} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={saveRec}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Date given')}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label={t('Batch / lot number')}><input value={batch} onChange={(e) => setBatch(e.target.value)} dir="ltr" /></Field>
        <Field label={t('Notes')} span><textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
      <p className="tiny muted">{t('The paper vaccination card issued at the health office stays the official record.')}</p>
    </Modal>
  );
}

function ReminderModal({ patient, row, onClose }) {
  const d = useData(); const { t, lang: ui } = useT();
  const [lang, setLang] = useState(ui);
  const days = Math.max(0, Math.round((new Date(row.due + 'T12:00') - new Date(today() + 'T12:00')) / 86400000));
  const [text, setText] = useState(() => reminderText(ui, { patient, row, clinic: d.settings.clinic, days }));
  const swap = (l) => { setLang(l); setText(reminderText(l, { patient, row, clinic: d.settings.clinic, days })); };
  const mark = async (channel) => { await save('outbox', { id: uid('o'), ts: Date.now(), patientId: patient.id, kind: 'vaccination', channel, lang, to: patient.name, phone: patient.phone, text, by: d.session?.name }); log('message prepared', 'message', `vaccination reminder to ${patient.name} via ${channel}`); };
  return (
    <Modal title={`${t('Vaccination reminder')} · ${patient.name}`} onClose={onClose} foot={<button className="btn" onClick={onClose}>{t('Close')}</button>}>
      <div className="seg"><button className={lang === 'ar' ? 'on' : ''} onClick={() => swap('ar')}>العربية</button><button className={lang === 'en' ? 'on' : ''} onClick={() => swap('en')}>English</button></div>
      <textarea className="msg" rows="4" value={text} onChange={(e) => setText(e.target.value)} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
      <div className="row-gap">
        <a className="btn primary" href={waLink(patient.phone, text)} target="_blank" rel="noreferrer" onClick={() => mark('whatsapp')}><Icon name="send" size={15} /> {t('Open in WhatsApp')}</a>
        <button className="btn" onClick={async () => { await navigator.clipboard?.writeText(text); mark('copy'); }}>{t('Copy')}</button>
      </div>
      <p className="tiny muted">{t('The message opens ready to send in your own WhatsApp. Sending it three days before the due date on its own needs a WhatsApp Business account and a server, which this demo does not have.')}</p>
    </Modal>
  );
}

function MeasureModal({ patient, onClose }) {
  const d = useData(); const { t } = useT();
  const [m, setM] = useState({ date: today(), weight: '', height: '', head: '' });
  const ok = m.weight || m.height || m.head;
  return (
    <Modal title={t('Record a growth measurement')} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" disabled={!ok} onClick={async () => { await save('growth', { id: uid('g'), patientId: patient.id, date: m.date, weight: Number(m.weight) || null, height: Number(m.height) || null, head: Number(m.head) || null, by: d.session?.name }); log('growth measurement added', 'growth', patient.name); onClose(); }}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Date')}><input type="date" value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} /></Field>
        <Field label={t('Weight (kg)')}><input type="number" step="0.1" value={m.weight} onChange={(e) => setM({ ...m, weight: e.target.value })} dir="ltr" /></Field>
        <Field label={t('Length/height (cm)')}><input type="number" step="0.1" value={m.height} onChange={(e) => setM({ ...m, height: e.target.value })} dir="ltr" /></Field>
        <Field label={t('Head circumference (cm)')}><input type="number" step="0.1" value={m.head} onChange={(e) => setM({ ...m, head: e.target.value })} dir="ltr" /></Field>
      </div>
    </Modal>
  );
}

export default function Pediatrics({ patient }) {
  const d = useData(); const { t, lang, pick, date } = useT();
  const [indicator, setIndicator] = useState('wfa');
  const [give, setGive] = useState(null); const [remind, setRemind] = useState(null); const [meas, setMeas] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const edit = can('clinical.edit');
  const visits = d.visits.filter((v) => v.patientId === patient.id && !v.deleted);
  const growth = d.growth.filter((g) => g.patientId === patient.id && !g.deleted);
  const records = d.vaccinations.filter((r) => r.patientId === patient.id && !r.deleted);
  const rows = useMemo(() => measurements(patient, visits, growth).map((r) => {
    const v = valueFor(r, indicator);
    return v ? { ...r, v, pct: percentileOf(indicator, patient.sex, r.months, v) } : null;
  }).filter(Boolean), [patient, visits, growth, indicator]);
  const card = useMemo(() => cardFor(patient, records, { optional: showOptional }), [patient, records, showOptional]);
  const c = counts(card); const next = nextDose(card);
  const chartRows = rows.filter((r) => r.months !== null && r.months <= 60);
  const latest = rows[rows.length - 1];
  const lastWeight = [...measurements(patient, visits, growth)].reverse().find((r) => r.weight)?.weight;
  const months = ageInMonths(patient.birth, today());
  if (!patient.birth) return <section className="card"><Empty>{t('Add the date of birth to the patient file to see growth charts and the vaccination card.')}</Empty></section>;
  return (
    <>
      <div className="stats">
        <div className="stat"><span className="k">{t('Age')}</span><b>{months !== null ? Math.floor(months) : '-'} <small>{t('months')}</small></b><small>{t('WHO standards run to 5 years')}</small></div>
        <div className="stat"><span className="k">{t('Latest weight')}</span><b>{lastWeight ? `${lastWeight} kg` : '-'}</b><small>{latest && latest.pct !== null ? `${INDICATORS[indicator].short} P${latest.pct}` : t('No measurement yet')}</small></div>
        <div className="stat"><span className="k">{t('Vaccinations given')}</span><b>{c.given}</b><small>{t('of {n} in the card', { n: card.length })}</small></div>
        <div className="stat"><span className="k">{t('Due or overdue')}</span><b className={c.overdue ? 'neg' : ''}>{c.overdue + c.due}</b><small>{c.overdue} {t('overdue')}</small></div>
      </div>

      <div className="grid2">
        <section className="card">
          <div className="card-h"><h2><Icon name="chart" size={17} /> {t('WHO growth chart')}</h2>
            {edit && <button className="btn sm" onClick={() => setMeas(true)}><Icon name="plus" size={14} /> {t('Measurement')}</button>}</div>
          <div className="chips">{Object.entries(INDICATORS).map(([k, v]) => <button key={k} className={`chip ${indicator === k ? 'on' : ''}`} onClick={() => setIndicator(k)}>{lang === 'ar' ? v.ar : v.short}</button>)}</div>
          {chartRows.length === 0 ? <Empty>{t('No measurement under 5 years for this chart yet. The WHO standards cover 0–60 months.')}</Empty> : (
            <>
              <GrowthChart sex={patient.sex} indicator={indicator} rows={chartRows} />
              <div className="legend wrap"><i style={{ background: '#d9f0ef' }} /> P3–P97 <i style={{ background: '#bfe4e2' }} /> P15–P85 <i style={{ background: '#0e7c7b' }} /> P50 <i style={{ background: '#c13b4a' }} /> {patient.name.split(' ')[0]}</div>
              {latest && latest.pct !== null && (
                <div className="summary">
                  {t('Latest')}: <b>{latest.v} {INDICATORS[indicator].unit}</b> · <b>P{latest.pct}</b> · z {zScore(indicator, patient.sex, latest.months, latest.v).toFixed(2)} ·{' '}
                  <span className={BAND_COLOR[bandOf(latest.pct)] === 'ok' ? 'pos' : BAND_COLOR[bandOf(latest.pct)] === 'warn' ? '' : 'neg'}>{t(BAND_LABEL[bandOf(latest.pct)])}</span>
                </div>
              )}
            </>
          )}
          <table className="tbl"><thead><tr><th>{t('Date')}</th><th>{t('Age (months)')}</th><th>{t('Weight')}</th><th>{t('Length')}</th><th>{t('Head')}</th><th>{t('Percentile')}</th></tr></thead>
            <tbody>{[...rows].reverse().slice(0, 8).map((r, i) => (
              <tr key={r.date + i}><td>{date(r.date)}</td><td className="mono">{r.months !== null ? r.months.toFixed(1) : '-'}</td><td>{r.weight || '-'}</td><td>{r.height || '-'}</td><td>{r.head || '-'}</td>
                <td className="mono">{r.pct !== null ? `P${r.pct}` : '-'}</td></tr>))}</tbody></table>
          <p className="tiny muted">{t('Percentiles and z-scores are calculated from the WHO Child Growth Standards (0–60 months) using the LMS method.')}</p>
        </section>

        <section className="card">
          <div className="card-h"><h2><Icon name="shield" size={17} /> {t('Vaccination card')}</h2>
            <label className="tiny muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={showOptional} onChange={(e) => setShowOptional(e.target.checked)} /> {t('Optional doses')}</label></div>
          {next && (
            <div className="infobox" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>{t('Next')}: <b>{lang === 'ar' ? next.dose.ar : next.dose.en}</b> · {date(next.due)}</span>
              {edit && <button className="btn sm" onClick={() => setRemind(next)}><Icon name="send" size={13} /> {t('Remind guardians')}</button>}
            </div>
          )}
          <div className="scroll-x">
            <table className="tbl"><thead><tr><th>{t('Dose')}</th><th>{t('Due')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>{card.map((row) => (
                <tr key={row.dose.id}>
                  <td><b>{row.dose.short}</b><small className="sub">{lang === 'ar' ? row.dose.ar : row.dose.en}</small></td>
                  <td className="mono">{row.due ? date(row.due) : '-'}</td>
                  <td><Badge status={row.status === 'given' ? 'completed' : row.status === 'overdue' ? 'overdue' : row.status === 'due' ? 'due' : 'scheduled'}
                    label={row.status === 'given' ? t('Given') : row.status === 'overdue' ? t('Overdue') : row.status === 'due' ? t('Due') : t('Upcoming')} /></td>
                  <td className="actions">
                    {edit && <button className="btn sm" onClick={() => setGive(row)}>{row.record ? t('Edit') : t('Record')}</button>}
                    {edit && row.record && <button className="btn sm danger-o" onClick={() => softDelete('vaccinations', row.record, `${patient.name}: ${row.dose.short}`)}><Icon name="trash" size={12} /></button>}
                  </td>
                </tr>))}</tbody></table>
          </div>
          <p className="tiny muted">{t('Default schedule: Egypt’s national immunisation programme (birth to 18 months, plus school-entry doses), with common optional vaccines you can switch on. Change any dose to match the clinic’s policy.')}</p>
        </section>
      </div>

      {edit && <DoseCalc weight={lastWeight} />}
      {give && <GiveModal patient={patient} row={give} onClose={() => setGive(null)} />}
      {remind && <ReminderModal patient={patient} row={remind} onClose={() => setRemind(null)} />}
      {meas && <MeasureModal patient={patient} onClose={() => setMeas(false)} />}
    </>
  );
}
