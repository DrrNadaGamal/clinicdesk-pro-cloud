import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext();
const A = await ctx.newPage(); await A.setViewport({ width: 1366, height: 900 });
A.on('pageerror', (e) => console.log('PAGEERR A', e.message));
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await A.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
await A.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await A.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1800);
const phone = await A.evaluate(() => { const m = document.body.innerText.match(/\+20[\d\s]{8,}/); return m ? m[0].trim() : ''; });
await A.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Create a portal code/.test(x.textContent))?.click(); }); await sleep(1800);
const code = await A.evaluate(() => { const m = document.body.innerText.match(/\b\d{6}\b/); return m ? m[0] : ''; });
console.log('phone', phone, 'code', code);

const B = await ctx.newPage(); await B.setViewport({ width: 393, height: 850 });
B.on('pageerror', (e) => console.log('PAGEERR B', e.message));
await B.goto('http://localhost:4173/#/portal', { waitUntil: 'domcontentloaded' }); await sleep(3000);
if (await B.evaluate(() => document.documentElement.dir) !== 'rtl') { await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية|Arabic/.test(x.textContent))?.click(); }); await sleep(1200); }
const els = await B.$$('input'); await els[0].click({ clickCount: 3 }); await B.keyboard.type(phone); await els[1].click({ clickCount: 3 }); await B.keyboard.type(code);
console.log('BTN:', await B.evaluate(() => document.querySelector('.pub-main .btn.primary')?.textContent));
await B.evaluate(() => { document.querySelector('.pub-main .btn.primary')?.click(); }); await sleep(2500);
console.log('VIEW:', await B.evaluate(() => document.querySelector('.pub-main')?.innerText.slice(0, 60)));
const info = await B.evaluate(() => {
  const ps = [...document.querySelectorAll('.pub-main p')];
  const el = ps.find((x) => /البوابة دي بتعرض/.test(x.textContent));
  if (!el) return { found: false, all: ps.map((x) => x.textContent.slice(0, 50)) };
  const cs = getComputedStyle(el);
  return { found: true, textAlign: cs.textAlign, width: el.clientWidth, lines: Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight || 16)), text: el.textContent.trim() };
});
console.log('FOOTER:', JSON.stringify(info));
console.log('OVERFLOW:', await B.evaluate(() => ({ inner: innerWidth, scrollW: document.documentElement.scrollWidth })));
await B.screenshot({ path: '/downloads/portal-393-ar-footer.png', fullPage: true });
await br.close();
