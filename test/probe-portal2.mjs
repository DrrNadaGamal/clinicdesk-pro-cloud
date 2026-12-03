import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 393, height: 850 });
await p.goto('http://localhost:4173/#/portal', { waitUntil: 'domcontentloaded' }); await sleep(3000);
if (await p.evaluate(() => document.documentElement.dir) !== 'rtl') { await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية|Arabic/.test(x.textContent))?.click(); }); await sleep(1200); }
console.log(await p.evaluate(() => ({
  dir: document.documentElement.dir,
  inner: innerWidth,
  scrollW: document.documentElement.scrollWidth,
  bodyScrollW: document.body.scrollWidth,
  card: document.querySelector('.pub-main .card')?.getBoundingClientRect().toJSON(),
  main: document.querySelector('.pub-main')?.getBoundingClientRect().toJSON(),
  tinyText: [...document.querySelectorAll('.pub-main p')].map((x) => x.className + ' :: ' + x.textContent.slice(0, 40)),
})));
await br.close();
