import { useState } from 'react';
import { useData, save, softDelete, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Modal, Icon, Badge, Field, Empty, Bars } from '../ui.jsx';
import InvoiceModal from './InvoiceModal.jsx';
import Treasury from './Treasury.jsx';
import { monthlyFinance } from './Dashboard.jsx';
import { invoiceTotals, today, uid, downloadCSV, monthKey, inBranch } from '../util.js';

export const EXPENSE_CATS = ['Rent', 'Salaries', 'Supplies', 'Utilities', 'Lab fees', 'Marketing', 'Equipment', 'Other'];

function ExpenseForm({ onClose }) {
  const { t } = useT(); const [f, setF] = useState({ date: today(), category: 'Supplies', desc: '', amount: '' }); const [err, setErr] = useState('');
  const go = async () => {
    if (!(Number(f.amount) > 0)) return setErr(t('Enter an amount above zero.'));
    await save('expenses', { ...f, id: uid('e'), amount: Number(f.amount), desc: f.desc || f.category }); log('expense added', 'expense', `${f.category} ${f.amount}`); onClose();
  };
  return (
    <Modal title={t('New expense')} onClose={onClose} foot={<><button className="btn" onClick={onClose}>{t('Cancel')}</button><button className="btn primary" onClick={go}>{t('Save')}</button></>}>
      <div className="form-grid">
        <Field label={t('Date')}><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={t('Category')}><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXPENSE_CATS.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select></Field>
        <Field label={t('Description')} span><input value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></Field>
        <Field label={t('Amount')}><input type="number" min="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
      </div>
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}

export default function Accounts() {
  const d = useData(); const { t, date, money } = useT(); const T = today();
  const bill = can('billing.view'), rep = can('reports.view'), edit = can('billing.edit');
  const tabs = [bill && ['invoices', 'Invoices'], bill && ['installments', 'Installments'], rep && ['expenses', 'Expenses'], rep && ['profit', 'Profit report'], bill && ['treasury', 'Treasury']].filter(Boolean);
  const [tab, setTab] = useState(tabs[0][0]); const [inv, setInv] = useState(null); const [exp, setExp] = useState(false); const [flt, setFlt] = useState('all'); const [months, setMonths] = useState(6);
  const allInvs = d.invoices.filter((i) => !i.deleted);
  const invs = allInvs.filter((i) => inBranch(i, d.branch)); const pname = (id) => d.patients.find((p) => p.id === id)?.name || '-';
  const rows = invs.map((i) => ({ i, x: invoiceTotals(i) })).filter((r) => flt === 'all' || r.x.status === flt).sort((a, b) => b.i.date.localeCompare(a.i.date) || b.i.no.localeCompare(a.i.no)).slice(0, 60);
  const insts = invs.flatMap((i) => (i.plan ? i.plan.installments.map((x) => ({ ...x, inv: i })) : [])).filter((x) => !x.paidAt).sort((a, b) => a.due.localeCompare(b.due));
  const exps = d.expenses.filter((e) => !e.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const fin = monthlyFinance(d, months); const sum = (k) => fin.reduce((s, m) => s + m[k], 0);
  const cats = Object.entries(exps.filter((e) => fin.some((m) => m.k === monthKey(e.date))).reduce((m, e) => ({ ...m, [e.category]: (m[e.category] || 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  const byMethod = invs.flatMap((i) => i.payments).filter((p) => fin.some((m) => m.k === monthKey(p.date))).reduce((m, p) => ({ ...m, [p.method]: (m[p.method] || 0) + p.amount }), {});
  const MN = { cash: 'Cash', card: 'Card', wallet: 'Wallet' };
  return (
    <>
      <div className="topbar"><div><h1>{t('Accounts')}</h1><p className="muted">{t('Invoices, installments, expenses and profit.')}</p></div>
        <div className="row-gap">{tab === 'invoices' && edit && <button className="btn primary" onClick={() => setInv('new')}><Icon name="plus" size={16} /> {t('New invoice')}</button>}
          {tab === 'expenses' && edit && <button className="btn primary" onClick={() => setExp(true)}><Icon name="plus" size={16} /> {t('New expense')}</button>}</div></div>
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(l)}</button>)}</div>

      {tab === 'invoices' && (
        <section className="card">
          <div className="chips">{['all', 'unpaid', 'partial', 'paid'].map((s) => <button key={s} className={`chip ${flt === s ? 'on' : ''}`} onClick={() => setFlt(s)}>{t({ all: 'All', unpaid: 'Unpaid', partial: 'Partly paid', paid: 'Paid' }[s])}</button>)}</div>
          <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Invoice')}</th><th>{t('Patient')}</th><th>{t('Date')}</th><th>{t('Total')}</th><th>{t('Balance due')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{rows.map(({ i, x }) => <tr key={i.id} onClick={() => setInv(i.id)}><td className="mono">{i.no}</td><td>{pname(i.patientId)}</td><td>{date(i.date)}</td><td>{money(x.total)}</td><td>{money(x.due)}</td><td><Badge status={x.status} />{i.plan && <span className="tag">{t('Installments')}</span>}</td></tr>)}</tbody></table></div>
        </section>
      )}
      {tab === 'invoices' && (d.settings?.branches || []).length > 0 && (
        <section className="card"><div className="card-h"><h2>{t('Branch totals')}</h2></div>
          <p className="muted">{t('These figures are for every branch, whatever the switcher is set to.')}</p>
          <div className="scroll-x"><table className="tbl"><thead><tr><th>{t('Branch')}</th><th className="num">{t('Invoices')}</th><th className="num">{t('Total')}</th><th className="num">{t('Collected')}</th><th className="num">{t('Balance due')}</th></tr></thead><tbody>
            {[...(d.settings?.branches || []).map((b) => ({ id: b.id, name: b.name })), { id: '', name: t('No branch') }].map((b) => {
              const list = allInvs.filter((i) => (i.branchId || '') === b.id);
              const tt = list.reduce((a, i) => { const x = invoiceTotals(i); return { total: a.total + x.total, paid: a.paid + x.paid, due: a.due + x.due }; }, { total: 0, paid: 0, due: 0 });
              return <tr key={b.id || 'none'}><td>{b.name}</td><td className="num">{list.length}</td><td className="num">{money(tt.total)}</td><td className="num">{money(tt.paid)}</td><td className="num">{money(tt.due)}</td></tr>;
            })}
          </tbody></table></div>
        </section>
      )}
      {tab === 'installments' && (
        <section className="card">
          {insts.length === 0 ? <Empty>{t('No open installments.')}</Empty> : (
            <div className="scroll-x"><table className="tbl hover"><thead><tr><th>{t('Due date')}</th><th>{t('Patient')}</th><th>{t('Invoice')}</th><th>{t('Amount')}</th><th>{t('Status')}</th></tr></thead>
              <tbody>{insts.slice(0, 60).map((x) => <tr key={x.id} onClick={() => setInv(x.inv.id)}><td>{date(x.due)}</td><td>{pname(x.inv.patientId)}</td><td className="mono">{x.inv.no}</td><td>{money(x.amount)}</td><td><Badge status={x.due < T ? 'overdue' : 'due'} /></td></tr>)}</tbody></table></div>
          )}
        </section>
      )}
      {tab === 'treasury' && bill && <Treasury />}
      {tab === 'expenses' && (
        <section className="card">
          <div className="card-h"><h2>{t('Expenses')}</h2><button className="btn sm" onClick={() => downloadCSV('expenses.csv', [['Date', 'Category', 'Description', 'Amount'], ...exps.map((e) => [e.date, e.category, e.desc, e.amount])])}>CSV</button></div>
          <div className="scroll-x"><table className="tbl"><thead><tr><th>{t('Date')}</th><th>{t('Category')}</th><th>{t('Description')}</th><th>{t('Amount')}</th><th /></tr></thead>
            <tbody>{exps.slice(0, 50).map((e) => <tr key={e.id}><td>{date(e.date)}</td><td><span className="tag">{t(e.category)}</span></td><td>{e.desc}</td><td>{money(e.amount)}</td><td>{edit && <button className="x" title={t('Move to recycle bin')} onClick={() => softDelete('expenses', e, `${e.category} ${e.amount}`)}><Icon name="trash" size={14} /></button>}</td></tr>)}</tbody></table></div>
        </section>
      )}
      {tab === 'profit' && (
        <>
          <div className="chips">{[3, 6, 12].map((n) => <button key={n} className={`chip ${months === n ? 'on' : ''}`} onClick={() => setMonths(n)}>{n} {t('months')}</button>)}
            <button className="chip" onClick={() => downloadCSV('profit-report.csv', [['Month', 'Income', 'Expenses', 'Net profit'], ...fin.map((m) => [m.k, m.income, m.expenses, m.profit])])}>CSV</button></div>
          <div className="stats">
            <div className="stat"><span className="k">{t('Income')}</span><b>{money(sum('income'))}</b></div>
            <div className="stat"><span className="k">{t('Expenses')}</span><b>{money(sum('expenses'))}</b></div>
            <div className="stat"><span className="k">{t('Net profit')}</span><b className={sum('profit') < 0 ? 'neg' : 'pos'}>{money(sum('profit'))}</b></div>
            <div className="stat"><span className="k">{t('Margin')}</span><b>{sum('income') ? Math.round((sum('profit') / sum('income')) * 100) : 0}%</b></div>
          </div>
          <div className="grid2">
            <section className="card"><div className="card-h"><h2>{t('Income, expenses and profit by month')}</h2></div>
              <Bars data={fin} series={[{ key: 'income', color: '#0e7c7b' }, { key: 'expenses', color: '#e9b949' }, { key: 'profit', color: '#2b6cb0' }]} fmt={(v) => (v >= 1000 ? Math.round(v / 1000) + 'k' : v)} />
              <div className="legend"><i style={{ background: '#0e7c7b' }} /> {t('Income')} <i style={{ background: '#e9b949' }} /> {t('Expenses')} <i style={{ background: '#2b6cb0' }} /> {t('Net profit')}</div>
            </section>
            <div className="stack">
              <section className="card"><div className="card-h"><h2>{t('Where the money went')}</h2></div>
                {cats.map(([c, v]) => <div className="bar-row" key={c}><span>{t(c)}</span><div className="bar"><i style={{ width: `${(v / cats[0][1]) * 100}%` }} /></div><b>{money(v)}</b></div>)}</section>
              <section className="card"><div className="card-h"><h2>{t('Payments by method')}</h2></div>
                {Object.entries(byMethod).map(([m, v]) => <div className="bar-row" key={m}><span>{t(MN[m])}</span><div className="bar alt"><i style={{ width: `${(v / Math.max(...Object.values(byMethod))) * 100}%` }} /></div><b>{money(v)}</b></div>)}</section>
            </div>
          </div>
        </>
      )}
      {inv && <InvoiceModal invoiceId={inv === 'new' ? null : inv} onClose={() => setInv(null)} />}
      {exp && <ExpenseForm onClose={() => setExp(false)} />}
    </>
  );
}
