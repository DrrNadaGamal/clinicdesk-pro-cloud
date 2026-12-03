import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
// seed a payer straight into settings so we test the invoice flow
await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('clinicdesk-pro'); r.onsuccess = () => { const tx = r.result.transaction('settings', 'readwrite'); const os = tx.objectStore('settings'); const g = os.get('main'); g.onsuccess = () => { const s = g.result; s.payers = [{ id: 'pay1', name: 'Misr Insurance', coverage: 80, note: '' }]; os.put(s); }; tx.oncomplete = res; }; }));
await p.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await p.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1800);
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim()).slice(0, 20));
console.log('BUTTONS ON PATIENT FILE:', btns);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /New invoice/.test(x.textContent))?.click(); }); await sleep(1500);
console.log('MODAL OPEN:', await p.evaluate(() => !!document.querySelector('.modal')));
console.log('SELECTS:', await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.textContent.slice(0, 60))));
console.log('MODAL TEXT:', await p.evaluate(() => document.querySelector('.modal')?.innerText.replace(/\n+/g, ' / ').slice(0, 300)));
await br.close();
