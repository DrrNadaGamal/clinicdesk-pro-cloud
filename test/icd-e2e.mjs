import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const ctx = await br.createBrowserContext(); const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await p.setViewport({ width: 1366, height: 900 });
await p.goto('http://localhost:4173/#/', { waitUntil: 'domcontentloaded' }); await sleep(3500);
await p.evaluate(() => { const e = [...document.querySelectorAll('button,a')].find((x) => x.textContent.includes('Nada Gamal')); if (e) e.click(); }); await sleep(1500);
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(1000); };
const click = async (t, s = 'button,a') => { const ok = await p.evaluate((tt, ss) => { const e = [...document.querySelectorAll(ss)].find((x) => x.textContent.trim().includes(tt) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, t, s); await sleep(600); return ok; };
const modal = () => p.evaluate(() => document.querySelector('.modal')?.innerText.replace(/\n+/g, ' | ') || '');

await go('/patients');
await p.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1500);
console.log('URL:', await p.evaluate(() => location.hash));
console.log('opened new visit:', await click('New visit'));
await sleep(800);

// ICD search in the diagnosis area
const icdInput = await p.evaluate(() => {
  const ins = [...document.querySelectorAll('.modal input')];
  const el = ins.find((x) => (x.placeholder || '').includes('J06.9'));
  if (el) { el.focus(); return true; } return false;
});
console.log('icd input found:', icdInput);
if (icdInput) {
  await p.keyboard.type('diabetes'); await sleep(700);
  const sugg = await p.evaluate(() => [...document.querySelectorAll('.icd-list li')].map((x) => x.textContent.trim()).slice(0, 3));
  console.log('SUGGESTIONS:', JSON.stringify(sugg));
  await p.evaluate(() => { const li = document.querySelector('.icd-list li'); if (li) li.click(); }); await sleep(500);
  console.log('CHIPS:', await p.evaluate(() => [...document.querySelectorAll('.chips .chip')].map((x) => x.textContent.trim()).join(' | ')));
await p.evaluate(() => { const el = document.querySelector('.icd-wrap'); if (el) el.scrollIntoView({ block: 'center' }); }); await sleep(600);
await p.screenshot({ path: '/downloads/icd-1366-picker.png' });
}

// a complaint, so the visit passes validation
const focused = await p.evaluate(() => {
  const lab = [...document.querySelectorAll('.modal label')].find((l) => /Complaint/.test(l.textContent));
  const el = lab && lab.querySelector('input');
  if (el) { el.focus(); el.click(); return true; } return false;
});
console.log('complaint focused:', focused);
await p.keyboard.type('Headache and thirst for two weeks'); await sleep(400);
console.log('complaint value:', await p.evaluate(() => { const lab = [...document.querySelectorAll('.modal label')].find((l) => /Complaint/.test(l.textContent)); return lab && lab.querySelector('input').value; }));

// add two conflicting medicines
await click('Add medicine');
const rxInputs = await p.evaluate(() => [...document.querySelectorAll('.rx-row input')].map((x, i) => i + ':' + (x.placeholder || '')));
console.log('RX INPUTS:', rxInputs.join(' , '));
const meds = ['Warfarin 5mg', 'Ibuprofen 400mg'];
for (let i = 0; i < 2; i++) {
  const idx = await p.evaluate((n) => {
    const rows = [...document.querySelectorAll('.rx-row')];
    const row = rows[n];
    const el = row && row.querySelector('input');
    if (!el) return null;
    el.focus(); return true;
  }, i);
  if (!idx) { console.log('no row', i); break; }
  await p.keyboard.type(meds[i]); await sleep(400);
  if (i === 0) await click('Add medicine');
}
await sleep(900);
console.log('ALERTS:', (await modal()).match(/خطير|major|⛔[^|]*/g)?.slice(0, 4).join(' | ') || 'none');
const alertText = await p.evaluate(() => [...document.querySelectorAll('.alert')].map((x) => x.className + ' :: ' + x.innerText.replace(/\n+/g, ' ')).join(' || '));
console.log('ALERT BLOCK:', alertText);
await p.screenshot({ path: '/downloads/icd-1366-en.png' });

// try to save: must be refused until the override is ticked
await click('Save visit', '.m-foot button'); await sleep(900);
console.log('AFTER SAVE ATTEMPT:', (await modal()).match(/major interaction[^|]*/)?.[0] || 'no block message');
await p.evaluate(() => { const c = document.querySelector('.override input'); if (c) { c.click(); return true; } return false; }); await sleep(400);
await p.screenshot({ path: '/downloads/icd-1366-override.png' });
await click('Save visit', '.m-foot button'); await sleep(1800);
console.log('MODAL OPEN AFTER SAVE:', await p.evaluate(() => !!document.querySelector('.modal')));
console.log('ERR TEXT:', await p.evaluate(() => document.querySelector('.modal .err')?.innerText || 'none'));
console.log('OVERRIDE CHECKED:', await p.evaluate(() => !!document.querySelector('.override input')?.checked));

// reopen the visit and check the code is stored and printed
await go('/patients');
await p.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1500);
const body = await p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | '));
console.log('VISIT LINE:', body.match(/E11\.9[^|]*/)?.[0] || 'no icd on page');
const printed = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Prescription|Print/i.test(x.textContent)); if (b) { b.click(); return true; } return false; });
await sleep(1200);
console.log('PRINT HAS ICD:', /E11\.9/.test(await p.evaluate(() => document.body.innerText)));
await p.screenshot({ path: '/downloads/icd-print-en.png' });
await p.keyboard.press('Escape'); await sleep(500);

// Arabic + phone
await p.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('العربية')); if (e) e.click(); }); await sleep(1200);
await p.setViewport({ width: 393, height: 852 }); await sleep(700);
await go('/patients'); await p.evaluate(() => { const r = document.querySelector('.tbl tbody tr'); if (r) r.click(); }); await sleep(1200);
await p.screenshot({ path: '/downloads/icd-393-ar.png', fullPage: true });
console.log('ERRORS:', errs.length ? errs.slice(0, 5).join(' ;; ') : 'none');
await br.close();
