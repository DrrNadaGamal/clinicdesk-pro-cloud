import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w = 1366, h = 900) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text())); await p.setViewport({ width: w, height: h }); return p; };

const A = await mk();
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await A.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
await A.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await A.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1500);
const patientName = await A.evaluate(() => document.querySelector('h1')?.innerText || '');
const phone = await A.evaluate(() => { const m = document.body.innerText.match(/\+20[\d\s]{8,}/); return m ? m[0].trim() : ''; });
console.log('PATIENT:', patientName, '| PHONE:', phone);
const made = await A.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Create a portal code/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
await sleep(1500);
const code = await A.evaluate(() => { const m = document.body.innerText.match(/\b\d{6}\b/); return m ? m[0] : ''; });
console.log('CODE ISSUED:', made, code);
await A.screenshot({ path: '/downloads/portal-1366-clinic.png' });

// same browser, so the code the clinic just issued is in the same database (a real clinic has the sync server for this)
const B = await A.browserContext().newPage();
B.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
B.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await B.setViewport({ width: 1366, height: 900 });
await B.goto('http://localhost:4173/#/portal', { waitUntil: 'domcontentloaded' }); await sleep(3000);
const other = await A.evaluate(async () => {
  location.hash = '/patients'; await new Promise((r) => setTimeout(r, 1200));
  const rows = [...document.querySelectorAll('.tbl tbody tr')];
  return rows[1] ? rows[1].innerText.split('\n')[0] : '';
});
const otherPhone = await A.evaluate(async () => {
  const rows = [...document.querySelectorAll('.tbl tbody tr')];
  if (rows[1]) rows[1].click(); await new Promise((r) => setTimeout(r, 1200));
  const m = document.body.innerText.match(/\+20[\d\s]{8,}/); return m ? m[0].trim() : '';
});
console.log('OTHER PATIENT:', other, '| OTHER PHONE:', otherPhone);
const fill = async (p, i, v) => { const els = await p.$$('input'); await els[i].click({ clickCount: 3 }); await p.keyboard.type(v); await sleep(150); };
await fill(B, 0, otherPhone); await fill(B, 1, code);
await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Open my records/.test(x.textContent)); if (b) b.click(); }); await sleep(1500);
console.log('WRONG PHONE RESULT:', await B.evaluate(() => document.querySelector('.err')?.innerText || 'NO ERROR (bad)'));
await B.screenshot({ path: '/downloads/portal-1366-wrong.png' });

const els = await B.$$('input'); await els[0].click({ clickCount: 3 }); await B.keyboard.type(phone);
await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Open my records/.test(x.textContent)); if (b) b.click(); }); await sleep(1800);
console.log('SIGNED IN:', await B.evaluate(() => /Upcoming/.test(document.body.innerText)));
console.log('HEADER:', await B.evaluate(() => document.body.innerText.split('\n').slice(0, 6).join(' | ')));
await B.screenshot({ path: '/downloads/portal-1366-en.png' });
for (const label of ['Prescriptions', 'Lab results', 'Bills']) {
  const ok = await B.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === l); if (b) { b.click(); return true; } return false; }, label);
  await sleep(900);
  console.log('TAB', label, ok, '::', (await B.evaluate(() => document.querySelectorAll('.card')[1]?.innerText.replace(/\n+/g, ' | ') || '')).slice(0, 150));
  if (label === 'Bills') await B.screenshot({ path: '/downloads/portal-1366-bills.png' });
}
console.log('LEAKED:', other ? (await B.evaluate(() => document.body.innerText)).includes(other) : 'n/a');

await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Appointments/.test(x.textContent)); if (b) b.click(); }); await sleep(800);
const before = await B.evaluate(() => [...document.querySelectorAll('.card .tbl tbody tr')].length);
const cancelled = await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Cancel'); if (b) { b.click(); return true; } return false; });
await sleep(1500);
const after = await B.evaluate(() => [...document.querySelectorAll('.card .tbl tbody tr')].length);
console.log('CANCEL:', cancelled, 'rows', before, '->', after, '| note:', await B.evaluate(() => document.querySelector('.ok-s')?.innerText || 'none'));

await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (b) b.click(); }); await sleep(1200);
await B.setViewport({ width: 393, height: 852 }); await sleep(800);
await B.screenshot({ path: '/downloads/portal-393-ar.png', fullPage: true });
console.log('ERRORS:', errs.length ? errs.slice(0, 4).join(' ;; ') : 'none');
await br.close();
