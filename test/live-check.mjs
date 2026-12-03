import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w, h) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 140))); await p.setViewport({ width: w, height: h }); return p; };
const URL = 'https://clinicdesk-pro.vercel.app/#/';

const P = await mk(393, 850);
await P.goto(URL, { waitUntil: 'domcontentloaded' }); await sleep(4000);
console.log('VERSION FOOT:', await P.evaluate(() => document.querySelector('.foot')?.innerText.replace(/\n/g, ' | ') || 'none (login screen)'));
console.log('LOGIN TEXT:', await P.evaluate(() => document.body.innerText.slice(0, 90).replace(/\n+/g, ' / ')));
await P.screenshot({ path: '/downloads/live-login-393-en.png' });
await P.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /NG|ندى|Nada/.test(x.textContent))?.click(); }); await sleep(3000);
console.log('AFTER LOGIN:', await P.evaluate(() => document.querySelector('h1')?.innerText));
await P.screenshot({ path: '/downloads/live-dash-393-en.png' });
// Arabic
await P.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(2000);
console.log('AR H1:', await P.evaluate(() => document.querySelector('h1')?.innerText));
console.log('AR LATIN:', JSON.stringify(await P.evaluate(() => [...new Set((document.querySelector('.main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z-]{3,}$/.test(w)))])));
await P.screenshot({ path: '/downloads/live-dash-393-ar.png' });
// new screens on the live site
for (const [hash, name] of [['/claims', 'claims'], ['/hr', 'hr']]) {
  await P.evaluate((h) => { location.hash = h; }, hash); await sleep(2000);
  console.log('LIVE', name.toUpperCase(), 'H1:', await P.evaluate(() => document.querySelector('h1')?.innerText || 'NONE'));
  await P.screenshot({ path: `/downloads/live-${name}-393-ar.png` });
}

const D = await mk(1366, 900);
await D.goto(URL, { waitUntil: 'domcontentloaded' }); await sleep(3500);
await D.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(2500);
console.log('DESKTOP FOOT:', await D.evaluate(() => document.querySelector('.foot')?.innerText.replace(/\n/g, ' | ')));
await D.screenshot({ path: '/downloads/live-dash-1366-en.png' });
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 6) : 'none');
await br.close();
