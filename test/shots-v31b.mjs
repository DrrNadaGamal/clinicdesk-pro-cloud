import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4173', OUT = '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(800); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(450); return ok; };
const shot = async (n, full) => { await sleep(350); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };
const typeInto = async (sel, idx, val) => { const els = await p.$$(sel); if (!els[idx]) return errs.push('NOINPUT ' + sel + ' ' + idx); await els[idx].click({ clickCount: 3 }); await p.keyboard.type(String(val)); await sleep(150); };
const selIdx = async (idx, val) => { const sels = await p.$$('.modal select'); if (!sels[idx]) return errs.push('NOSELECT ' + idx); await sels[idx].select(val); await sleep(250); };

await p.setViewport({ width: 1366, height: 900 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(900);
await go('/patients'); await sleep(600);
await shot('v31b-patients-desktop');
await clickText('New patient', '.topbar button'); await sleep(700);
// name, birth, sex(select 0), phone, national id, arrival(select 1)
await typeInto('.modal input', 0, 'Salma Adel Mostafa');
await typeInto('.modal input', 2, '+20 12 3456 7890');
await typeInto('.modal input', 3, '29305151234567');
await selIdx(1, 'referral');
await clickText('Book the first appointment now', '.check-row');
await sleep(400);
await shot('v31b-new-patient-desktop');
const sels = await p.$$('.modal select');
console.log('SELECTS:', sels.length);
await sels[4].select('d5'); await sleep(400);
const times = await p.evaluate(() => [...document.querySelectorAll('.modal select')].pop().options.length);
console.log('TIME OPTIONS:', times);
await p.evaluate(() => { const s = [...document.querySelectorAll('.modal select')].pop(); s.selectedIndex = 1; s.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(300);
await shot('v31b-new-patient-booked-desktop');
await clickText('Save', '.m-foot button'); await sleep(1200);
console.log('AFTER SAVE URL:', await p.evaluate(() => location.hash));
await go('/appointments'); await sleep(900);
console.log('BOARD HAS NEW:', await p.evaluate(() => document.body.innerText.includes('Salma Adel Mostafa')));

// phone
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/patients'); await sleep(700);
await shot('v31b-patients-mobile', true);
await clickText('New patient', '.topbar button'); await sleep(700);
await p.evaluate(() => document.querySelector('.check-row input')?.click()); await sleep(400);
await shot('v31b-new-patient-mobile', true);
await p.keyboard.press('Escape'); await sleep(300);

// Arabic
await p.setViewport({ width: 1366, height: 900 });
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/patients'); await sleep(700);
await shot('v31b-patients-desktop-ar');
await clickText('مريض جديد', '.topbar button'); await sleep(700);
await p.evaluate(() => document.querySelector('.check-row input')?.click()); await sleep(400);
await shot('v31b-new-patient-desktop-ar');
await p.keyboard.press('Escape'); await sleep(300);
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/patients'); await sleep(600);
await shot('v31b-patients-mobile-ar', true);
console.log('ERRS', JSON.stringify(errs));
await br.close();
