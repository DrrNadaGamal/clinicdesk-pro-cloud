import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 393, height: 850 });
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto('http://localhost:4173/#/portal', { waitUntil: 'domcontentloaded' }); await sleep(2500);
if (await p.evaluate(() => document.documentElement.dir) !== 'rtl') { await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية|Arabic/.test(x.textContent))?.click(); }); await sleep(1500); }
console.log('DIR:', await p.evaluate(() => document.documentElement.dir));
const info = await p.evaluate(() => {
  const ps = [...document.querySelectorAll('.pub-main p, .public p')];
  const el = ps.find((x) => /بتعرض الملفات/.test(x.textContent));
  if (!el) return 'not found';
  const cs = getComputedStyle(el);
  return { textAlign: cs.textAlign, dir: cs.direction, width: el.clientWidth, text: el.textContent.trim() };
});
console.log('FOOTER:', JSON.stringify(info));
const latin = await p.evaluate(() => [...new Set((document.querySelector('.pub-main')?.innerText || '').split(/\s+/).filter((w) => /^[A-Za-z][A-Za-z&.,%-]{2,}$/.test(w)))]);
console.log('LATIN ON AR PORTAL:', JSON.stringify(latin));
await p.screenshot({ path: '/downloads/portal-393-ar-footer.png', fullPage: true });
await br.close();
