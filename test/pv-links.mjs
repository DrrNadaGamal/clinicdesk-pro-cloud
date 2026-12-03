import puppeteer from 'puppeteer-core';
const U = process.env.PV;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage();
await p.setViewport({ width: 1280, height: 1000 });
await p.goto(U, { waitUntil: 'networkidle0', timeout: 60000 });
await new Promise(r => setTimeout(r, 3000));
for (const f of p.frames()) {
  try {
    const d = await f.evaluate(() => ({ dir: document.documentElement.dir, h: document.body.scrollHeight, links: [...document.querySelectorAll('a')].map(a => a.getAttribute('href')), txt: document.body.innerText.slice(0, 80) }));
    console.log(JSON.stringify(d).slice(0, 900));
  } catch (e) { console.log('frame err', e.message.slice(0, 60)); }
}
await br.close();
