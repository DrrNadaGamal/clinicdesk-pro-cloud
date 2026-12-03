import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });

const stub = () => {
  class FakeRec {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; }
    start() { setTimeout(() => { this.onresult && this.onresult({ resultIndex: 0, results: [{ 0: { transcript: 'Amoxicillin 500 mg' }, isFinal: true }] }); }, 200); }
    stop() { this.onend && this.onend(); }
  }
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
};

const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.setViewport({ width: 1180, height: 900 });
await p.evaluateOnNewDocument(stub);
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /Nada Gamal/.test(x.textContent))?.click(); }); await sleep(1500);
await p.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await p.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1500);
await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /New visit/.test(x.textContent))?.click(); }); await sleep(1800);

const toPrescription = async () => {
  await p.evaluate(() => {
    const row = document.querySelector('.dictate-row');
    const box = document.querySelector('.modal-body') || document.querySelector('.modal');
    if (row) row.scrollIntoView({ block: 'center' });
    else if (box) box.scrollTop = box.scrollHeight;
  });
  await sleep(700);
};

await toPrescription();
console.log('IN FRAME:', await p.evaluate(() => {
  const r = document.querySelector('.dictate-row')?.getBoundingClientRect();
  return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight } : 'none';
}));
await p.screenshot({ path: '/downloads/dictate-1366-en.png' });

await p.evaluate(() => { [...document.querySelectorAll('.dictate button')].find((b) => /medicine/i.test(b.textContent))?.click(); }); await sleep(1200);
await toPrescription();
console.log('RX AFTER:', await p.evaluate(() => [...document.querySelectorAll('.rx-row input[list=drugs]')].map((i) => i.value)));
await p.screenshot({ path: '/downloads/dictate-1366-filled.png' });

await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(1800);
await toPrescription();
console.log('AR IN FRAME:', await p.evaluate(() => [...document.querySelectorAll('.dictate button')].map((b) => b.textContent.trim())));
await p.screenshot({ path: '/downloads/dictate-1366-ar.png' });
console.log('ERRORS:', errs.slice(0, 3));
await br.close();
