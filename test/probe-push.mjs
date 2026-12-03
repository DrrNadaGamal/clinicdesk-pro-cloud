import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DB = '/tmp/pp.db';
for (const f of [DB, DB + '-wal', DB + '-shm']) { try { rmSync(f); } catch {} }
const srv = spawn('node', ['server/src/index.js'], { env: { ...process.env, PORT: '8792', CDP_DB: DB, CDP_ORIGIN: 'http://localhost:4173', CDP_DEBUG: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', (b) => { const s = String(b); if (!/Experimental|trace-warnings/.test(s)) process.stdout.write('SRV ' + s); });
for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:8792/api/health')).ok) break; } catch {} await sleep(250); }
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await p.setViewport({ width: 1366, height: 900 });
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
await p.evaluate(() => { location.hash = '/cloud'; }); await sleep(1000);
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('New clinic account')); if (e) e.click(); }); await sleep(600);
const ins = await p.$$('input');
for (const [i, v] of [[0, 'http://localhost:8792'], [1, 'C'], [2, 'N'], [3, 'a@b.co'], [4, 'pass1234']]) { await ins[i].click({ clickCount: 3 }); await p.keyboard.type(v); }
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Create the account')); if (e) e.click(); }); await sleep(6000);
await p.evaluate(() => { location.hash = '/settings'; }); await sleep(1200);
const ins2 = await p.$$('input');
await ins2[4].click({ clickCount: 3 }); await p.keyboard.type('0100 111 2233');
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Save'); if (e) e.click(); }); await sleep(4000);
const db = new DatabaseSync(DB);
const r = db.prepare("SELECT rev, updated_at, device FROM records WHERE store='settings'").get();
console.log('DB settings row:', JSON.stringify(r));
const row = db.prepare("SELECT data FROM records WHERE store='settings'").get();
console.log('DB settings phone:', (JSON.parse(row.data).clinic || {}).phone);
await br.close(); srv.kill();
