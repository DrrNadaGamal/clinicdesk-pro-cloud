import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData, save, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Avatar, Badge, Field, Empty, Line } from '../ui.jsx';
import { PatientForm } from './Patients.jsx';
import Dental from './Dental.jsx';
import Vascular from './Vascular.jsx';
import Pediatrics from './Pediatrics.jsx';
import FilesTab from './FilesTab.jsx';
import InvoiceModal from './InvoiceModal.jsx';
import { PrescriptionModal } from './Print.jsx';
import { OrderModal, ResultModal } from './Lab.jsx';
import { testById, flagOf } from '../labdata.js';
import { ageOf, invoiceTotals, measurementSeries, today, uid, waLink } from '../util.js';
import { TEMPLATES, templateById, templateForSpecialty, emptyExam, vitalsFor, cleanExam, examToMeasurements, examSummary } from '../exam.js';
import { ageInMonths } from '../growth.js';
import { searchIcd, icdLabel } from '../icd10.js';
import { checkRx, worstSeverity, SOURCES } from '../interactions.js';
import { issueCode, revokeCode, codeState, PORTAL_DAYS } from '../portal.js';
import Dictate from '../Dictate.jsx';
import Packages from './Packages.jsx';
import { appendText } from '../dictation.js';

// What kind of visit this was. It is what makes the history readable a year later.
const VISIT_TYPES = [['consult', 'Consultation'], ['followup', 'Follow-up'], ['procedure', 'Procedure'], ['emergency', 'Emergency']];
const VISIT_LABEL = Object.fromEntries(VISIT_TYPES);

const MEASURES = ['Blood pressure (systolic)', 'Blood pressure (diastolic)', 'Fasting blood sugar', 'Random blood sugar', 'Visual acuity (right)', 'Visual acuity (left)', 'Heart rate', 'Temperature', 'Oxygen saturation', 'ABI (right)', 'ABI (left)', 'Creatinine', 'eGFR'];

const DRUGS = ['Amoxicillin 250mg', 'Amoxicillin/Clavulanate 625mg', 'Paracetamol 500mg', 'Paracetamol syrup', 'Ibuprofen 400mg', 'Cetirizine 10mg', 'Omeprazole 20mg', 'Chlorhexidine mouthwash', 'Hydrocortisone 1% cream', 'Azithromycin 500mg', 'Vitamin D3 drops'];

function VisitForm({ patient, visit, onClose }) {
  const d = useData(); const { t, pick, lang } = useT();
  const lastSeen = d.visits.filter((x) => x.patientId === patient.id && !x.deleted).sort((a, b) => b.date.localeCompare(a.date))[0];
  const myDoc = d.doctors.find((x) => x.id === d.session.doctorId)?.id || lastSeen?.doctorId || d.doctors[0].id;
  const specialtyOf = (id) => d.doctors.find((x) => x.id === id)?.specialty;
  const [v, setV] = useState(visit
    ? { measurements: [], ...visit, exam: visit.exam || emptyExam(templateForSpecialty(specialtyOf(visit.doctorId))) }
    : { patientId: patient.id, doctorId: myDoc, date: today(), type: 'consult', complaint: '', diagnosis: '', notes: '', advice: '', weight: '', height: '', rx: [], measurements: [], exam: emptyExam(templateForSpecialty(specialtyOf(myDoc))) });
  const [err, setErr] = useState('');
  const [icdQ, setIcdQ] = useState(''); const [override, setOverride] = useState(!!(visit && visit.override));
  const exam = v.exam || emptyExam();
  const setExam = (patch) => setV({ ...v, exam: { ...exam, ...patch } });
  const setVital = (key, val) => setExam({ vitals: { ...exam.vitals, [key]: val } });
  const toggleFinding = (field, state) => setExam({ f: { ...exam.f, [field]: exam.f?.[field] === state ? undefined : state } });
  // What the patient is already taking: the medicines on their recent visits.
  const activeMeds = d.visits.filter((x) => x.patientId === patient.id && !x.deleted && x.id !== v.id)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).flatMap((x) => (x.rx || []).map((r) => r.name)).filter(Boolean);
  const alerts = checkRx((v.rx || []).map((r) => r.name), { activeNames: activeMeds, allergies: patient.allergies });
  const worst = worstSeverity(alerts);
  const codes = v.icd || [];
  const suggestions = icdQ.trim().length > 1 ? searchIcd(icdQ, { lang }) : [];
  const setRx = (i, k, val) => setV({ ...v, rx: v.rx.map((r, j) => (j === i ? { ...r, [k]: val } : r)) });
  const setM = (i, k, val) => setV({ ...v, measurements: v.measurements.map((m, j) => (j === i ? { ...m, [k]: val } : m)) });
  const submit = async () => {
    if (!v.complaint.trim() && !v.diagnosis.trim()) return setErr(t('Enter a complaint or a diagnosis.'));
    if (worst === 'major' && !override) return setErr(t('A major interaction was found. Read it, then tick the override to record why you are prescribing anyway.'));
    const examOut = cleanExam(v.exam);
    const typed = v.measurements.filter((m) => m.name.trim() && m.value !== '' && isFinite(Number(m.value))).map((m) => ({ ...m, value: Number(m.value) }));
    const fromExam = examToMeasurements(examOut || {});
    const rec = await save('visits', { ...v, id: v.id || uid('v'), exam: examOut || undefined, rx: v.rx.filter((r) => r.name.trim()), icd: codes, override: worst === 'major' ? { at: Date.now(), by: d.session?.name, alerts: alerts.map((a) => a.title) } : (v.override || undefined), measurements: [...typed.filter((m) => !fromExam.some((x) => x.name === m.name)), ...fromExam] });
    if (worst === 'major') log('interaction override', 'visit', `${patient.name}: ${alerts.filter((a) => a.severity === 'major').map((a) => a.title).join(', ')}`);
    log(visit ? 'visit updated' : 'visit added', 'visit', `${patient.name}: ${rec.diagnosis || rec.complaint}`); onClose();
  };
  return (
    <Modal title={visit ? t('Edit visit') : t('New visit')} onClose={onClose} wide foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={submit}>{t('Save visit')}</button></>}>
      <div className="form-grid">
        <Field label={t('Date')}><input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        <Field label={t('Doctor')}><select value={v.doctorId} onChange={(e) => setV({ ...v, doctorId: e.target.value })}>{d.doctors.map((x) => <option key={x.id} value={x.id}>{pick(x, 'name')}</option>)}</select></Field>
        <Field label={t('Visit type')} span>
          <div className="chips">{VISIT_TYPES.map(([k, l]) => <button key={k} type="button" className={`chip ${(v.type || 'consult') === k ? 'on' : ''}`} onClick={() => setV({ ...v, type: k })}>{t(l)}</button>)}</div>
        </Field>
        <Field label={t('Complaint')} span><input value={v.complaint} onChange={(e) => setV({ ...v, complaint: e.target.value })} /></Field>
        <Field label={t('Diagnosis')} span><input value={v.diagnosis} onChange={(e) => setV({ ...v, diagnosis: e.target.value })} /></Field>
        <Field label={t('ICD-10 codes')} span>
          <div className="icd-wrap">
            {codes.length > 0 && <div className="chips" style={{ marginBottom: 8 }}>{codes.map((c) => (
              <span className="chip on" key={c}>{icdLabel(searchIcd(c, { limit: 1 })[0] || { code: c, en: c, ar: c }, lang)}
                <button className="x" type="button" onClick={() => setV({ ...v, icd: codes.filter((x) => x !== c) })}><Icon name="x" size={12} /></button></span>))}</div>}
            <input value={icdQ} onChange={(e) => setIcdQ(e.target.value)} placeholder={t('Search a code or a diagnosis, e.g. J06.9 or diabetes')} />
            {suggestions.length > 0 && (
              <ul className="pick-list icd-list">{suggestions.map((item) => (
                <li key={item.code} onClick={() => { if (!codes.includes(item.code)) setV({ ...v, icd: [...codes, item.code] }); setIcdQ(''); }}>
                  <b className="mono">{item.code}</b> {lang === 'ar' && item.ar ? item.ar : item.en}
                </li>))}</ul>
            )}
            <p className="tiny muted">{t('A starter set of common codes, not the full WHO ICD-10 list.')}</p>
          </div>
        </Field>
        <Field label={t('Weight (kg)')}><input type="number" step="0.1" value={v.weight ?? ''} onChange={(e) => setV({ ...v, weight: e.target.value })} /></Field>
        <Field label={t('Height (cm)')}><input type="number" value={v.height ?? ''} onChange={(e) => setV({ ...v, height: e.target.value })} /></Field>
        <Field label={t('Head circumference (cm)')}><input type="number" step="0.1" value={v.head ?? ''} onChange={(e) => setV({ ...v, head: e.target.value })} /></Field>
        <Field label={t('Clinical notes')} span><textarea rows="3" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
      <h4>{t('Examination')}</h4>
      <div className="exam-top">
        <Field label={t('Examination template')}><select value={exam.template} onChange={(e) => setExam({ template: e.target.value })}>{TEMPLATES.map((x) => <option key={x.id} value={x.id}>{t(x.label)}</option>)}</select></Field>
        <p className="muted small">{t('Vitals saved here are added to the trend charts automatically. The template follows the doctor’s specialty and you can change it for this visit.')}</p>
      </div>
      <div className="vitals-grid">
        {vitalsFor(exam).map((x) => (
          <label className="vital" key={x.id}>
            <span>{t(x.label)} <small>{x.unit}</small></span>
            <input type="number" step="any" inputMode="decimal" value={exam.vitals?.[x.id] ?? ''} onChange={(e) => setVital(x.id, e.target.value)} dir="ltr" />
          </label>
        ))}
      </div>
      <div className="exam-list">
        {templateById(exam.template).fields.map((field) => (
          <div className="exam-row" key={field}>
            <span>{t(field)}</span>
            <div className="seg">
              <button type="button" className={`ok${exam.f?.[field] === 'n' ? ' on' : ''}`} aria-pressed={exam.f?.[field] === 'n'} onClick={() => toggleFinding(field, 'n')}>{t('Normal')}</button>
              <button type="button" className={`bad${exam.f?.[field] === 'a' ? ' on' : ''}`} aria-pressed={exam.f?.[field] === 'a'} onClick={() => toggleFinding(field, 'a')}>{t('Abnormal')}</button>
            </div>
          </div>
        ))}
      </div>
      <Field label={t('Examination notes')} span><textarea rows="2" value={exam.note || ''} onChange={(e) => setExam({ note: e.target.value })} /></Field>
      <h4>{t('Measurements')}</h4>
      <p className="muted small">{t('Optional: record a numeric measurement (blood pressure, blood sugar, visual acuity…). Repeated measurements appear as a trend chart.')}</p>
      <datalist id="measures">{MEASURES.map((x) => <option key={x} value={x} />)}</datalist>
      {v.measurements.map((m, i) => (
        <div className="rx-row" key={i}>
          <input list="measures" placeholder={t('Measurement')} value={m.name} onChange={(e) => setM(i, 'name', e.target.value)} dir="ltr" />
          <input type="number" step="any" placeholder={t('Value')} value={m.value} onChange={(e) => setM(i, 'value', e.target.value)} dir="ltr" />
          <input placeholder={t('Unit')} value={m.unit} onChange={(e) => setM(i, 'unit', e.target.value)} dir="ltr" />
          <button className="x" onClick={() => setV({ ...v, measurements: v.measurements.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <button className="btn sm" onClick={() => setV({ ...v, measurements: [...v.measurements, { name: '', value: '', unit: '' }] })}><Icon name="plus" size={14} /> {t('Add measurement')}</button>
      <h4>{t('Prescription')}</h4>
      <div className="row-gap dictate-row">
        <Dictate onText={(txt) => setV({ ...v, diagnosis: appendText(v.diagnosis, txt) })} label={t('Dictate diagnosis')} />
        <Dictate onText={(txt) => setV({ ...v, rx: [...v.rx, { name: txt, dose: '', freq: '', days: '' }] })} label={t('Dictate a medicine')} />
        <Dictate onText={(txt) => setV({ ...v, advice: appendText(v.advice, txt) })} label={t('Dictate advice')} />
      </div>
      <p className="tiny muted">{t('Dictation types a draft you can edit. In Chrome the speech goes to Google’s speech service, so it needs internet and is not private to the device. It is not a medical device.')}</p>
      {patient.allergies && <p className="warnbox">{t('Allergy')}: {patient.allergies}</p>}
      {alerts.length > 0 && (
        <div className="alerts">
          {alerts.map((a, i) => (
            <div className={`alert ${a.severity}`} key={i}>
              <b>{a.severity === 'major' ? '⛔' : a.severity === 'moderate' ? '⚠' : 'ℹ'} {t(a.severity)} · {a.title}</b>
              <span>{lang === 'ar' && a.detailAr ? a.detailAr : a.detail}</span>
              {a.pair && a.pair.length === 2 && <small className="mono">{a.pair.join(' + ')}</small>}
            </div>))}
          <p className="tiny muted">{t('Interaction check: a starter list compiled from the BNF, Stockley\'s and FDA labels. A pharmacist must review it for this clinic; it is not a complete clinical database.')}</p>
          {worst === 'major' && (
            <label className="override"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} /> {t('I have read the major interaction and I am prescribing anyway (this is logged with my name).')}</label>
          )}
        </div>
      )}
      <datalist id="drugs">{DRUGS.map((x) => <option key={x} value={x} />)}</datalist>
      {v.rx.map((r, i) => (
        <div className="rx-row" key={i}>
          <input list="drugs" placeholder={t('Medicine')} value={r.name} onChange={(e) => setRx(i, 'name', e.target.value)} dir="ltr" />
          <input placeholder={t('Dose')} value={r.dose} onChange={(e) => setRx(i, 'dose', e.target.value)} />
          <input placeholder={t('How often')} value={r.freq} onChange={(e) => setRx(i, 'freq', e.target.value)} />
          <input type="number" placeholder={t('Days')} value={r.days} onChange={(e) => setRx(i, 'days', e.target.value)} />
          <button className="x" onClick={() => setV({ ...v, rx: v.rx.filter((_, j) => j !== i) })}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <button className="btn sm" onClick={() => setV({ ...v, rx: [...v.rx, { name: '', dose: '', freq: '', days: '' }] })}><Icon name="plus" size={14} /> {t('Add medicine')}</button>
      <Field label={t('Advice for the patient (printed on the prescription)')} span><textarea rows="2" value={v.advice || ''} onChange={(e) => setV({ ...v, advice: e.target.value })} /></Field>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}


// The code the clinic gives a patient so they can open their own records at /portal.
function PortalCard({ patient }) {
  const { t, lang, ts } = useT();
  const [busy, setBusy] = useState(false); const [copied, setCopied] = useState(false);
  const state = codeState(patient);
  const link = `${location.origin}${location.pathname}#/portal`;
  const message = lang === 'ar'
    ? `بوابة المرضى في العيادة: ${link}\nرقم موبايلك: ${patient.phone}\nكود الدخول: ${patient.portalCode}\nالكود صالح ${PORTAL_DAYS} أيام. متشاركوش مع حد.`
    : `Clinic patient portal: ${link}\nYour phone: ${patient.phone}\nYour code: ${patient.portalCode}\nThe code is valid for ${PORTAL_DAYS} days. Do not share it.`;
  const issue = async () => { setBusy(true); try { await save('patients', issueCode(patient)); log('portal code issued', 'patient', patient.name); } finally { setBusy(false); } };
  const revoke = async () => { setBusy(true); try { await save('patients', revokeCode(patient)); log('portal code revoked', 'patient', patient.name); } finally { setBusy(false); } };
  return (
    <section className="card">
      <div className="card-h"><h2><Icon name="users" size={17} /> {t('Patient portal')}</h2>
        <span className="tag">{state === 'active' ? t('code active') : state === 'expired' ? t('code expired') : t('no code')}</span></div>
      {state === 'active' ? (
        <>
          <p className="muted small">{t('Give this code to the patient. They sign in at the portal with their phone number and this code.')}</p>
          <p className="mono" style={{ fontSize: 22, letterSpacing: 3 }} dir="ltr">{patient.portalCode}</p>
          <p className="tiny muted">{t('Valid until {d}', { d: ts(patient.portalCodeExp) })}</p>
          <div className="row-gap">
            <button className="btn sm" onClick={async () => { await navigator.clipboard?.writeText(message); setCopied(true); }}>{copied ? t('Copied') : t('Copy the message for the patient')}</button>
            <a className="btn sm" href={waLink(patient.phone, message)} target="_blank" rel="noreferrer"><Icon name="send" size={14} /> WhatsApp</a>
            <button className="btn sm" disabled={busy} onClick={issue}>{t('New code')}</button>
            <button className="btn sm danger-o" disabled={busy} onClick={revoke}>{t('Revoke')}</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">{t('The portal lets a patient see their own appointments, prescriptions, lab results and bills, and cancel an appointment far enough ahead.')}</p>
          <button className="btn primary" disabled={busy} onClick={issue}><Icon name="plus" size={14} /> {t('Create a portal code')}</button>
        </>
      )}
      <p className="tiny muted">{t('The patient signs in with their phone, the code and their date of birth. Five wrong tries lock the code until you issue a new one. It is not national-ID verification, so treat the code like a key and revoke it when you are done.')}</p>
    </section>
  );
}

function ExamChips({ exam }) {
  const { t } = useT();
  const s = examSummary(exam);
  if (!s) return null;
  return (
    <div className="exam-sum">
      {s.vitals.map((x) => <span key={x.id} className={`chip3${x.bad ? ' bad' : ''}`}>{t(x.label)} <b>{x.text}</b>{x.unit ? <small>{/^[/%]/.test(x.unit) ? '' : ' '}{x.unit}</small> : null}</span>)}
      {s.abnormal.map((a) => <span key={a} className="chip3 bad">{t(a)}: {t('Abnormal')}</span>)}
      {s.findings.length > 0 && s.abnormal.length === 0 && <span className="chip3 ok">{t(s.templateLabel)}: {t('Normal')}</span>}
      {s.note && <p className="small exam-note" dir="auto">{s.note}</p>}
    </div>
  );
}

export default function PatientFile() {
  const { id } = useParams(); const nav = useNavigate();
  const d = useData(); const { t, pick, date, money, lang } = useT();
  const p = d.patients.find((x) => x.id === id);
  const clin = can('clinical.view'); const bill = can('billing.view');
  const [tab, setTab] = useState(clin ? 'overview' : bill ? 'billing' : 'overview');
  const [visitForm, setVisitForm] = useState(null); const [rx, setRx] = useState(null);
  const issueRx = async (vv) => { await save('visits', { ...vv, issued: { at: Date.now(), by: d.session?.name, rx: (vv.rx || []).map((r) => ({ ...r })), advice: vv.advice || '', diagnosis: vv.diagnosis || '', icd: vv.icd || [] } }); log('prescription copy kept', 'visit', vv.id); };
  const [inv, setInv] = useState(null); const [editing, setEditing] = useState(false); const [lab, setLab] = useState(null);
  useEffect(() => { setTab(clin ? 'overview' : bill ? 'billing' : 'overview'); }, [id]); // eslint-disable-line
  if (!p || p.deleted) return <Empty>{t('Patient not found.')} <Link to="/patients">{t('Back to patients')}</Link></Empty>;
  const visits = d.visits.filter((v) => v.patientId === id && !v.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const invs = d.invoices.filter((i) => i.patientId === id && !i.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const appts = d.appointments.filter((a) => a.patientId === id && !a.deleted && a.date >= today() && a.status !== 'cancelled').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const doc = (x) => d.doctors.find((y) => y.id === x);
  const growth = visits.filter((v) => v.weight).sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  const isChild = ageOf(p.birth) < 18;
  const labOrders = (d.labOrders || []).filter((o) => o.patientId === id && !o.deleted);
  const tabs = [['overview', 'Overview'], clin && ['labs', 'Labs'], clin && isChild && ['pediatrics', 'Pediatrics'], clin && ['trends', 'Trends'], clin && ['dental', 'Dental chart'], clin && ['vascular', 'Vascular & cath'], clin && ['files', 'Photos & X-rays'], bill && ['packages', 'Packages'], bill && ['billing', 'Billing']].filter(Boolean);
  return (
    <>
      <div className="topbar">
        <div className="who big"><Avatar name={p.name} /><div><h1>{p.name}</h1><p className="muted">{p.fileNo} · {ageOf(p.birth) < 2 && p.birth ? `${Math.floor(ageInMonths(p.birth, today()))} ${t('months')}` : `${ageOf(p.birth)} ${t('years')}`} · {p.sex === 'F' ? t('Female') : t('Male')} · <span dir="ltr">{p.phone}</span></p></div></div>
        <div className="row-gap">
          <a className="btn" href={waLink(p.phone, '')} target="_blank" rel="noreferrer"><Icon name="send" size={15} /> WhatsApp</a>
          {can('billing.edit') && <Link className="btn" to={`/charges?p=${p.id}`}><Icon name="receipt" size={15} /> {t('Charge')}</Link>}
          {can('patients.edit') && <button className="btn" onClick={() => setEditing(true)}>{t('Edit')}</button>}
          {can('patients.edit') && <button className="btn danger-o" onClick={async () => { await softDelete('patients', p, p.name); nav('/patients'); }}><Icon name="trash" size={15} /></button>}
        </div>
      </div>
      {clin && p.allergies && <div className="warnbox">⚠ {t('Allergy')}: <b>{p.allergies}</b></div>}
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(l)}</button>)}</div>

      {tab === 'overview' && (
        <div className="grid2">
          <section className="card">
            <div className="card-h"><h2>{t('Visits')}</h2>{can('clinical.edit') && <button className="btn sm primary" onClick={() => setVisitForm({})}><Icon name="plus" size={14} /> {t('New visit')}</button>}</div>
            {!clin ? <Empty>{t('Medical notes are hidden for your role.')}</Empty> : visits.length === 0 ? <Empty>{t('No visits recorded.')}</Empty> : (
              <ul className="timeline">{visits.map((v) => (
                <li key={v.id}><div className="dot" /><div className="tl-body">
                  <div className="tl-h"><b>{date(v.date)}</b><span className="muted">{doc(v.doctorId) && pick(doc(v.doctorId), 'name')}</span><span className="tag">{t(VISIT_LABEL[v.type] || VISIT_LABEL.consult)}</span></div>
                  <div><b>{v.diagnosis || '-'}</b> <span className="muted">· {v.complaint}</span>
                    {(v.icd || []).length > 0 && <small className="sub mono">{v.icd.join(' · ')}</small>}
                    {v.override && <small className="sub" style={{ color: 'var(--danger, #b42318)' }}>{t('interaction override recorded')}</small>}</div>
                  <ExamChips exam={v.exam} />
                  {v.notes && <p className="small">{v.notes}</p>}
                  {(v.rx || []).length > 0 && <div className="rx-chips">{v.rx.map((r, i) => <span key={i} className="chip2" dir="ltr">{r.name}</span>)}</div>}
                  {v.issued && <small className="sub">{t('Prescription copy kept')} · {date(new Date(v.issued.at).toISOString().slice(0, 10))}</small>}
                  <div className="row-gap">{(v.rx || []).length > 0 && <button className="btn sm" onClick={() => setRx(v)}><Icon name="print" size={14} /> {t('Prescription')}</button>}
                    {can('clinical.edit') && <button className="btn sm" onClick={() => setVisitForm(v)}>{t('Edit')}</button>}
                    {can('clinical.edit') && <button className="btn sm danger-o" onClick={() => softDelete('visits', v, `${p.name}: ${v.diagnosis}`)}><Icon name="trash" size={13} /></button>}</div>
                </div></li>))}</ul>
            )}
          </section>
          <div className="stack">
            {can('patients.edit') && <PortalCard patient={p} />}
          <section className="card"><div className="card-h"><h2>{t('Upcoming appointments')}</h2></div>
              {appts.length === 0 ? <Empty>{t('Nothing booked.')}</Empty> : <table className="tbl"><tbody>{appts.map((a) => <tr key={a.id}><td>{date(a.date)} <span className="mono">{a.time}</span></td><td>{pick(doc(a.doctorId), 'name')}</td><td><Badge status={a.status} /></td></tr>)}</tbody></table>}
            </section>
            {clin && growth.length >= 2 && (
              <section className="card"><div className="card-h"><h2>{t('Growth: weight')}</h2></div>
                <Line unit=" kg" points={growth.map((v) => ({ x: new Date(v.date).getTime(), y: Number(v.weight), label: v.date.slice(2, 7) }))} />
                <Line unit=" cm" color="#2b6cb0" points={growth.filter((v) => v.height).map((v) => ({ x: new Date(v.date).getTime(), y: Number(v.height), label: v.date.slice(2, 7) }))} />
              </section>
            )}
          </div>
        </div>
      )}
      {tab === 'labs' && clin && (() => {
        const orders = [...labOrders].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
        const flagged = (o) => o.status === 'resulted' && o.tests.some((tid) => { const f = flagOf(testById(tid), o.results[tid], p); return f === 'low' || f === 'high'; });
        return (
          <section className="card">
            <div className="card-h"><h2>{t('Lab results')} <span className="tag">{orders.length}</span></h2>
              {can('clinical.edit') && <button className="btn sm primary" onClick={() => setLab({ order: null })}><Icon name="plus" size={14} /> {t('New lab order')}</button>}</div>
            {orders.length === 0 ? <Empty>{t('No lab orders for this patient yet.')}</Empty> : (
              <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Date')}</th><th>{t('Tests')}</th><th>{t('Status')}</th><th /></tr></thead>
                <tbody>{orders.map((o) => (
                  <tr key={o.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{date(o.date)}</td>
                    <td>{o.tests.map((tid) => (lang === 'ar' ? testById(tid).ar : testById(tid).en)).join('، ')}</td>
                    <td><Badge status={o.status} label={t({ ordered: 'Ordered', collected: 'Sample collected', resulted: 'Resulted' }[o.status])} />{flagged(o) && <> <Badge status="high" label={t('Flagged')} /></>}</td>
                    <td className="actions">{o.status === 'resulted' ? <button className="btn sm" onClick={() => setLab({ order: o, ro: true })}>{t('View')}</button> : can('clinical.edit') ? <button className="btn sm primary" onClick={() => setLab({ order: o, ro: false })}>{t('Enter results')}</button> : null}</td>
                  </tr>))}
                </tbody></table></div>
            )}
            <p className="tiny muted">{t('Results are typed in by staff and flagged against typical adult ranges. A doctor interprets every result.')}</p>
          </section>
        );
      })()}
      {tab === 'trends' && clin && (() => {
        const series = measurementSeries(visits);
        if (series.length === 0) return <section className="card"><Empty>{t('Not enough data yet: record the same measurement in at least two visits.')}</Empty></section>;
        return <div className="grid2">{series.map((s, i) => (
          <section className="card" key={s.name}><div className="card-h"><h2>{s.name}{s.unit ? ` (${s.unit})` : ''}</h2><span className="tag">{s.points.length} {t('Visits')}</span></div>
            <Line unit={' ' + s.unit} color={['#0e7c7b', '#2b6cb0', '#b97a0d', '#7a4fd0'][i % 4]} points={s.points.slice(-14)} />
            <p className="tiny muted">{t('Latest')}: <b>{s.points[s.points.length - 1].y} {s.unit}</b> · {t('First')}: {s.points[0].y} {s.unit}</p>
          </section>))}</div>;
      })()}
      {tab === 'pediatrics' && clin && isChild && <Pediatrics patient={p} />}
      {tab === 'dental' && clin && <Dental patient={p} />}
      {tab === 'vascular' && clin && <Vascular patient={p} />}
      {tab === 'files' && clin && <FilesTab patient={p} />}
      {tab === 'packages' && bill && <Packages patient={p} />}
      {tab === 'billing' && bill && (
        <section className="card">
          <div className="card-h"><h2>{t('Invoices')}</h2>{can('billing.edit') && <button className="btn sm primary" onClick={() => setInv('new')}><Icon name="plus" size={14} /> {t('New invoice')}</button>}</div>
          {invs.length === 0 ? <Empty>{t('No invoices.')}</Empty> : (
            <table className="tbl hover"><thead><tr><th>{t('Invoice')}</th><th>{t('Date')}</th><th>{t('Total')}</th><th>{t('Balance due')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{invs.map((i) => { const x = invoiceTotals(i); return <tr key={i.id} onClick={() => setInv(i.id)}><td className="mono">{i.no}</td><td>{date(i.date)}</td><td>{money(x.total)}</td><td>{money(x.due)}</td><td><Badge status={x.status} />{i.plan && <span className="tag">{t('Installments')}</span>}</td></tr>; })}</tbody></table>
          )}
        </section>
      )}
      {visitForm && <VisitForm patient={p} visit={visitForm.id ? visitForm : null} onClose={() => setVisitForm(null)} />}
      {rx && <PrescriptionModal visit={d.visits.find((x) => x.id === rx.id) || rx} patient={p} doctor={doc(rx.doctorId)} clinic={d.settings.clinic} onClose={() => setRx(null)} onIssue={can('clinical.edit') ? (vv) => issueRx(vv) : undefined} />}
      {inv && <InvoiceModal invoiceId={inv === 'new' ? null : inv} patientId={p.id} onClose={() => setInv(null)} />}
      {editing && <PatientForm patient={p} onClose={() => setEditing(false)} />}
      {lab && (lab.order ? <ResultModal order={lab.order} readOnly={lab.ro} onClose={() => setLab(null)} /> : <OrderModal patientId={p.id} onClose={() => setLab(null)} />)}
    </>
  );
}
