import { useState } from 'react';
import { useData, save, can, log } from '../store.js';
import { useT } from '../i18n.jsx';
import { Field, Icon, Empty } from '../ui.jsx';
import { today, uid } from '../util.js';
import { dayBook, dayRange, moneyIn, moneyOut } from '../treasury.js';

// The cash drawer for one day, plus the last two weeks of closings.
export default function Treasury() {
  const d = useData(); const { t, date, money } = useT();
  const edit = can('billing.edit');
  const [day, setDay] = useState(today());
  const state = { invoices: d.invoices.filter((i) => !i.deleted), expenses: d.expenses.filter((e) => !e.deleted), treasury: d.treasury || [] };
  const book = dayBook(state, day);
  const week = dayRange(state, day, 14).reverse();
  const inn = moneyIn(state.invoices, day);
  const setOpening = async (value) => {
    const rec = (d.treasury || []).find((x) => x.date === day);
    await save('treasury', { id: rec?.id || uid('tr'), date: day, opening: Number(value) || 0, updatedAt: Date.now() });
    log('opening balance set', 'treasury', `${day} ${value}`);
  };
  const payments = state.invoices.flatMap((i) => (i.payments || []).filter((p) => p.date === day).map((p) => ({ ...p, no: i.no })));
  const spend = state.expenses.filter((e) => e.date === day);
  return (
    <>
      <div className="topbar"><div><h2 style={{ margin: 0 }}>{t('Treasury')}</h2>
        <p className="muted">{t('Cash in the drawer: opening balance, cash in, cash out, closing. Card and wallet money is shown apart.')}</p></div>
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></div>
      <div className="stats">
        <div className="stat"><span className="k">{t('Opening balance')}</span><b>{money(book.opening)}</b>{!book.typed && <small>{t('carried from the day before')}</small>}</div>
        <div className="stat"><span className="k">{t('Cash in')}</span><b>{money(book.cashIn)}</b><small>{t('card and wallet')}: {money(book.cardIn)}</small></div>
        <div className="stat"><span className="k">{t('Cash out')}</span><b>{money(book.out)}</b></div>
        <div className="stat"><span className="k">{t('Closing balance')}</span><b>{money(book.closing)}</b></div>
      </div>
      {edit && (
        <section className="card">
          <div className="card-h"><h2>{t('Opening balance for this day')}</h2></div>
          <div className="form-grid">
            <Field label={t('Amount in the drawer at the start of the day')}>
              <input type="number" min="0" defaultValue={book.opening} key={`${day}-${book.opening}`} onBlur={(e) => setOpening(e.target.value)} />
            </Field>
          </div>
          <p className="tiny muted">{t('If you leave this empty, the day starts with the closing balance of the day before.')}</p>
        </section>
      )}
      <section className="card">
        <div className="card-h"><h2>{t('Movements')} · {date(day)}</h2></div>
        {!payments.length && !spend.length ? <Empty>{t('No money moved on this day.')}</Empty> : (
          <div className="scroll-x"><table className="tbl">
            <thead><tr><th>{t('What')}</th><th>{t('Method')}</th><th className="num">{t('Amount')}</th></tr></thead>
            <tbody>
              {payments.map((p) => <tr key={p.id}><td>{t('Payment')} · {p.no}</td><td>{t({ cash: 'Cash', card: 'Card', wallet: 'Wallet' }[p.method] || p.method)}</td><td className="num">{money(p.amount)}</td></tr>)}
              {spend.map((e) => <tr key={e.id}><td>{t('Expense')} · {t(e.category)}</td><td>{t('Cash')}</td><td className="num">-{money(e.amount)}</td></tr>)}
            </tbody>
          </table></div>
        )}
      </section>
      <section className="card">
        <div className="card-h"><h2>{t('Last 14 days')}</h2></div>
        <div className="scroll-x"><table className="tbl">
          <thead><tr><th>{t('Day')}</th><th className="num">{t('Opening balance')}</th><th className="num">{t('Cash in')}</th><th className="num">{t('Cash out')}</th><th className="num">{t('Closing balance')}</th></tr></thead>
          <tbody>{week.map((b) => <tr key={b.date}><td>{date(b.date)}</td><td className="num">{money(b.opening)}</td><td className="num">{money(b.cashIn)}</td><td className="num">{money(b.out)}</td><td className="num"><b>{money(b.closing)}</b></td></tr>)}</tbody>
        </table></div>
        <p className="tiny muted">{t('Expenses are counted as cash out. There is no separate bank or card drawer here.')}</p>
      </section>
    </>
  );
}
