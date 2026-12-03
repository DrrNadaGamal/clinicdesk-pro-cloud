import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moneyIn, moneyOut, openingFor, closingOf, dayBook, dayRange, addDays } from '../src/treasury.js';

const invoices = [
  { id: 'i1', payments: [{ date: '2026-12-01', amount: 500, method: 'cash' }, { date: '2026-12-01', amount: 200, method: 'card' }] },
  { id: 'i2', payments: [{ date: '2026-11-30', amount: 300, method: 'cash' }] },
];
const expenses = [{ id: 'e1', date: '2026-12-01', amount: 120 }, { id: 'e2', date: '2026-11-30', amount: 50 }];

test('money in splits cash from card and wallet', () => {
  const m = moneyIn(invoices, '2026-12-01');
  assert.equal(m.cash, 500); assert.equal(m.card, 200); assert.equal(m.total, 700);
});

test('money out counts that day only', () => {
  assert.equal(moneyOut(expenses, '2026-12-01'), 120);
  assert.equal(moneyOut(expenses, '2026-12-02'), 0);
});

test('a typed opening balance wins', () => {
  const state = { invoices, expenses, treasury: [{ id: 't', date: '2026-12-01', opening: 1000 }] };
  assert.equal(openingFor(state, '2026-12-01'), 1000);
});

test('without one, the day starts where the day before closed', () => {
  const state = { invoices, expenses, treasury: [{ id: 't', date: '2026-11-30', opening: 400 }] };
  assert.equal(closingOf(state, '2026-11-30'), 650);
  assert.equal(openingFor(state, '2026-12-01'), 650);
  const book = dayBook(state, '2026-12-01');
  assert.equal(book.opening, 650);
  assert.equal(book.cashIn, 500);
  assert.equal(book.out, 120);
  assert.equal(book.closing, 1030);
});

test('with nothing recorded the drawer starts at zero', () => {
  const book = dayBook({ invoices, expenses, treasury: [] }, '2026-12-01');
  assert.equal(book.opening, 0);
  assert.equal(book.closing, 380);
});

test('the range walks back from the chosen day', () => {
  const state = { invoices, expenses, treasury: [] };
  const r = dayRange(state, '2026-12-01', 3);
  assert.deepEqual(r.map((b) => b.date), ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.equal(addDays('2026-12-01', -1), '2026-11-30');
});
