import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w = 1366, h = 900) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text())); await p.setViewport({ width: w, height: h }); return p; };
const clickText = (p, re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('button,a')].find((x) => r.test(x.textContent)); if (b) { b.click(); return true; } return false; }, re.source);

const A = await mk();
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await A.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
await A.evaluate(() => { location.hash = '/hr'; }); await sleep(1800);
console.log('H1:', await A.evaluate(() => document.querySelector('h1')?.innerText));

// staff record
await clickText(A, /New staff record/); await sleep(1200);
const inputs = await A.$$('.modal input');
await inputs[0].click({ clickCount: 3 }); await A.keyboard.type('Hoda Kamal');
await inputs[1].click({ clickCount: 3 }); await A.keyboard.type('0100 555 7788');
await inputs[3].click({ clickCount: 3 }); await A.keyboard.type('9000');
await clickText(A, /^Save$/); await sleep(1500);
console.log('STAFF ROW:', await A.evaluate(() => document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | ') || 'NONE'));
await A.screenshot({ path: '/downloads/hr-1366-en.png' });

// leave request, then approve
await clickText(A, /^Leave$/); await sleep(1000);
await clickText(A, /New leave request/); await sleep(1200);
await A.evaluate(() => {
  const ds = [...document.querySelectorAll('.modal input[type=date]')];
  const set = (el, v) => { const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  set(ds[0], '2026-12-02'); set(ds[1], '2026-12-04');
});
await A.evaluate(() => { const s = [...document.querySelectorAll('.modal select')].find((x) => /Unpaid|Sick|Annual/.test(x.textContent)); if (s) { s.value = 'unpaid'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
await clickText(A, /^Save$/); await sleep(1500);
console.log('LEAVE ROW:', await A.evaluate(() => document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | ') || 'NONE'));
await clickText(A, /^Approve$/); await sleep(1500);
console.log('AFTER APPROVE:', await A.evaluate(() => ({ tiles: document.querySelector('.stats')?.innerText.replace(/\n/g, ' | '), row: document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | ') })));
await A.screenshot({ path: '/downloads/hr-leave-1366-en.png' });

// pay sheet
await clickText(A, /^Monthly pay$/); await sleep(1500);
console.log('PAY:', await A.evaluate(() => document.querySelector('.tbl')?.innerText.replace(/\n/g, ' | ')));
await A.screenshot({ path: '/downloads/hr-pay-1366-en.png' });

// Arabic
await clickText(A, /العربية|Arabic/); await sleep(1500);
await A.screenshot({ path: '/downloads/hr-1366-ar.png' });
const latin = await A.evaluate(() => [...new Set((document.querySelector('.main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z&.,%-]{2,}$/.test(w)))]);
console.log('LATIN ON AR PAY:', JSON.stringify(latin));

// phone
const B = await A.browserContext().newPage(); await B.setViewport({ width: 393, height: 850 });
B.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await B.goto('http://localhost:4173/#/hr', { waitUntil: 'domcontentloaded' }); await sleep(2500);
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /NG|ندى/.test(x.textContent))?.click(); }); await sleep(2000);
await B.evaluate(() => { location.hash = '/hr'; }); await sleep(1500);
console.log('393 AR H1:', await B.evaluate(() => document.querySelector('h1')?.innerText));
await B.screenshot({ path: '/downloads/hr-393-ar.png' });
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /English/.test(x.textContent))?.click(); }); await sleep(1500);
await B.screenshot({ path: '/downloads/hr-393-en.png' });
console.log('ERRORS:', errs.length ? errs.slice(0, 5) : 'none');
await br.close();
