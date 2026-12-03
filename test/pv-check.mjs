import puppeteer from 'puppeteer-core';
const U = process.env.PV;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await p.setViewport({ width: 390, height: 900 });
await p.goto(U, { waitUntil: 'networkidle0', timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
const info = await p.evaluate(() => ({
  dir: document.documentElement.dir,
  cardDir: document.querySelector('[dir]')?.getAttribute('dir'),
  title: document.querySelector('h1')?.innerText,
  h: document.body.scrollHeight,
  links: [...document.querySelectorAll('a')].map(a => a.getAttribute('href')).filter(Boolean),
  text: document.body.innerText.slice(0, 200)
}));
console.log(JSON.stringify(info, null, 1));
await p.screenshot({ path: '/downloads/pv-390.png', fullPage: false });
await p.setViewport({ width: 1280, height: 1000 });
await new Promise(r => setTimeout(r, 800));
await p.screenshot({ path: '/downloads/pv-1280.png', fullPage: false });
console.log('ERRORS:', errs.length ? errs.join(' ;; ') : 'none');
await br.close();
