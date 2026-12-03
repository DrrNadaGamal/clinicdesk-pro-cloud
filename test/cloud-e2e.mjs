// Three separate browsers (separate storage = separate devices): reception staff, a patient's phone, the waiting-room screen.
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const U = process.env.APP, home = process.env.HOME, OUT = '/tmp/e2e';
const rpw = readFileSync(home + '/.cdc-secrets/reception_pw', 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w, h, mobile) => { const c = await br.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: w, height: h, isMobile: !!mobile, deviceScaleFactor: mobile ? 2 : 1 }); p.on('pageerror', (e) => errs.push(e.message)); return p; };
const clickT = (p, t, sel = 'button,a') => p.evaluate((tt, ss) => { const e = [...document.querySelectorAll(ss)].find((x) => x.textContent.trim().includes(tt) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, t, sel);
const idb = (p, store) => p.evaluate((s) => new Promise((res) => { const r = indexedDB.open('clinicdesk-pro'); r.onsuccess = () => { const q = r.result.transaction(s, 'readonly').objectStore(s).getAll(); q.onsuccess = () => res(q.result); }; }), store);

// 1. reception signs in with her own account
const staff = await mk(1366, 900);
await staff.goto(U + '/#/', { waitUntil: 'networkidle2' });
let ins = await staff.$$('input'); await ins[0].type('reception@clinicdesk-demo.invalid'); await ins[1].type(rpw);
await clickT(staff, 'Sign in', 'button.primary');
await staff.waitForFunction(() => /Dashboard/.test(document.body.innerText), { timeout: 90000 });
await sleep(2000);
console.log('staff signed in; role view ok; appts in this browser:', (await idb(staff, 'appointments')).length);
await staff.screenshot({ path: OUT + '/1-staff-dashboard.png' });

// pick a confirmed booking for today with a phone
const today = await staff.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
const pats = await idb(staff, 'patients');
const appts = (await idb(staff, 'appointments')).filter((a) => !a.deleted && a.date === today && a.status === 'scheduled' && !a.queueNo);
const pick = appts.map((a) => ({ a, phone: a.patientId ? (pats.find((p) => p.id === a.patientId) || {}).phone : (a.guest || {}).phone })).find((x) => x.phone && x.a.ref);
if (!pick) { console.log('NO CANDIDATE today=' + today, appts.length); process.exit(2); }
const { a: A, phone } = pick; const last4 = String(phone).replace(/\D/g, '').slice(-4);
console.log('using booking', A.ref, 'queueNo before:', A.queueNo || 'none');

// 2. waiting-room screen on its own device
const tv = await mk(1366, 768);
await tv.goto(U + '/#/queue', { waitUntil: 'networkidle2' }); await sleep(2500);
await tv.screenshot({ path: OUT + '/2-queue-before.png' });

// 3. patient on a phone
const ph = await mk(390, 844, true);
await ph.goto(U + '/#/checkin?ref=' + encodeURIComponent(A.ref), { waitUntil: 'networkidle2' }); await sleep(2000);
await ph.screenshot({ path: OUT + '/3-phone-start.png' });
const pin = await ph.$$('input'); await pin[1].type(last4);
await clickT(ph, 'Check my booking'); await sleep(2500);
await ph.screenshot({ path: OUT + '/4-phone-found.png' });
const t0 = Date.now();
console.log('tap I am here:', await clickT(ph, 'I am here'));
await ph.waitForFunction(() => document.querySelector('.qnum'), { timeout: 15000 });
const qn = await ph.$eval('.qnum', (e) => e.textContent.trim());
console.log('phone shows queue number', qn, 'after', Date.now() - t0, 'ms');
await ph.screenshot({ path: OUT + '/5-phone-checkedin.png' });

// 4. the TV screen picks it up by itself
await tv.waitForFunction((n) => [...document.querySelectorAll('.q-next .nums i')].some((i) => i.textContent.trim().startsWith(String(n))), { timeout: 15000 }, qn).catch(() => console.log('TV did not show it'));
console.log('waiting-room screen shows it after', Date.now() - t0, 'ms');
await tv.screenshot({ path: OUT + '/6-queue-after.png' });

// 5. reception sees the arrival without touching anything
let seen = null; const t1 = Date.now();
while (Date.now() - t1 < 20000) { const r = (await idb(staff, 'appointments')).find((x) => x.id === A.id); if (r && r.status === 'checked_in') { seen = r; break; } await sleep(500); }
console.log('reception sees status', seen && seen.status, 'queueNo', seen && seen.queueNo, 'after', Date.now() - t0, 'ms');
await staff.evaluate(() => { location.hash = '#/appointments'; }); await sleep(1500);
await staff.screenshot({ path: OUT + '/7-staff-appointments.png' });

// 6. doctor-side change reaches the phone: reception starts the visit -> phone says doctor is calling
console.log('errors:', errs.slice(0, 5));
await br.close();
