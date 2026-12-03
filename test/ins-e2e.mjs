import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (w = 1366, h = 900) => { const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text())); await p.setViewport({ width: w, height: h }); return p; };
const clickText = (p, re) => p.evaluate((src) => { const r = new RegExp(src); const b = [...document.querySelectorAll('button,a')].find((x) => r.test(x.textContent)); if (b) { b.click(); return true; } return false; }, re.source);
const setSelect = (p, needle, valueNeedle) => p.evaluate((n, v) => {
  const s = [...document.querySelectorAll('select')].find((x) => x.textContent.includes(n));
  if (!s) return 'no select';
  const o = [...s.options].find((x) => x.textContent.includes(v));
  if (!o) return 'no option';
  s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return o.textContent;
}, needle, valueNeedle);

const A = await mk();
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await A.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);

// ---- settings: payer + branch
await A.evaluate(() => { location.hash = '/settings'; }); await sleep(1500);
await clickText(A, /Add payer/); await sleep(400);
await clickText(A, /Add branch/); await sleep(400);
await A.evaluate(() => {
  const secs = [...document.querySelectorAll('section.card')];
  const pay = secs.find((s) => /Insurance payers/.test(s.textContent));
  [...pay.querySelectorAll('tbody input')].forEach((el, i) => { el.id = 'pay' + i; });
  const brc = secs.find((s) => /^Branches/.test(s.textContent.trim()));
  [...brc.querySelectorAll('tbody input')].forEach((el, i) => { el.id = 'br' + i; });
});
const fill = async (sel, v) => { const el = await A.$(sel); await el.click({ clickCount: 3 }); await A.keyboard.type(v); await sleep(120); };
await fill('#pay0', 'Misr Insurance'); await fill('#pay1', '80'); await fill('#pay2', 'PPO network');
await fill('#br0', 'Zamalek'); await fill('#br1', '26 Brazil St, Zamalek'); await fill('#br2', '0227000000');
await A.evaluate(() => {
  const pay = [...document.querySelectorAll('section.card')].find((s) => /Insurance payers/.test(s.textContent));
  [...pay.querySelectorAll('button')].find((b) => /Save/.test(b.textContent)).click();
});
await sleep(1200);
await A.evaluate(() => {
  const brc = [...document.querySelectorAll('section.card')].find((s) => /Branches/.test(s.textContent) && s.querySelector('tbody'));
  [...brc.querySelectorAll('button')].find((b) => /Save/.test(b.textContent)).click();
});
await sleep(1500);
console.log('PAYER SAVED:', await A.evaluate(() => new Promise((res) => { const r = indexedDB.open('clinicdesk-pro'); r.onsuccess = () => { const g = r.result.transaction('settings', 'readonly').objectStore('settings').get('main'); g.onsuccess = () => res((g.result?.payers || []).map((x) => x.name + ' ' + x.coverage).join(',') || 'none'); }; })));
await A.screenshot({ path: '/downloads/ins-settings-1366-en.png' });

// ---- invoice with a payer
await A.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await A.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1500);
console.log('PATIENT:', await A.evaluate(() => document.querySelector('h1')?.innerText || ''));
await clickText(A, /^Billing$/); await sleep(1200);
await clickText(A, /New invoice/); await sleep(1500);
console.log('MODAL OPEN:', await A.evaluate(() => !!document.querySelector('.modal')));
console.log('PAYER OPTION:', await setSelect(A, 'No insurance', 'Misr Insurance'));
await sleep(700);
console.log('SPLIT SHOWN:', await A.evaluate(() => /Insurer share/.test(document.body.innerText) && /Patient share/.test(document.body.innerText)));
await clickText(A, /Create invoice/); await sleep(1800);

// ---- claims
await A.evaluate(() => { location.hash = '/claims'; }); await sleep(1800);
console.log('CLAIM ROW:', await A.evaluate(() => document.querySelector('.tbl tbody tr')?.innerText.replace(/\n/g, ' | ') || 'NONE'));
await A.screenshot({ path: '/downloads/ins-1366-en.png' });
console.log('STATUS SET:', await A.evaluate(() => {
  const sel = document.querySelector('.tbl tbody select');
  const o = [...sel.options].find((x) => x.value === 'approved');
  sel.value = 'approved'; sel.dispatchEvent(new Event('change', { bubbles: true })); return o.textContent;
})); await sleep(1500);
console.log('AFTER APPROVE:', await A.evaluate(() => ({ value: document.querySelector('.tbl tbody select')?.value, tiles: document.querySelector('.stats')?.innerText.replace(/\n/g, ' | ') })));
await clickText(A, /Claim sheet/); await sleep(1200);
await A.screenshot({ path: '/downloads/ins-sheet-1366-en.png' });
await clickText(A, /^Back$/); await sleep(600);

await A.evaluate(() => { location.hash = '/accounts'; }); await sleep(1800);
await A.screenshot({ path: '/downloads/ins-accounts-1366-en.png' });
// ---- branch switcher
console.log('BRANCH SET:', await setSelect(A, 'All branches', 'Zamalek')); await sleep(1200);
await A.evaluate(() => { location.hash = '/accounts'; }); await sleep(1500);
console.log('ACCOUNTS ROWS WITH ZAMALEK SELECTED:', await A.evaluate(() => document.querySelectorAll('.tbl tbody tr').length));
await A.evaluate(() => { location.hash = '/claims'; }); await sleep(1500);
await A.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => x.textContent.includes('كل المطالبات') || x.textContent.includes('All claims')); if (s) { s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await sleep(1200);
console.log('CLAIMS ROWS WITH BRANCH:', await A.evaluate(() => document.querySelectorAll('.tbl tbody tr').length));

// ---- back to all branches, then Arabic
await A.evaluate(() => { localStorage.removeItem('cdp-branch'); location.hash = '/claims'; location.reload(); }); await sleep(3500);
await A.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1800);
await A.evaluate(() => { location.hash = '/claims'; }); await sleep(1500);
console.log('ROWS AFTER BRANCH RESET:', await A.evaluate(() => document.querySelectorAll('.tbl tbody tr').length));
await clickText(A, /العربية|Arabic/); await sleep(1500);
await A.screenshot({ path: '/downloads/ins-1366-ar.png' });
const latin = await A.evaluate(() => {
  const txt = document.querySelector('.main')?.innerText || '';
  return [...new Set(txt.split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z&.,%-]{2,}$/.test(w)))];
});
console.log('LATIN WORDS ON AR CLAIMS:', JSON.stringify(latin));
await clickText(A, /ورقة المطالبة/); await sleep(1200);
await A.screenshot({ path: '/downloads/ins-sheet-1366-ar.png' });
await clickText(A, /رجوع/); await sleep(600);

// ---- phone width (same browser profile, so the same data)
const B = await A.browserContext().newPage();
B.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await B.setViewport({ width: 393, height: 850 });
await B.goto('http://localhost:4173/#/claims', { waitUntil: 'domcontentloaded' }); await sleep(2500);
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /NG|ندى/.test(x.textContent))?.click(); }); await sleep(2200);
await B.evaluate(() => { location.hash = '/claims'; }); await sleep(1500);
await B.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => x.textContent.includes('كل المطالبات')); if (s) { s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); } }); await sleep(800);
console.log('393 AR ROWS:', await B.evaluate(() => document.querySelectorAll('.tbl tbody tr').length));
await B.screenshot({ path: '/downloads/ins-393-ar.png' });
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /English/.test(x.textContent))?.click(); }); await sleep(1500);
console.log('393 EN ROWS:', await B.evaluate(() => document.querySelectorAll('.tbl tbody tr').length));
await B.screenshot({ path: '/downloads/ins-393-en.png' });

console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none');
await br.close();
