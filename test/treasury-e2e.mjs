import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const p = await (await br.createBrowserContext()).newPage();
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 140)));
await p.setViewport({ width: 1180, height: 900 });
const clickText = (re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('button,a')].find((x) => r.test(x.textContent)); if (b) { b.click(); return true; } return false; }, re.source);

await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(1500);
await p.evaluate(() => { location.hash = '/accounts'; }); await sleep(1800);
await clickText(/^Treasury$/); await sleep(1800);
console.log('HEADING:', await p.evaluate(() => document.querySelector('.topbar h2')?.innerText));
console.log('BEFORE:', await p.evaluate(() => document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ')));
console.log('RANGE:', await p.evaluate(() => [...document.querySelectorAll('.card:last-of-type tbody tr')].slice(-3).map((r) => r.innerText.replace(/\n/g, ' ')).join(' || ')));
console.log('RANGE ROWS:', await p.evaluate(() => document.querySelectorAll('.card:last-of-type tbody tr').length));
await p.screenshot({ path: '/downloads/treasury-1366-en.png', fullPage: true });

await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(2000);
await p.screenshot({ path: '/downloads/treasury-1366-ar.png', fullPage: true });
console.log('AR LATIN:', JSON.stringify(await p.evaluate(() => [...new Set((document.querySelector('.main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z-]{3,}$/.test(w)))])));
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /English/.test(x.textContent))?.click(); }); await sleep(1500);

// editing the opening balance must persist after blur
await p.evaluate(() => {
  const el = [...document.querySelectorAll('.card input[type=number]')][0];
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  set.call(el, '5000'); el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); el.blur();
});
await sleep(2000);
console.log('AFTER OPENING:', await p.evaluate(() => document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ')));
await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(1200);
await p.evaluate(() => { location.hash = '/accounts'; }); await sleep(1500);
await clickText(/^Treasury$/); await sleep(1500);
console.log('AFTER RELOAD:', await p.evaluate(() => document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ')));
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 4) : 'none');
await br.close();
