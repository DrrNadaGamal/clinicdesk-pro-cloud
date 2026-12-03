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
const type = async (sel, val) => { const el = await p.$(sel); if (!el) return errs.push('NOSEL ' + sel); await el.click({ clickCount: 3 }); await p.keyboard.type(String(val)); await sleep(250); };
const selectByIndex = async (idx, val) => { const sels = await p.$$('.card select'); if (!sels[idx]) return errs.push('NOSELECT ' + idx); await sels[idx].select(val); await sleep(300); };

await p.setViewport({ width: 1366, height: 900 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(900);

// English desktop: a lab test with the doctor's fee, then collect
await go('/charges'); await sleep(600);
await type('.card input.search', 'Hala');
await clickText('Hala Samir', '.pick-list li'); await sleep(400);
await clickText('Lab test', '.chips button');
await selectByIndex(0, 'a1c');
await selectByIndex(1, 'd5');
console.log('FEE:', await p.evaluate(() => [...document.querySelectorAll('.form-grid input')].map((i) => i.value).join(',')));
await shot('v31-charges-desktop');
await clickText('Record and collect', '.btn.block'); await sleep(900);
await shot('v31-receipt-desktop');
console.log('RECEIPT TOTAL:', await p.evaluate(() => document.querySelector('.receipt .totals')?.innerText.replace(/\s+/g, ' ')));
await clickText('Close', '.m-foot button'); await sleep(500);
await shot('v31-collected-desktop');

// phone width: a procedure
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/charges'); await sleep(700);
await type('.card input.search', 'Samy');
await clickText('Samy Raafat', '.pick-list li'); await sleep(400);
await clickText('Procedure', '.chips button');
await selectByIndex(0, 'doppler');
await selectByIndex(1, 'd4');
await shot('v31-charges-mobile', true);
await clickText('Record and collect', '.btn.block'); await sleep(800);
await shot('v31-receipt-mobile');

// Arabic
await p.setViewport({ width: 1366, height: 900 });
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/charges'); await sleep(700);
await type('.card input.search', 'هالة');
await p.evaluate(() => document.querySelector('.pick-list li')?.click()); await sleep(400);
await clickText('تحليل معمل', '.chips button');
await selectByIndex(0, 'tsh');
await selectByIndex(1, 'd5');
await shot('v31-charges-desktop-ar');
await clickText('تسجيل وتحصيل الرسوم', '.btn.block'); await sleep(900);
await shot('v31-receipt-desktop-ar');
await p.keyboard.press('Escape'); await sleep(500);
await shot('v31-collected-desktop-ar');
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/charges'); await sleep(700);
await shot('v31-charges-mobile-ar', true);

console.log('ERRS', JSON.stringify(errs));
await br.close();
