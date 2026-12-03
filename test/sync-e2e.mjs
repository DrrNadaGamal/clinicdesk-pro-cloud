import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const APP = 'http://localhost:4173', SRV = 'http://localhost:8790', OUT = '/downloads';
const DB = '/tmp/e2e-sync.db';
const T0 = Date.now();
const log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const f of [DB, DB + '-wal', DB + '-shm']) { try { rmSync(f); } catch {} }
const srv = spawn('node', ['server/src/index.js'], { env: { ...process.env, PORT: '8790', CDP_DB: DB, CDP_ORIGIN: APP }, stdio: ['ignore', 'ignore', 'pipe'] });
srv.stderr.on('data', (b) => { const s = String(b); if (!/ExperimentalWarning|trace-warnings/.test(s)) process.stderr.write('SRV ' + s); });
for (let i = 0; i < 40; i++) { try { const r = await fetch(SRV + '/api/health'); if (r.ok) break; } catch {} await sleep(250); }
log('server up');

const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const errs = [];
const mk = async (lang) => {
  const ctx = await br.createBrowserContext(); const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(0, 3).join(' | ')));
  p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
  await p.evaluateOnNewDocument((l) => localStorage.setItem('cdp-lang', l), lang);
  await p.setViewport({ width: 1366, height: 900 });
  await p.goto(APP + '/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
  const ok = await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) { e.click(); return true; } return false; });
  if (!ok) errs.push('NOPROFILE');
  await sleep(1500); log('profile picked', lang);
  return p;
};
const go = async (p, h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(1000); };
const click = async (p, t, s = 'button,a') => { const ok = await p.evaluate((tt, ss) => { const e = [...document.querySelectorAll(ss)].find((x) => x.textContent.trim().includes(tt) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, t, s); await sleep(500); return ok; };
const fill = async (p, idx, val) => { const els = await p.$$('input'); await els[idx].click({ clickCount: 3 }); await p.keyboard.type(String(val)); await sleep(120); };
const state = (p) => p.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('clinicdesk-pro');
  r.onsuccess = () => { const db = r.result; const t = db.transaction(['patients', 'invoices', 'settings', 'visits'], 'readonly'); const out = {};
    const qs = t.objectStore('settings').get('main'); qs.onsuccess = () => { const s = qs.result || {}; out.phone = (s.clinic || {}).phone; out.clinic = (s.clinic || {}).name; };
    for (const k of ['patients', 'invoices', 'visits']) { const q = t.objectStore(k).count(); q.onsuccess = () => { out[k] = q.result; }; }
    t.oncomplete = () => res(out); };
}));
const panel = (p) => p.evaluate(() => document.querySelector('.card')?.innerText.replace(/\n+/g, ' | ') || '');

try {
  const A = await mk('en');
  await go(A, '/cloud'); log('A cloud');
  await click(A, 'New clinic account');
  await fill(A, 0, SRV); await fill(A, 1, 'عيادة النور'); await fill(A, 2, 'Nada Gamal'); await fill(A, 3, 'nada@clinic.test'); await fill(A, 4, 'test-pass-123');
  log('A filled');
  await click(A, 'Create the account');
  await sleep(5000);
  log('A AFTER CREATE:', await panel(A));
  log('A STATE:', JSON.stringify(await state(A)));

  const B = await mk('en');
  await go(B, '/cloud'); log('B cloud, before:', JSON.stringify(await state(B)));
  await fill(B, 0, SRV); await fill(B, 1, 'nada@clinic.test'); await fill(B, 2, 'test-pass-123');
  await click(B, 'Sign in and sync');
  await sleep(4000);
  log('B CHOICE:', await panel(B));
  await click(B, 'Take the clinic copy from the server');
  await sleep(8000);
  log('B AFTER JOIN:', await panel(B));
  log('B STATE:', JSON.stringify(await state(B)));

  await sleep(1500);
  await B.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); });
  await sleep(2000);
  log('B STATE AFTER JOIN:', JSON.stringify(await state(B)));
  await go(B, '/settings'); await sleep(800);
  await fill(B, 4, '0100 999 8877');
  await click(B, 'Save'); await sleep(2500);
  log('B phone after edit:', (await state(B)).phone);
  await go(A, '/cloud'); await click(A, 'Sync now'); await sleep(6000);
  log('A phone after pull:', (await state(A)).phone);
  log('A PANEL:', await panel(A));

  await A.setViewport({ width: 1366, height: 900 }); await go(A, '/cloud'); await sleep(700);
  await A.screenshot({ path: OUT + '/sync-1366-en.png' });
  await A.setViewport({ width: 393, height: 852 }); await sleep(700);
  await A.screenshot({ path: OUT + '/sync-393-en.png', fullPage: true });
  await A.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await A.reload({ waitUntil: 'domcontentloaded' }); await sleep(3500);
  await A.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
  await go(A, '/cloud'); await sleep(800);
  await A.screenshot({ path: OUT + '/sync-393-ar.png', fullPage: true });
  await A.setViewport({ width: 1366, height: 900 }); await sleep(800);
  await A.screenshot({ path: OUT + '/sync-1366-ar.png' });
  log('shots done');
} catch (e) { log('FAILED:', e.message); }
log('ERRORS:', errs.length ? errs.slice(0, 6).join(' ;; ') : 'none');
await br.close(); srv.kill();
