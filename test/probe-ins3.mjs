import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
await p.evaluate(() => { location.hash = '/settings'; }); await sleep(2000);
console.log('H2s:', await p.evaluate(() => [...document.querySelectorAll('section.card h2')].map((x) => x.textContent)));
const added = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Add payer/.test(x.textContent)); if (b) { b.click(); return true; } return false; });
await sleep(600);
console.log('ADD PAYER CLICKED:', added, '| payers rows:', await p.evaluate(() => {
  const sec = [...document.querySelectorAll('section.card')].find((s) => /Insurance payers/.test(s.textContent));
  return sec ? sec.querySelectorAll('tbody tr').length : 'no sec';
}));
await p.evaluate(() => {
  const sec = [...document.querySelectorAll('section.card')].find((s) => /Insurance payers/.test(s.textContent));
  [...sec.querySelectorAll('tbody input')].forEach((el, i) => { el.id = 'pay' + i; });
});
const el = await p.$('#pay0'); console.log('EL:', !!el);
if (el) { await el.click({ clickCount: 3 }); await p.keyboard.type('Misr Insurance'); }
await sleep(500);
console.log('INPUT VALUE:', await p.evaluate(() => document.querySelector('#pay0')?.value));
console.log('CARD TEXT:', await p.evaluate(() => {
  const sec = [...document.querySelectorAll('section.card')].find((s) => /Insurance payers/.test(s.textContent));
  return sec.querySelector('tbody').innerText.slice(0, 80);
}));
await br.close();
