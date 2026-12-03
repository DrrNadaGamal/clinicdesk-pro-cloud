import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 860 });
const errs = [], res = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(500); };
const txt = () => p.evaluate(() => document.body.innerText);
const click = async (t, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t)); if (e) { e.click(); return true; } return false; }, t, sel); if (!ok) errs.push('NOCLICK ' + t); await sleep(400); return ok; };
const ok = (name, c) => res.push((c ? 'PASS ' : 'FAIL ') + name);
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await click('Nada Gamal');
// 1 online booking
await go('/book'); await click('Dr. Omar'); await p.evaluate(() => document.querySelectorAll('.day')[1].click()); await sleep(300);
const slotBefore = await p.evaluate(() => [...document.querySelectorAll('.slot')].map((s) => s.textContent));
await p.evaluate(() => document.querySelectorAll('.slot')[2].click()); await sleep(300);
const chosen = slotBefore[2];
const inputs = await p.$$('.step input'); // name, phone are the last two before lookup inputs
await p.evaluate(() => { const i = [...document.querySelectorAll('.step input')]; const set = (el, v) => { const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); d.set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set(i[0], 'Test Patient One'); set(i[1], '+20 12 3456 7890'); });
await click('Request this appointment'); await sleep(500);
const t1 = await txt(); ok('booking confirmation shows reference', /Request sent/.test(t1));
const ref = await p.evaluate(() => document.querySelector('.ref')?.textContent);
await click('Book another'); await click('Dr. Omar'); await p.evaluate(() => document.querySelectorAll('.day')[1].click()); await sleep(300);
const slotAfter = await p.evaluate(() => [...document.querySelectorAll('.slot')].map((s) => s.textContent));
ok('booked slot no longer offered (double-booking blocked)', slotBefore.includes(chosen) && !slotAfter.includes(chosen));
// lookup
await p.evaluate(() => { const i = [...document.querySelectorAll('.step input')]; const l = i.slice(-2); const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set(l[0], arguments[0]); }, ref).catch(() => {});
// 2 staff confirms
await go('/appointments'); const before = await txt();
await click('Confirm', '.online button'); await sleep(500);
const t2 = await txt(); ok('confirm opens message dialog with ref', t2.includes(ref) || /Confirmation/.test(t2));
const wa = await p.evaluate(() => document.querySelector('a[href^="https://wa.me/"]')?.href); ok('WhatsApp link prefilled', !!wa && wa.includes('text='));
await click('Close'); 
// 3 installments
await go('/accounts'); await click('Installments'); await sleep(300);
const rowsBefore = await p.evaluate(() => document.querySelectorAll('.tbl tbody tr').length);
await p.evaluate(() => document.querySelector('.tbl tbody tr').click()); await sleep(400);
await click('Mark as paid'); await sleep(400); const t3 = await txt(); ok('installment marked paid', /Paid/.test(t3));
await click('Close', '.m-head button, .x'); 
// 4 upload file
await go('/patients/p2'); await click('Photos & X-rays');
const inp = await p.$('input[type=file]'); await inp.uploadFile('/tmp/test-xray.png'); await sleep(1500);
ok('upload adds a thumbnail', (await p.evaluate(() => document.querySelectorAll('.thumb').length)) >= 2);
await p.evaluate(() => document.querySelector('.thumb').click()); await sleep(600);
ok('X-ray viewer opens with controls', (await txt()).includes('Brightness'));
await p.screenshot({ path: 'docs/xray-viewer.png' }); await click('Close', '.m-head button, .x');
// delete -> bin -> restore
await p.evaluate(() => document.querySelector('.thumb .del').click()); await sleep(400);
await go('/trash'); ok('deleted file is in recycle bin', (await txt()).includes('Panoramic') || (await txt()).includes('test-xray') || (await txt()).includes('File'));
await click('Restore'); await sleep(300);
// 5 offline
await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
const sw = await p.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state);
ok('service worker active: ' + sw, sw === 'activated');
const cached = await p.evaluate(async () => (await (await caches.open('clinicdesk-pro-v2')).keys()).length); ok('app cached: ' + cached + ' files', cached >= 4);
await p.setOfflineMode(true); await p.reload({ waitUntil: 'load' }); await sleep(3000);
const off = await txt(); ok('app loads fully offline', /Dashboard/.test(off) && /Offline mode/.test(off));
await go('/accounts'); await click('Expenses'); await click('New expense');
await p.evaluate(() => { const i = document.querySelector('.modal input[type=number]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '777'); i.dispatchEvent(new Event('input', { bubbles: true })); });
await click('Save', '.m-foot button'); await sleep(500);
ok('expense saved while offline', (await txt()).includes('777'));
await p.screenshot({ path: 'docs/offline.png' });
await p.setOfflineMode(false);
// 6 receptionist role
await click('Sign out'); await click('Hana Mostafa'); await go('/patients/p2');
const rt = await txt(); ok('receptionist cannot see dental/X-ray tabs', !/Dental chart/.test(rt) && /Billing/.test(rt));
await go('/accounts'); ok('receptionist has no expenses/profit tabs', !/Profit report/.test(await txt()));
await go('/team'); ok('receptionist blocked from team page', !/Permissions by role/.test(await txt()));
await click('Sign out'); await click('Tarek Salah'); await go('/patients/p2'); const at = await txt(); ok('accountant sees no medical notes', !/Dental chart/.test(at));
console.log(res.join('\n')); console.log('ERRORS', JSON.stringify(errs)); await br.close();
