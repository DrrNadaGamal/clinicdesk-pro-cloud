// The cash drawer: what was in it at the start of the day, what came in, what went out, what is left.
// Card and wallet money is shown apart from cash, because it never sits in the drawer.
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export const addDays = (date, n) => {
  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const paidOn = (invoice, date) => (invoice.payments || []).filter((p) => p.date === date && !p.void);

export function moneyIn(invoices, date) {
  const acc = { cash: 0, card: 0, wallet: 0, other: 0 };
  (invoices || []).forEach((inv) => paidOn(inv, date).forEach((p) => {
    const k = p.method === 'cash' || p.method === 'card' || p.method === 'wallet' ? p.method : 'other';
    acc[k] = round2(acc[k] + (Number(p.amount) || 0));
  }));
  return { ...acc, total: round2(acc.cash + acc.card + acc.wallet + acc.other) };
}

export function moneyOut(expenses, date) {
  return round2((expenses || []).filter((e) => !e.deleted && e.date === date).reduce((s, e) => s + (Number(e.amount) || 0), 0));
}

// Opening balance for a day: the one typed in for that day, else the closing of the day before.
export function openingFor(state, date, depth = 0) {
  const rec = (state.treasury || []).find((t) => t.date === date);
  if (rec && rec.opening !== undefined && rec.opening !== null && rec.opening !== '') return round2(rec.opening);
  if (depth > 400) return 0;
  // With no opening balance recorded at all there is nothing to carry: the drawer starts at zero.
  if (!(state.treasury || []).some((t) => t.date < date)) return 0;
  return closingOf(state, addDays(date, -1), depth + 1);
}

export function closingOf(state, date, depth = 0) {
  const opening = openingFor(state, date, depth);
  return round2(opening + moneyIn(state.invoices, date).cash - moneyOut(state.expenses, date));
}

export function dayBook(state, date) {
  const opening = openingFor(state, date);
  const inn = moneyIn(state.invoices, date);
  const out = moneyOut(state.expenses, date);
  return {
    date, opening,
    cashIn: inn.cash, cardIn: round2(inn.card + inn.wallet + inn.other),
    out,
    closing: round2(opening + inn.cash - out),
    typed: (state.treasury || []).some((t) => t.date === date),
  };
}

export function dayRange(state, endDate, days = 7) {
  const out = [];
  const start = addDays(endDate, -(days - 1));
  let opening = openingFor(state, start);
  for (let i = 0; i < days; i += 1) {
    const date = addDays(start, i);
    const rec = (state.treasury || []).find((t) => t.date === date);
    if (i > 0 && rec && rec.opening !== undefined && rec.opening !== null && rec.opening !== '') opening = round2(rec.opening);
    const inn = moneyIn(state.invoices, date);
    const outSum = moneyOut(state.expenses, date);
    const closing = round2(opening + inn.cash - outSum);
    out.push({ date, opening, cashIn: inn.cash, cardIn: round2(inn.card + inn.wallet + inn.other), out: outSum, closing, typed: !!rec });
    opening = closing;
  }
  return out;
}

export const cashOnly = (book) => round2(book.opening + book.cashIn - book.out);
