import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4173';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(500); };
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3000);
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Nada Gamal')); e && e.click(); }); await sleep(600);
await go('/patients/p6'); await sleep(500);
await p.evaluate(() => { const e = [...document.querySelectorAll('.tabs button')].find((x) => x.textContent.trim() === 'Vascular & cath'); e && e.click(); }); await sleep(500);
await p.screenshot({ path: '/tmp/vasc-en.png' });
// select a vessel
await p.evaluate(() => { const e = [...document.querySelectorAll('g[role="button"]')].find((x) => x.getAttribute('aria-label') === 'Femoral (left)'); e && e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await sleep(300);
await p.screenshot({ path: '/tmp/vasc-en-sel.png' });
// procedure form
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('New procedure')); e && e.click(); }); await sleep(400);
await p.screenshot({ path: '/tmp/vasc-form-en.png' });
await p.keyboard.press('Escape'); await sleep(300);
// trends for the same patient (ABI)
await p.evaluate(() => { const e = [...document.querySelectorAll('.tabs button')].find((x) => x.textContent.trim() === 'Trends'); e && e.click(); }); await sleep(500);
await p.screenshot({ path: '/tmp/vasc-trends-en.png' });
// Arabic
await go('/'); await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); e && e.click(); }); await sleep(500);
await go('/patients/p6'); await sleep(500);
await p.evaluate(() => { const e = [...document.querySelectorAll('.tabs button')].find((x) => x.textContent.trim() === 'الأوعية والقسطرة'); e && e.click(); }); await sleep(500);
await p.evaluate(() => { const e = [...document.querySelectorAll('g[role="button"]')].find((x) => x.getAttribute('aria-label') === 'Iliac (right)'); e && e.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await sleep(300);
await p.screenshot({ path: '/tmp/vasc-ar.png' });
// mobile
await p.setViewport({ width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 });
await go('/patients/p6'); await sleep(500);
await p.evaluate(() => { const e = [...document.querySelectorAll('.tabs button')].find((x) => x.textContent.trim() === 'الأوعية والقسطرة'); e && e.click(); }); await sleep(500);
await p.screenshot({ path: '/tmp/vasc-mobile.png' });
console.log('ERRORS', JSON.stringify(errs));
await br.close();
