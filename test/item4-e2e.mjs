import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = process.argv[2] || 'http://localhost:4173/';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const p = await (await br.createBrowserContext()).newPage();
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 140)));
await p.setViewport({ width: 1180, height: 900 });
const click = (re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('button,a')].find((x) => r.test(x.textContent)); if (b) { b.click(); return true; } return false; }, re.source);
await p.goto(base + '#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(1800);
console.log('COUNTERS:', await p.evaluate(() => document.querySelector('[data-testid=day-counters]')?.innerText.replace(/\n/g, ' | ')));
console.log('TODAY CARD:', await p.evaluate(() => document.querySelectorAll('.stats')[1]?.innerText.replace(/\n/g, ' | ').slice(0, 120)));
await p.screenshot({ path: '/downloads/counters-1366-en.png' });
await click(/العربية/); await sleep(1500);
await p.screenshot({ path: '/downloads/counters-1366-ar.png' });
console.log('AR COUNTERS:', await p.evaluate(() => document.querySelector('[data-testid=day-counters]')?.innerText.replace(/\n/g, ' | ')));
await click(/English/); await sleep(1000);
// patient with a visit that has medicines
await p.evaluate(() => { location.hash = '/patients'; }); await sleep(1500);
await p.evaluate(() => { document.querySelector('table tbody tr a, .tbl tbody tr')?.click(); }); await sleep(2000);
let found = false;
for (let i = 0; i < 12 && !found; i += 1) {
  const n = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^\s*Prescription\s*$/.test(b.textContent)).length);
  if (n) { found = true; break; }
  await p.evaluate((i) => { location.hash = '/patients'; }, i); await sleep(900);
  await p.evaluate((i) => { const rows = document.querySelectorAll('.tbl tbody tr'); rows[i + 1]?.click(); }, i); await sleep(1800);
}
console.log('HAS RX BUTTON:', found, await p.evaluate(() => location.hash));
await click(/^\s*Prescription\s*$/); await sleep(1000);
await click(/Issue and keep a copy/); await sleep(1500);
console.log('CHIP:', await p.evaluate(() => (document.body.innerText.match(/Prescription copy kept[^\n]*/) || ['none'])[0]));
await p.evaluate(() => { [...document.querySelectorAll('.tl-body')].find((x) => /Prescription copy kept/.test(x.innerText))?.scrollIntoView({ block: 'center' }); }); await sleep(400);
await p.screenshot({ path: '/downloads/rx-kept-timeline-en.png' });
await click(/^\s*Prescription\s*$/); await sleep(1000);
console.log('MODAL NOTE:', await p.evaluate(() => (document.body.innerText.match(/Copy kept with this visit[^\n]*/) || ['none'])[0]));
await p.screenshot({ path: '/downloads/rx-kept-modal-en.png' });
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 4) : 'none');
await br.close();
