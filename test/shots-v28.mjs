import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4173', OUT = '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(700); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(400); };
const shot = async (n, full) => { await sleep(400); await p.screenshot({ path: `${OUT}/v28-${n}.png`, fullPage: !!full }); };
await p.setViewport({ width: 1366, height: 860 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(700);
await go('/staff'); await shot('staff-desktop', true);
console.log('REPORT ROWS:', await p.evaluate(() => [...document.querySelectorAll('.total-row, .card tbody tr')].filter((r) => r.textContent.includes('EGP')).map((r) => r.innerText.replace(/\s+/g, ' ')).join(' || ')));
// add leave for Dr. Salma tomorrow
await clickText('Add time off', '.topbar button'); await sleep(300);
const sel = await p.$('.modal select'); await sel.select('d1'); await shot('staff-leave-modal');
await clickText('Save', '.m-foot button'); await sleep(500);
console.log('LEAVE LIST:', await p.evaluate(() => [...document.querySelectorAll('.hist li')].map((l) => l.innerText.replace(/\s+/g, ' ')).join(' | ')));
// booking page must not offer tomorrow for Dr. Salma
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/book'); await sleep(900); await clickText('Dr. Salma');
const tomorrow = new Date(Date.now() + 86400000).getDate();
const dayNums = await p.evaluate(() => [...document.querySelectorAll('.day b')].map((b) => b.textContent)); console.log('TOMORROW', tomorrow, 'OFFERED DAYS', dayNums.join(','), 'blocked:', !dayNums.includes(String(tomorrow)));
await go('/staff'); await sleep(500); await shot('staff-mobile', true);
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/staff'); await shot('staff-mobile-ar', true);
await p.setViewport({ width: 1366, height: 860 }); await go('/staff'); await sleep(500); await clickText('تعديل'); await shot('staff-edit-ar');
console.log('ERRS', JSON.stringify(errs)); await br.close();
