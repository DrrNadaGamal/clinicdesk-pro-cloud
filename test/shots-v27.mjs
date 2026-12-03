import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173'; const OUT = process.env.OUT || '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(600); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t) && !x.disabled); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(400); };
const shot = async (n, full) => { await sleep(400); await p.screenshot({ path: `${OUT}/v27-${n}.png`, fullPage: !!full }); };
const txt = (s) => p.evaluate((x) => document.querySelector(x)?.innerText, s);
await p.setViewport({ width: 1366, height: 860 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(600);
await go('/lab'); await shot('lab-desktop', true);
// create an order for a known adult patient
await clickText('New lab order'); await p.type('.search', 'Adam'); await sleep(300);
await p.evaluate(() => document.querySelector('.pick-list li')?.click()); await sleep(300);
await clickText('Hemoglobin'); await clickText('Fasting glucose'); await shot('lab-order-modal');
await clickText('Create order'); await sleep(500);
const n0 = await txt('.stats'); console.log('STATS after order:', n0.replace(/\n/g, ' | '));
// enter results on first "ordered" row via Enter results
await clickText('Ordered', '.chip'); await sleep(300);
await clickText('Enter results'); await sleep(300);
const inputs = await p.$$('.modal input[inputmode=decimal]');
await inputs[0].type('11.0'); await inputs[1].type('130'); await sleep(300); await shot('lab-results-modal');
const flags = await p.evaluate(() => [...document.querySelectorAll('.modal .badge')].map((b) => b.textContent)); console.log('FLAGS', flags);
await clickText('Save results'); await sleep(500);
await clickText('Resulted', '.chip'); await sleep(300); await shot('lab-resulted-desktop', true);
// pharmacy
await go('/pharmacy'); await shot('pharmacy-desktop', true);
const before = await p.evaluate(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Paracetamol 500'))?.children[1].innerText);
await p.evaluate(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Paracetamol 500'))?.querySelector('.btn.primary')?.click()); await sleep(300);
await p.$eval('.modal input[type=number]', (e) => { e.value = ''; });
await p.type('.modal input[type=number]', '200'); await clickText('Dispense', '.m-foot button'); await sleep(300);
console.log('OVERDRAW MSG:', await txt('.modal .err'));
await p.$eval('.modal input[type=number]', (e) => { e.focus(); e.select(); }); await p.keyboard.type('5'); await shot('pharmacy-dispense-modal');
await clickText('Dispense', '.m-foot button'); await sleep(500);
const after = await p.evaluate(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Paracetamol 500'))?.children[1].innerText);
console.log('STOCK', before, '->', after);
// expired dispense button disabled?
console.log('EXPIRED DISABLED:', await p.evaluate(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Antiseptic'))?.querySelector('.btn.primary')?.disabled));
// phone
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/lab'); await sleep(500); await shot('lab-mobile');
await go('/pharmacy'); await sleep(500); await shot('pharmacy-mobile');
// arabic desktop
await p.setViewport({ width: 1366, height: 860 });
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/lab'); await shot('lab-ar'); await go('/pharmacy'); await shot('pharmacy-ar');
console.log('ERRS', JSON.stringify(errs)); await br.close();
