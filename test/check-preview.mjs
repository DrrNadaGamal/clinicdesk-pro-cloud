import puppeteer from 'puppeteer-core';
const B = 'https://clinicdesk-6fpdy6goc-nada-software-dev.vercel.app', OUT = '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(900); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(500); return ok; };
const shot = async (n, full) => { await sleep(300); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };

await p.setViewport({ width: 1366, height: 900 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(4000);
console.log('TITLE:', await p.title());
console.log('VERSION:', await p.evaluate(() => (document.body.innerText.match(/ClinicDesk Pro v[\d.]+/) || ['none'])[0]));
await clickText('Nada Gamal'); await sleep(1200);
console.log('SIGNED IN:', await p.evaluate(() => !!document.querySelector('.nav')));

// examination card
await go('/patients/p50');
await clickText('New visit', '.card-h button'); await sleep(800);
console.log('EXAM PRESENT:', await p.evaluate(() => !!document.querySelector('.vitals-grid')));
console.log('TEMPLATE:', await p.evaluate(() => document.querySelector('.exam-top select')?.value));
await p.evaluate(() => document.querySelector('.vitals-grid')?.scrollIntoView({ block: 'center' })); await sleep(400);
await shot('preview-exam');
await p.keyboard.press('Escape'); await sleep(400);

// charges
await go('/charges'); await sleep(600);
console.log('CHARGES HEADING:', await p.evaluate(() => document.querySelector('h1')?.innerText));
await p.evaluate(() => { const el = document.querySelector('.card input.search'); el.focus(); });
await p.keyboard.type('Hala'); await sleep(600);
await p.evaluate(() => document.querySelector('.pick-list li')?.click()); await sleep(500);
await p.evaluate(() => { const b = [...document.querySelectorAll('.chips button')].find((x) => x.textContent.includes('Lab test')); b.click(); }); await sleep(400);
const sels = await p.$$('.card select');
await sels[0].select('glu'); await sleep(300);
await sels[1].select('d5'); await sleep(400);
await shot('preview-charges');
await clickText('Record and collect', '.btn.block'); await sleep(1000);
console.log('RECEIPT SHOWN:', await p.evaluate(() => !!document.querySelector('.receipt')));
console.log('RECEIPT TOTAL:', await p.evaluate(() => document.querySelector('.receipt .totals')?.innerText.replace(/\s+/g, ' ')));
await shot('preview-receipt');
await p.keyboard.press('Escape'); await sleep(400);

// new patient + booking
await go('/patients'); await sleep(700);
await clickText('New patient', '.topbar button'); await sleep(800);
await p.evaluate(() => document.querySelector('.check-row input')?.click()); await sleep(500);
const n = await p.evaluate(() => [...document.querySelectorAll('.modal select')].pop().options.length);
console.log('TIME OPTIONS:', n);
await shot('preview-new-patient');

console.log('ERRS', JSON.stringify(errs));
await br.close();
