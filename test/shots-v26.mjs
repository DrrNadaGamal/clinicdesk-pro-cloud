import puppeteer from 'puppeteer-core';
const B = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage();
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(500); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t)); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(400); };
const shot = async (n, full) => { await sleep(400); await p.screenshot({ path: `${OUT}/v26-${n}.png`, fullPage: !!full }); };
// desktop
await p.setViewport({ width: 1366, height: 860 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3000);
await clickText('Nada Gamal'); await sleep(600); await shot('dash-desktop', true);
// check-in by ref: use a pending one first to test the guard, then a scheduled one
await p.type('.refcheck input', 'CD-ON10'); await clickText('Check in', '.refcheck button'); await sleep(300);
console.log('pending guard:', await p.evaluate(() => document.querySelector('.refcheck + p')?.textContent));
await go('/notify'); await shot('notify-desktop', true);
await clickText('Remind next'); await sleep(300); await shot('notify-modal');
await clickText('Close');
// mobile
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/'); await sleep(600); await shot('dash-mobile', true);
await go('/book'); await sleep(1000); await shot('book-mobile-all');
await clickText('Dermatology'); await sleep(300); await shot('book-mobile-filter');
await clickText('Dr. Mariam'); await p.evaluate(() => document.querySelectorAll('.day')[0]?.click()); await sleep(300);
await p.evaluate(() => document.querySelectorAll('.slot')[1]?.click()); await sleep(300);
await p.type('input[autocomplete=name]', 'Demo Patient'); await p.type('input[autocomplete=tel]', '+20 10 1234 5678');
await clickText('Request this appointment'); await sleep(600);
await p.evaluate(() => window.scrollTo(0, 0)); await shot('book-mobile-qr');
const ref = await p.evaluate(() => document.querySelector('.ref')?.textContent); console.log('REF', ref);
const svg = await p.evaluate(() => document.querySelector('svg.qr')?.outerHTML); import('node:fs').then((f) => f.writeFileSync('/tmp/qr.svg', svg));
// AR mobile
await go('/'); await sleep(300);
await p.evaluate(() => { localStorage.setItem('cdp-lang', 'ar'); }); await p.reload({ waitUntil: 'networkidle0' }); await sleep(1500);
await go('/book'); await sleep(800); await shot('book-mobile-ar');
console.log('ERRS', JSON.stringify(errs));
await br.close();
