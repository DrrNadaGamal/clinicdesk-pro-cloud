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
const typeInto = async (sel, idx, val) => { const els = await p.$$(sel); if (!els[idx]) return errs.push('NOINPUT ' + sel + ' ' + idx); await els[idx].click({ clickCount: 3 }); await p.keyboard.type(String(val)); await sleep(300); };
const modalText = () => p.evaluate(() => document.querySelector('.modal')?.innerText || '');
const closeModal = async () => { await p.keyboard.press('Escape'); await sleep(500); };
const pickPatient = async (needle = 'an') => {
  await typeInto('.modal input.search', 0, needle);
  await sleep(500);
  const ok = await p.evaluate(() => { const li = document.querySelector('.pick-list li'); if (!li) return null; const name = li.querySelector('b')?.textContent || li.textContent; li.click(); return name.trim(); });
  if (!ok) errs.push('NOPICK patient');
  await sleep(600);
  return ok;
};

await p.setViewport({ width: 1366, height: 900 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(1000);
await p.evaluate(() => localStorage.setItem('cdp-lang', 'en'));
await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);

// ---------- pharmacy: dispense and bill ----------
await go('/pharmacy'); await sleep(900);
await clickText('Dispense'); await sleep(700);
console.log('PICKED:', await pickPatient());
console.log('PHARM MODAL:', (await modalText()).replace(/\n+/g, ' | ').slice(0, 700));
await shot('v32-pharmacy-dispense-desktop');
await clickText('Dispense', '.m-foot button'); await sleep(1500);
const pharmReceipt = await modalText();
console.log('PHARM RECEIPT:', pharmReceipt.replace(/\n+/g, ' | ').slice(0, 400));
await shot('v32-pharmacy-receipt-desktop');
await closeModal();
await go('/pharmacy'); await sleep(900);
await shot('v32-pharmacy-moves-desktop', true);
console.log('MOVES:', (await p.evaluate(() => document.querySelector('.hist')?.innerText || '')).replace(/\n+/g, ' | ').slice(0, 300));

// ---------- accounts ----------
await go('/accounts'); await sleep(900);
await shot('v32-accounts-desktop', true);
console.log('ACCOUNTS ROWS:', (await p.evaluate(() => document.querySelector('.tbl')?.innerText || '')).split('\n').slice(0, 6).join(' | '));

// ---------- lab: order with charge, collect now ----------
await go('/lab'); await sleep(900);
await clickText('New lab order', '.topbar button'); await sleep(800);
console.log('PICKED LAB:', await pickPatient());
await clickText('HbA1c', '.chips .chip');
await clickText('Fasting glucose', '.chips .chip');
await sleep(400);
await shot('v32-lab-order-desktop');
console.log('LAB MODAL:', (await modalText()).replace(/\n+/g, ' | ').slice(-600));
await clickText('Collect now', '.modal .chip');
await sleep(500);
await shot('v32-lab-order-collect-desktop');
await clickText('Create order', '.m-foot button'); await sleep(1500);
console.log('LAB RECEIPT:', (await modalText()).replace(/\n+/g, ' | ').slice(0, 400));
await shot('v32-lab-receipt-desktop');
await closeModal();
await go('/lab'); await sleep(900);
await shot('v32-lab-list-desktop', true);
console.log('LAB ROWS:', (await p.evaluate(() => document.querySelector('.tbl')?.innerText || '')).split('\n').slice(0, 4).join(' | '));
await go('/accounts'); await sleep(900);
console.log('ACCOUNTS ROWS 2:', (await p.evaluate(() => document.querySelector('.tbl')?.innerText || '')).split('\n').slice(0, 5).join(' | '));

// ---------- phone 393 ----------
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/pharmacy'); await sleep(900);
await clickText('Dispense'); await sleep(700);
await pickPatient();
await shot('v32-pharmacy-mobile', true);
await closeModal();
await go('/lab'); await sleep(800);
await clickText('New lab order', '.topbar button'); await sleep(700);
await pickPatient();
await clickText('HbA1c', '.chips .chip');
await sleep(400);
await shot('v32-lab-mobile', true);
await closeModal();

// ---------- Arabic ----------
await p.setViewport({ width: 1366, height: 900 });
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/pharmacy'); await sleep(900);
await clickText('صرف'); await sleep(700);
await pickPatient();
await shot('v32-pharmacy-ar-desktop');
console.log('AR PHARM MODAL:', (await modalText()).replace(/\n+/g, ' | ').slice(0, 700));
await closeModal();
await go('/lab'); await sleep(800);
await clickText('طلب تحليل جديد', '.topbar button'); await sleep(800);
await pickPatient();
await clickText('السكر التراكمي', '.chips .chip');
await sleep(400);
await shot('v32-lab-ar-desktop');
console.log('AR LAB MODAL:', (await modalText()).replace(/\n+/g, ' | ').slice(-600));
await closeModal();

await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/pharmacy'); await sleep(800);
await clickText('صرف'); await sleep(700);
await pickPatient();
await shot('v32-pharmacy-ar-mobile', true);
await closeModal();
await go('/lab'); await sleep(800);
await clickText('طلب تحليل جديد', '.topbar button'); await sleep(700);
await pickPatient();
await clickText('السكر التراكمي', '.chips .chip');
await sleep(400);
await shot('v32-lab-ar-mobile', true);

console.log('ERRORS:', errs.length ? errs.join(' ;; ') : 'none');
await br.close();
