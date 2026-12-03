import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];

// A stand-in for the browser's speech recogniser so the UI path can be checked without a microphone.
const stub = () => {
  window.__stub = true;
  class FakeRec {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; }
    start() { setTimeout(() => { this.onresult && this.onresult({ resultIndex: 0, results: [{ 0: { transcript: 'Amoxicillin 500 mg' }, isFinal: true }] }); }, 200); }
    stop() { this.onend && this.onend(); }
  }
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
};

const mk = async (w, h, withStub) => {
  const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text().slice(0, 140)));
  await p.setViewport({ width: w, height: h });
  if (withStub) await p.evaluateOnNewDocument(stub);
  return p;
};

const A = await mk(1366, 900, true);
await A.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await A.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
await A.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await A.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1500);
await A.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /New visit/.test(x.textContent))?.click(); }); await sleep(1800);
console.log('MODAL:', await A.evaluate(() => !!document.querySelector('.modal')));
console.log('DICTATE BUTTONS:', await A.evaluate(() => [...document.querySelectorAll('.dictate button')].map((b) => b.textContent.trim())));
console.log('NOTE:', await A.evaluate(() => document.querySelector('.dictate-row + p')?.innerText));
await A.screenshot({ path: '/downloads/dictate-1366-en.png' });

// dictate a medicine through the stub
await A.evaluate(() => { [...document.querySelectorAll('.dictate button')].find((b) => /medicine/i.test(b.textContent))?.click(); }); await sleep(1200);
console.log('RX ROWS:', await A.evaluate(() => [...document.querySelectorAll('.rx-row input[list=drugs]')].map((i) => i.value)));
await A.screenshot({ path: '/downloads/dictate-1366-filled.png' });

// Arabic
await A.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /العربية/.test(x.textContent))?.click(); }); await sleep(1500);
console.log('AR BUTTONS:', await A.evaluate(() => [...document.querySelectorAll('.dictate button')].map((b) => b.textContent.trim())));
await A.screenshot({ path: '/downloads/dictate-1366-ar.png' });

// a browser without the API: the buttons must disappear
const B = await mk(1366, 900, false);
await B.evaluateOnNewDocument(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
await B.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3000);
await B.evaluate(() => { [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal'))?.click(); }); await sleep(1500);
await B.evaluate(() => { location.hash = '/patients'; }); await sleep(1200);
await B.evaluate(() => { document.querySelector('.tbl tbody tr')?.click(); }); await sleep(1500);
await B.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /New visit/.test(x.textContent))?.click(); }); await sleep(1500);
console.log('HIDDEN WHERE UNSUPPORTED:', await B.evaluate(() => ({ buttons: document.querySelectorAll('.dictate button').length, api: !!(window.SpeechRecognition || window.webkitSpeechRecognition) })));
console.log('ERRORS:', errs.length ? [...new Set(errs)].slice(0, 5) : 'none');
await br.close();
