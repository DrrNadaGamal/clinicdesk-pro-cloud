import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w, h) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 160))); await p.setViewport({ width: w, height: h }); return p; };

const routes = ['/', '/patients', '/appointments', '/charges', '/accounts', '/claims', '/lab', '/pharmacy', '/staff', '/hr', '/team', '/settings', '/cloud', '/log', '/trash'];

const A = await mk(1366, 900);
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await A.screenshot({ path: '/downloads/audit-login-1366.png' });
await A.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(2000);
for (const r of routes) {
  await A.evaluate((h) => { location.hash = h; }, r); await sleep(900);
  const state = await A.evaluate(() => ({ h1: document.querySelector('h1')?.innerText || 'NONE', body: document.body.innerText.length }));
  if (state.h1 === 'NONE' || state.body < 200) console.log('EMPTY ROUTE', r, JSON.stringify(state));
}
await A.evaluate(() => { location.hash = '/'; }); await sleep(1200);
await A.screenshot({ path: '/downloads/audit-dash-1366-en.png' });

// Arabic sweep across the same routes
await A.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(1500);
const leaks = {};
for (const r of routes) {
  await A.evaluate((h) => { location.hash = h; }, r); await sleep(800);
  const latin = await A.evaluate(() => [...new Set((document.querySelector('.main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z-]{3,}$/.test(w)))]);
  if (latin.length) leaks[r] = latin.slice(0, 8);
}
console.log('AR LATIN BY ROUTE:', JSON.stringify(leaks));
await A.evaluate(() => { location.hash = '/'; }); await sleep(1200);
await A.screenshot({ path: '/downloads/audit-dash-1366-ar.png' });

// phone, cold
const B = await mk(393, 850);
await B.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await B.screenshot({ path: '/downloads/audit-login-393.png' });
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /NG|ندى/.test(x.textContent))?.click(); }); await sleep(2000);
await B.screenshot({ path: '/downloads/audit-dash-393-ar.png' });
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /English/.test(x.textContent))?.click(); }); await sleep(1500);
await B.screenshot({ path: '/downloads/audit-dash-393-en.png' });
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 8) : 'none');
await br.close();
