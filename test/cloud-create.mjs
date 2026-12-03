// Creates the demo clinic on the live server through the real sign-up screen, with synthetic sample data.
import puppeteer from 'puppeteer-core';
import { readFileSync, writeFileSync } from 'node:fs';
const U = process.env.APP, home = process.env.HOME;
const pw = readFileSync(home + '/.cdc-secrets/owner_pw', 'utf8').trim();
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); await p.setViewport({ width: 1366, height: 900 });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(U + '/#/', { waitUntil: 'networkidle2' });
const clickT = (t) => p.evaluate((tt) => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.trim() === tt); if (e) e.click(); return !!e; }, t);
console.log('toggle', await clickT('Create a clinic'));
await new Promise((r) => setTimeout(r, 500));
const inputs = await p.$$('input');
const vals = ['Sunrise Family Clinic (demo)', 'Nada Gamal', 'owner@clinicdesk-demo.invalid', pw];
for (let i = 0; i < 4; i++) { await inputs[i].type(vals[i]); }
await clickT('Create clinic');
await p.waitForFunction(() => /Dashboard|Today|Patients/.test(document.body.innerText) && !document.body.innerText.includes('Create the owner account'), { timeout: 110000 });
await new Promise((r) => setTimeout(r, 2500));
const cfg = await p.evaluate(() => JSON.parse(localStorage.getItem('cdp-cloud') || 'null'));
writeFileSync(home + '/.cdc-secrets/clinic_id', cfg.clinic.id);
console.log('clinic', cfg.clinic.id, 'pending', await p.evaluate(() => JSON.parse(localStorage.getItem('cdp-dirty') || '[]').length), 'errs', errs.slice(0, 3));
await p.screenshot({ path: '/tmp/e2e/created.png' });
await br.close();
