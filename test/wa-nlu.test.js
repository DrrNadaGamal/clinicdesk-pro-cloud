import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseDay, resolveDay, parseTime, parsePhone, detectIntent, matchDoctor, matchService, parseName, nearestSlot } from '../src/waNlu.js';

test('normalises Arabic digits, hamza and teh marbuta', () => {
  assert.equal(normalize('فيه ميعاد ٦:٣٠؟'), 'فيه ميعاد 6:30');
  assert.equal(normalize('أحمد'), 'احمد');
});

test('reads the day the patient means', () => {
  assert.equal(resolveDay(parseDay('بكرة'), '2026-11-29'), '2026-11-30');
  assert.equal(resolveDay(parseDay('النهاردة'), '2026-11-29'), '2026-11-29');
  assert.equal(resolveDay(parseDay('بعد بكرة'), '2026-11-29'), '2026-12-01');
  assert.equal(resolveDay(parseDay('يوم الأحد'), '2026-11-29'), '2026-12-06'); // Sunday said on a Sunday is the next one
  assert.equal(resolveDay(parseDay('tomorrow'), '2026-11-29'), '2026-11-30');
  assert.equal(parseDay('29/12').date, `2026-12-29`);
});

test('reads a time in Arabic or English', () => {
  assert.equal(parseTime('٦:٣٠'), '06:30');
  assert.equal(parseTime('6:30'), '06:30');
  assert.equal(parseTime('الساعة 6 ونص'), '06:30');
  assert.equal(parseTime('5 العصر'), '17:00');
  assert.equal(parseTime('7 بالليل'), '19:00');
  assert.equal(parseTime('مفيش وقت'), null);
});

test('reads an Egyptian phone number and rejects junk', () => {
  assert.equal(parsePhone('01000001111'), '01000001111');
  assert.equal(parsePhone('+20 100 000 1111'), '01000001111');
  assert.equal(parsePhone('0100 000 1111'), '01000001111');
  assert.equal(parsePhone('بكرة'), null);
  assert.equal(parsePhone('123'), null);
});

test('detects what the patient wants', () => {
  assert.equal(detectIntent('عايز أحجز ميعاد'), 'book');
  assert.equal(detectIntent('مش هقدر أجي، ألغي'), 'cancel');
  assert.equal(detectIntent('أأجل الميعاد لبكرة'), 'reschedule');
  assert.equal(detectIntent('الكشف بكام؟'), 'price');
  assert.equal(detectIntent('شكرا'), 'thanks');
});

test('finds the doctor by name or specialty', () => {
  const docs = [
    { id: 'd1', name: 'Dr. Salma Hassan', nameAr: 'د. سلمى حسن', specialty: 'Pediatrics', specialtyAr: 'طب الأطفال' },
    { id: 'd2', name: 'Dr. Omar Farouk', nameAr: 'د. عمر فاروق', specialty: 'Dentistry', specialtyAr: 'طب الأسنان' },
  ];
  assert.equal(matchDoctor('عايز دكتورة سلمى', docs)?.id, 'd1');
  assert.equal(matchDoctor('محتاج دكتور أسنان', docs)?.id, 'd2');
  assert.equal(matchDoctor('Salma', docs)?.id, 'd1');
  assert.equal(matchDoctor('مفيش', docs), null);
});

test('finds the service and reads a name', () => {
  assert.equal(matchService('عايز حشو', ['consult', 'fill', 'rct']), 'fill');
  assert.equal(parseName('اسمي أحمد محمود'), 'أحمد محمود');
  assert.equal(parseName('Sara Kamel'), 'Sara Kamel');
  assert.equal(parseName('بكرة'), null);
});

test('picks the free time nearest to what was asked', () => {
  assert.equal(nearestSlot('18:30', ['18:00', '18:20', '18:40']), '18:40');
  assert.equal(nearestSlot('18:20', ['18:00', '18:20']), '18:20');
  assert.equal(nearestSlot('09:00', ['15:00', '16:00']), null);
});
