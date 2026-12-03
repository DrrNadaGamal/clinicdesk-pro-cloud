import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await p.setViewport({ width: 393, height: 852 });
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (e) e.click(); }); await sleep(1200);
await p.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await p.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1500);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /زيارة جديدة|New visit/.test(x.textContent)); if (b) b.click(); }); await sleep(1200);
const focused = await p.evaluate(() => {
  const lab = [...document.querySelectorAll('.modal label')].find((l) => /الشكوى|Complaint/.test(l.textContent));
  const el = lab && lab.querySelector('input'); if (el) { el.focus(); el.click(); return true; } return false;
});
await p.keyboard.type('صداع وعطش من أسبوعين'); await sleep(300);
const icd = await p.evaluate(() => { const el = [...document.querySelectorAll('.modal input')].find((x) => (x.placeholder || '').includes('J06.9')); if (el) { el.focus(); return true; } return false; });
if (icd) { await p.keyboard.type('سكري'); await sleep(700); await p.evaluate(() => { const li = document.querySelector('.icd-list li'); if (li) li.click(); }); await sleep(400); }
await p.evaluate(() => { const b = [...document.querySelectorAll('.modal button')].find((x) => /إضافة دواء|Add medicine/.test(x.textContent)); if (b) b.click(); }); await sleep(500);
const rows = await p.$$('.rx-row');
if (rows[0]) { const el = await rows[0].$('input'); await el.click(); await p.keyboard.type('Warfarin 5mg'); }
await p.evaluate(() => { const b = [...document.querySelectorAll('.modal button')].find((x) => /إضافة دواء|Add medicine/.test(x.textContent)); if (b) b.click(); }); await sleep(500);
const rows2 = await p.$$('.rx-row');
if (rows2[1]) { const el = await rows2[1].$('input'); await el.click(); await p.keyboard.type('Ibuprofen 400mg'); }
await sleep(1000);
await p.evaluate(() => { const el = document.querySelector('.alerts'); if (el) el.scrollIntoView({ block: 'center' }); }); await sleep(600);
await p.screenshot({ path: '/downloads/icd-393-ar.png' });
await p.setViewport({ width: 1366, height: 900 }); await sleep(800);
await p.evaluate(() => { const el = document.querySelector('.alerts'); if (el) el.scrollIntoView({ block: 'center' }); }); await sleep(500);
await p.screenshot({ path: '/downloads/icd-1366-ar.png' });
console.log('alerts:', await p.evaluate(() => document.querySelectorAll('.alert').length), 'ERRORS:', errs.join(' ;; ') || 'none');
await br.close();
