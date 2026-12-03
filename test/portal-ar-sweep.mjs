import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext();
const A = await ctx.newPage(); const errs = [];
A.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
await A.setViewport({ width: 1366, height: 900 });
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await A.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
await A.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await A.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1500);
const phone = await A.evaluate(() => { const m = document.body.innerText.match(/\+20[\d\s]{8,}/); return m ? m[0].trim() : ''; });
await A.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Create a portal code/.test(x.textContent)); if (b) b.click(); }); await sleep(1500);
const code = await A.evaluate(() => { const m = document.body.innerText.match(/\b\d{6}\b/); return m ? m[0] : ''; });
console.log('phone', phone, 'code', code);

const B = await ctx.newPage();
B.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
B.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await B.setViewport({ width: 1366, height: 900 });
await B.goto('http://localhost:4173/#/portal', { waitUntil: 'domcontentloaded' }); await sleep(3000);
// Arabic first, before any interaction
await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (b) b.click(); }); await sleep(1200);
console.log('dir:', await B.evaluate(() => document.documentElement.dir));

// a wrong code first, so the Arabic error message is exercised
const fill = async (i, v) => { const els = await B.$$('input'); await els[i].click({ clickCount: 3 }); await B.keyboard.type(v); await sleep(150); };
await fill(0, phone); await fill(1, '000000');
await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح ملفاتي/.test(x.textContent)); if (b) b.click(); }); await sleep(1200);
console.log('AR ERROR:', await B.evaluate(() => document.querySelector('.err')?.innerText || 'none'));
await B.screenshot({ path: '/downloads/portal-393-ar-error.png' });

// now the right code
const els = await B.$$('input'); await els[1].click({ clickCount: 3 }); await B.keyboard.type(code);
await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /افتح ملفاتي/.test(x.textContent)); if (b) b.click(); }); await sleep(1800);
console.log('signed in:', await B.evaluate(() => /القادم/.test(document.body.innerText)));

// cancel from the portal, in Arabic
const ok = await B.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'إلغاء'); if (b) { b.click(); return true; } return false; });
await sleep(1600);
console.log('CANCEL:', ok, '| AR NOTE:', await B.evaluate(() => document.querySelector('.ok-s')?.innerText || 'none'));
await B.screenshot({ path: '/downloads/portal-1366-ar-cancel.png' });

// sweep: any Latin-script text left on an Arabic page
const latin = await B.evaluate(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode.nodeValue.trim();
    if (!t) continue;
    if (!/[A-Za-z]{3,}/.test(t)) continue;
    if (/^[\d\s:.,+\-/()%]+$/.test(t)) continue;
    out.push(t.slice(0, 90));
  }
  return [...new Set(out)];
});
console.log('LATIN LEFT:', JSON.stringify(latin, null, 0));

await B.setViewport({ width: 393, height: 852 }); await sleep(800);
await B.screenshot({ path: '/downloads/portal-393-ar.png', fullPage: true });
console.log('ERRORS:', errs.length ? errs.slice(0, 4).join(' ;; ') : 'none');
await br.close();
