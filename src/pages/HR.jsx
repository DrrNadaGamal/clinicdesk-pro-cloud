import { useState } from 'react';
import { useData, save, softDelete, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Field, Empty } from '../ui.jsx';
import { today, uid, downloadCSV } from '../util.js';
import { STAFF_ROLES, LEAVE_TYPES, LEAVE_LABEL, STAFF_STATUS, leaveDays, leaveTotals, payLine, monthKeyOf, overlapsMonth } from '../hr.js';

const blank = () => ({ id: uid('st'), name: '', role: 'Receptionist', phone: '', hired: today(), salary: '', status: 'active', note: '' });

function StaffForm({ rec, onClose }) {
  const { t } = useT();
  const [f, setF] = useState(rec || blank()); const [err, setErr] = useState('');
  const go = async () => {
    if (!f.name.trim()) return setErr(t('Enter a name.'));
    if (f.salary !== '' && !(Number(f.salary) >= 0)) return setErr(t('Enter a salary of zero or more.'));
    await save('staff', { ...f, salary: Number(f.salary) || 0 });
    log(rec ? 'staff record edited' : 'staff record added', 'staff', f.name); onClose();
  };
  return (
    <Modal title={rec ? t('Edit staff record') : t('New staff record')} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={go}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Name')}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('Role')}><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select></Field>
        <Field label={t('Phone')}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} dir="ltr" /></Field>
        <Field label={t('Hire date')}><input type="date" value={f.hired} onChange={(e) => setF({ ...f, hired: e.target.value })} /></Field>
        <Field label={t('Monthly salary')}><input type="number" min="0" value={f.salary} onChange={(e) => setF({ ...f, salary: e.target.value })} /></Field>
        <Field label={t('Status')}><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STAFF_STATUS.map((s) => <option key={s} value={s}>{t(s === 'active' ? 'Working here' : 'Left')}</option>)}</select></Field>
        <Field label={t('Note')} span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

function LeaveForm({ staff, onClose }) {
  const { t } = useT();
  const [f, setF] = useState({ staffId: staff[0]?.id || '', type: 'annual', from: today(), to: today(), note: '' }); const [err, setErr] = useState('');
  const go = async () => {
    if (!f.staffId) return setErr(t('Choose a staff member.'));
    if (!leaveDays(f.from, f.to)) return setErr(t('The end date cannot be before the start date.'));
    await save('leave', { ...f, id: uid('lv'), status: 'pending', requestedAt: Date.now() });
    log('leave requested', 'leave', `${f.type} ${f.from}`); onClose();
  };
  return (
    <Modal title={t('New leave request')} onClose={onClose}
      foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={go}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Staff member')}><select value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label={t('Leave type')}><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{LEAVE_TYPES.map((k) => <option key={k} value={k}>{t(LEAVE_LABEL[k])}</option>)}</select></Field>
        <Field label={t('From')}><input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
        <Field label={t('To')}><input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        <Field label={t('Note')} span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function HR() {
  const d = useData(); const { t, date, money } = useT();
  const [tab, setTab] = useState('staff');
  const [edit, setEdit] = useState(null); const [adding, setAdding] = useState(false); const [leave, setLeave] = useState(false);
  const [month, setMonth] = useState(monthKeyOf());
  const staff = (d.staff || []).filter((s) => !s.deleted).sort((a, b) => a.name.localeCompare(b.name));
  const active = staff.filter((s) => s.status === 'active');
  const leaves = (d.leave || []).filter((l) => !l.deleted).sort((a, b) => b.from.localeCompare(a.from));
  const tot = leaveTotals(leaves);
  const nameOf = (id) => staff.find((s) => s.id === id)?.name || '-';
  const setLeaveStatus = async (l, status) => { await save('leave', { ...l, status, decidedAt: Date.now() }); log('leave ' + status, 'leave', nameOf(l.staffId)); };
  const pay = active.map((s) => ({ s, line: payLine(s, leaves, month) }));
  const payrollTotal = pay.reduce((a, r) => a + r.line.net, 0);

  return (
    <>
      <div className="topbar"><div><h1>{t('HR')}</h1><p className="muted">{t('Staff records, leave requests and a simple monthly pay sheet. This is not payroll: no tax, no social insurance.')}</p></div>
        {tab === 'staff' && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> {t('New staff record')}</button>}
        {tab === 'leave' && <button className="btn primary" onClick={() => setLeave(true)}><Icon name="plus" size={16} /> {t('New leave request')}</button>}
        {tab === 'pay' && <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}
      </div>
      <div className="tabs">{['staff', 'leave', 'pay'].map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t({ staff: 'Staff', leave: 'Leave', pay: 'Monthly pay' }[k])}</button>)}</div>

      {tab === 'staff' && (
        <section className="card">
          {!staff.length ? <Empty>{t('No staff records yet. Add the people who work here, doctors included if you want their leave in the same place.')}</Empty> : (
            <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Name')}</th><th>{t('Role')}</th><th>{t('Phone')}</th><th>{t('Hire date')}</th><th className="num">{t('Monthly salary')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>{staff.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td><td>{t(s.role)}</td><td className="mono" dir="ltr">{s.phone || '-'}</td><td>{date(s.hired)}</td>
                  <td className="num">{money(s.salary)}</td>
                  <td><span className="tag">{t(s.status === 'active' ? 'Working here' : 'Left')}</span></td>
                  <td className="actions"><button className="btn sm" onClick={() => setEdit(s)}>{t('Edit')}</button>
                    <button className="x" title={t('Move to recycle bin')} onClick={() => softDelete('staff', s, s.name)}><Icon name="trash" size={14} /></button></td>
                </tr>))}</tbody></table></div>
          )}
        </section>
      )}

      {tab === 'leave' && (
        <>
          <div className="stats">
            <div className="stat"><span className="k">{t('Leave requests')}</span><b>{tot.count}</b></div>
            <div className="stat"><span className="k">{t('Waiting for approval')}</span><b>{tot.pending}</b></div>
            <div className="stat"><span className="k">{t('Approved days')}</span><b>{tot.days}</b></div>
          </div>
          <section className="card">
            {!leaves.length ? <Empty>{t('No leave requests yet.')}</Empty> : (
              <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Staff member')}</th><th>{t('Leave type')}</th><th>{t('From')}</th><th>{t('To')}</th><th className="num">{t('Days')}</th><th>{t('Status')}</th><th /></tr></thead>
                <tbody>{leaves.map((l) => (
                  <tr key={l.id}>
                    <td>{nameOf(l.staffId)}</td><td>{t(LEAVE_LABEL[l.type] || l.type)}</td><td>{date(l.from)}</td><td>{date(l.to)}</td>
                    <td className="num">{leaveDays(l.from, l.to)}</td>
                    <td><span className="tag">{t(l.status === 'approved' ? 'Approved' : l.status === 'rejected' ? 'Rejected' : 'Pending')}</span></td>
                    <td className="actions">{l.status === 'pending' && <>
                      <button className="btn sm primary" onClick={() => setLeaveStatus(l, 'approved')}>{t('Approve')}</button>
                      <button className="btn sm" onClick={() => setLeaveStatus(l, 'rejected')}>{t('Reject')}</button></>}</td>
                  </tr>))}</tbody></table></div>
            )}
          </section>
        </>
      )}

      {tab === 'pay' && (
        <section className="card">
          <div className="card-h"><h2>{t('Pay sheet')} · {month}</h2>
            <button className="btn sm" onClick={() => downloadCSV(`pay-${month}.csv`, [['Name', 'Role', 'Salary', 'Unpaid days', 'Deduction', 'Net'], ...pay.map(({ s, line }) => [s.name, s.role, line.salary, line.unpaidDays, line.deduction, line.net])])}>CSV</button></div>
          <p className="muted">{t('Unpaid leave approved inside the month is deducted at one thirtieth of the monthly salary per day. Nothing else is deducted or added here.')}</p>
          {!pay.length ? <Empty>{t('No active staff to pay.')}</Empty> : (
            <div className="scroll-x"><table className="tbl"><thead><tr><th>{t('Name')}</th><th>{t('Role')}</th><th className="num">{t('Monthly salary')}</th><th className="num">{t('Unpaid days')}</th><th className="num">{t('Deduction')}</th><th className="num">{t('Net pay')}</th></tr></thead>
              <tbody>{pay.map(({ s, line }) => <tr key={s.id}><td>{s.name}</td><td>{t(s.role)}</td><td className="num">{money(line.salary)}</td><td className="num">{line.unpaidDays}</td><td className="num">{money(line.deduction)}</td><td className="num"><b>{money(line.net)}</b></td></tr>)}</tbody>
              <tfoot><tr><th colSpan={5}>{t('Total')}</th><th className="num">{money(payrollTotal)}</th></tr></tfoot></table></div>
          )}
        </section>
      )}

      {adding && <StaffForm onClose={() => setAdding(false)} />}
      {edit && <StaffForm rec={edit} onClose={() => setEdit(null)} />}
      {leave && <LeaveForm staff={active} onClose={() => setLeave(false)} />}
    </>
  );
}
