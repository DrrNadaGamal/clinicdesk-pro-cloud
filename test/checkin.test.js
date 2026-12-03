import test from 'node:test';
import assert from 'node:assert/strict';
import { checkInState, refFromScan, nextQueueNo, aheadOf, checkInLink, messageText } from '../src/util.js';

const T = '2030-01-07';
const appt = (over = {}) => ({ id: 'a1', ref: 'CD-ABC12', date: T, time: '10:00', doctorId: 'd1', status: 'scheduled', ...over });

test('a confirmed booking for today is ready to check in', () => {
  const s = checkInState([appt()], 'CD-ABC12', T);
  assert.equal(s.code, 'ready'); assert.equal(s.appt.id, 'a1');
});

test('reference matching ignores case and surrounding spaces', () => {
  assert.equal(checkInState([appt()], '  cd-abc12 ', T).code, 'ready');
});

test('a reference nobody holds is not found', () => {
  assert.equal(checkInState([appt()], 'CD-ZZZZZ', T).code, 'not_found');
  assert.equal(checkInState([appt()], '', T).code, 'empty');
});

test('a booking for another day is refused, and the day comes back', () => {
  const s = checkInState([appt({ date: '2030-01-09' })], 'CD-ABC12', T);
  assert.equal(s.code, 'other_day'); assert.equal(s.appt.date, '2030-01-09');
});

test('pending, cancelled and finished bookings each report their own state', () => {
  assert.equal(checkInState([appt({ status: 'pending' })], 'CD-ABC12', T).code, 'pending');
  assert.equal(checkInState([appt({ status: 'cancelled' })], 'CD-ABC12', T).code, 'cancelled');
  assert.equal(checkInState([appt({ status: 'declined' })], 'CD-ABC12', T).code, 'cancelled');
  assert.equal(checkInState([appt({ status: 'completed' })], 'CD-ABC12', T).code, 'finished');
  assert.equal(checkInState([appt({ status: 'no_show' })], 'CD-ABC12', T).code, 'finished');
});

test('a checked-in booking is still ready, so the page can show its number', () => {
  const s = checkInState([appt({ status: 'checked_in', queueNo: 4 })], 'CD-ABC12', T);
  assert.equal(s.code, 'ready'); assert.equal(s.appt.queueNo, 4);
});

test('a soft-deleted booking is not found', () => {
  assert.equal(checkInState([appt({ deleted: Date.now() })], 'CD-ABC12', T).code, 'not_found');
});

test('a scan is read from the bare reference, the old CLINICDESK text or the check-in link', () => {
  assert.equal(refFromScan('CD-ABC12'), 'CD-ABC12');
  assert.equal(refFromScan('CLINICDESK:CD-ABC12'), 'CD-ABC12');
  assert.equal(refFromScan('https://clinicdesk-pro.vercel.app/#/checkin?ref=cd-abc12'), 'CD-ABC12');
  assert.equal(refFromScan('https://example.test/#/checkin?ref=CD%2DABC12'), 'CD-ABC12');
});

test('queue numbers count per doctor and per day', () => {
  const list = [
    appt({ id: 'a', doctorId: 'd1', date: T, queueNo: 2 }),
    appt({ id: 'b', doctorId: 'd1', date: T, queueNo: 5 }),
    appt({ id: 'c', doctorId: 'd2', date: T, queueNo: 9 }),
    appt({ id: 'e', doctorId: 'd1', date: '2030-01-08', queueNo: 7 }),
  ];
  assert.equal(nextQueueNo(list, 'd1', T), 6);
  assert.equal(nextQueueNo(list, 'd3', T), 1);
  assert.equal(nextQueueNo([], 'd1', T), 1);
});

test('people ahead counts only the waiting ones before this number', () => {
  const me = appt({ id: 'me', status: 'checked_in', queueNo: 4 });
  const list = [
    me,
    appt({ id: 'x', status: 'checked_in', queueNo: 1 }),
    appt({ id: 'y', status: 'checked_in', queueNo: 3 }),
    appt({ id: 'z', status: 'in_progress', queueNo: 2 }),
    appt({ id: 'w', status: 'checked_in', queueNo: 6 }),
    appt({ id: 'v', status: 'checked_in', queueNo: 2, doctorId: 'd2' }),
  ];
  assert.equal(aheadOf(list, me), 2);
  assert.equal(aheadOf(list, appt({ id: 'q', queueNo: null })), 0);
});

test('the check-in link carries the reference in the URL', () => {
  assert.equal(checkInLink('cd-abc12'), '#/checkin?ref=CD-ABC12');
});

test('confirmation and reminder messages can carry the check-in link', () => {
  const ctx = { patient: 'Mona', doctor: { name: 'Dr Salma', nameAr: 'د. سلمى' }, appt: appt(), clinic: { name: 'Clinic', nameAr: 'العيادة' }, link: 'https://x.test/#/checkin?ref=CD-ABC12' };
  assert.match(messageText('confirm', 'en', ctx), /check in here: https:\/\/x\.test/);
  assert.match(messageText('reminder', 'ar', ctx), /سجّل حضورك من هنا/);
  assert.doesNotMatch(messageText('confirm', 'en', { ...ctx, link: '' }), /check in here/);
});
