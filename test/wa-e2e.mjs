import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DB = '/tmp/wa-e2e.db';
for (const f of [DB, DB + '-wal', DB + '-shm']) { try { rmSync(f); } catch {} }
const srv = spawn('node', ['server/src/index.js'], { env: { ...process.env, PORT: '8793', CDP_DB: DB, CDP_ORIGIN: 'http://localhost:4173', CDP_DEBUG: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', (b) => { const s = String(b); if (!/Experimental|trace-warnings/.test(s)) process.stdout.write('SRV ' + s); });
for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:8793/api/health')).ok) break; } catch {} await sleep(250); }
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await p.setViewport({ width: 1366, height: 900 });
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(1000); };
const click = async (t, s = 'button,a') => { const ok = await p.evaluate((tt, ss) => { const e = [...document.querySelectorAll(ss)].find((x) => x.textContent.trim().includes(tt) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, t, s); await sleep(600); return ok; };
const text = () => p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '));

// connect the clinic to the local server first
await go('/cloud');
await click('New clinic account');
const ins = await p.$$('input');
for (const [i, v] of [[0, 'http://localhost:8793'], [1, 'Clinic'], [2, 'Nada Gamal'], [3, 'wa@clinic.test'], [4, 'pass1234']]) { await ins[i].click({ clickCount: 3 }); await p.keyboard.type(v); }
await click('Create the account'); await sleep(6000);
console.log('CLOUD:', (await text()).slice(0, 160));

await go('/notify'); await sleep(1200);
console.log('WA CARD BEFORE:', (await text()).match(/WhatsApp Business[^|]*\|[^|]*\|[^|]*/)?.[0] || 'not found');
const ins2 = await p.$$('input');
await ins2[1].click({ clickCount: 3 }); await p.keyboard.type('109876543210');
await ins2[2].click({ clickCount: 3 }); await p.keyboard.type('555000111');
await ins2[3].click({ clickCount: 3 }); await p.keyboard.type('EAAG-test-token');
await click('Save on the server'); await sleep(3000);
console.log('WA CARD AFTER SAVE:', (await text()).match(/WhatsApp Business[^|]*\|[^|]*\|[^|]*\|[^|]*/)?.[0] || 'not found');

// send one message through the API from the reminder modal
await click('Remind next'); await sleep(1200);
const sent = await click('Send on WhatsApp Business', '.modal button');
await sleep(2500);
console.log('SENT CLICKED:', sent);
const modal = await p.evaluate(() => document.querySelector('.modal')?.innerText.replace(/\n+/g, ' | ') || '');
console.log('MODAL:', modal.slice(-320));
await p.keyboard.press('Escape'); await sleep(800);
await p.screenshot({ path: '/downloads/wa-1366-en.png', fullPage: false });

const db = new DatabaseSync(DB);
console.log('DB MESSAGES:', JSON.stringify(db.prepare('SELECT to_phone, template, status, lang FROM wa_messages').all()));
const cfgRow = db.prepare('SELECT phone_number_id, verify_token, substr(token,1,4) t FROM wa_config').get();
console.log('DB CONFIG:', JSON.stringify(cfgRow));

// Arabic + phone screenshots
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (e) e.click(); }); await sleep(1200);
await p.evaluate(() => { location.hash = '/notify'; }); await sleep(1200);
await p.screenshot({ path: '/downloads/wa-1366-ar.png' });
await p.setViewport({ width: 393, height: 852 }); await sleep(800);
await p.screenshot({ path: '/downloads/wa-393-ar.png', fullPage: true });
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('English')); if (e) e.click(); }); await sleep(1200);
await p.screenshot({ path: '/downloads/wa-393-en.png', fullPage: true });
console.log('ERRORS:', errs.length ? errs.slice(0, 5).join(' ;; ') : 'none');
await br.close(); srv.kill();
