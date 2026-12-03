import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 140)));
await p.setViewport({ width: 1180, height: 900 });
const clickText = (re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('button,a')].find((x) => r.test(x.textContent)); if (b) { b.click(); return true; } return false; }, re.source);

await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(1500);
await p.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await p.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1500);
await clickText(/^Packages$/); await sleep(1200);
console.log('TAB OPEN:', await p.evaluate(() => document.querySelector('.card-h h2')?.innerText));

await clickText(/New package/); await sleep(1200);
await p.evaluate(() => {
  const sel = document.querySelector('.modal select');
  if (sel) { sel.value = 'physio10'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
});
await sleep(400);
await p.evaluate(() => {
  const ins = [...document.querySelectorAll('.modal input')];
  const set = (el, v) => { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const price = ins.filter((i) => i.type === 'number')[1];
  if (price) set(price, '3000');
});
await sleep(300);
await clickText(/^Save$/); await sleep(1500);
console.log('AFTER ADD:', await p.evaluate(() => document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | ')));
console.log('TILES:', await p.evaluate(() => document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ')));
await p.evaluate(() => { document.querySelector('.stats')?.scrollIntoView({ block: 'start' }); }); await sleep(600);
await p.screenshot({ path: '/downloads/packages-1366-en.png' });

await clickText(/Use a session/); await sleep(1500);
console.log('AFTER USE:', await p.evaluate(() => ({ row: document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | '), tiles: document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ') })));
await p.evaluate(() => { document.querySelector('.stats')?.scrollIntoView({ block: 'start' }); }); await sleep(600);
await p.screenshot({ path: '/downloads/packages-1366-used.png' });

await clickText(/Bill it/); await sleep(1500);
console.log('INVOICE:', await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('clinicdesk-pro'); r.onsuccess = () => { const g = r.result.transaction('invoices', 'readonly').objectStore('invoices').getAll(); g.onsuccess = () => res((g.result || []).filter((i) => i.packageId).map((i) => `${i.no} ${i.items[0].desc} ${i.items[0].price}`)); }; })));

await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(1800);
await p.evaluate(() => { document.querySelector('.stats')?.scrollIntoView({ block: 'start' }); }); await sleep(600);
await p.screenshot({ path: '/downloads/packages-1366-ar.png' });
console.log('AR LATIN:', JSON.stringify(await p.evaluate(() => [...new Set((document.querySelector('.main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z-]{3,}$/.test(w)))])));
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 4) : 'none');
await br.close();
