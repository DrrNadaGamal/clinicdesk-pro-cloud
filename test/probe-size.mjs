import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage();
await p.setViewport({ width: 1366, height: 900 });
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
const sizes = await p.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('clinicdesk-pro');
  r.onsuccess = () => { const db = r.result; const names = [...db.objectStoreNames]; const t = db.transaction(names, 'readonly'); const out = {}; let left = names.length;
    for (const n of names) { const q = t.objectStore(n).getAll(); q.onsuccess = () => { out[n] = [q.result.length, JSON.stringify(q.result).length]; if (--left === 0) res(out); }; } };
}));
console.log(JSON.stringify(sizes));
await br.close();
