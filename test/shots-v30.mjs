import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4173', OUT = '/downloads';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await br.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await sleep(800); };
const clickText = async (txt, sel = 'button,a') => { const ok = await p.evaluate((t, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.textContent.trim().includes(t) && !x.disabled && x.offsetParent !== null); if (e) { e.click(); return true; } return false; }, txt, sel); if (!ok) errs.push('NOCLICK ' + txt); await sleep(500); return ok; };
const shot = async (n, full) => { await sleep(350); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); console.log('shot', n); };
const setInput = async (sel, idx, val) => {
  const el = (await p.$$(sel))[idx];
  if (!el) { errs.push(`NOINPUT ${sel} ${idx}`); return; }
  await el.click({ clickCount: 3 }); await p.keyboard.type(String(val)); await sleep(120);
};
const examToggle = async (label, state) => p.evaluate((l, st) => { const row = [...document.querySelectorAll('.exam-row')].find((r) => r.querySelector('span').textContent.trim() === l); if (!row) return false; row.querySelector(`button.${st}`).click(); return true; }, label, state);
const scrollExam = async (where = 'center') => { const ok = await p.evaluate((w) => { const el = document.querySelector('.vitals-grid'); if (!el) return false; el.scrollIntoView({ block: w }); return true; }, where); if (!ok) errs.push('NOSCROLL vitals-grid'); await sleep(350); return ok; };
const modalBottom = async () => { await p.evaluate(() => { const m = document.querySelector('.m-body'); if (m) m.scrollTop = m.scrollHeight; }); await sleep(350); };
const fillExam = async () => {
  await setInput('.vital input', 0, '132'); await setInput('.vital input', 1, '86'); await setInput('.vital input', 2, '78'); await setInput('.vital input', 3, '37.1');
  for (const f of ['Consciousness', 'Cranial nerves', 'Muscle power', 'Sensation']) await examToggle(f, 'ok');
  await examToggle('Reflexes', 'bad'); await examToggle('Gait', 'bad');
};

await p.setViewport({ width: 1366, height: 900 });
await p.goto(B + '/#/', { waitUntil: 'networkidle0' }); await sleep(3500);
await clickText('Nada Gamal'); await sleep(900);

// 1. the seeded neurological visit on the patient file
await go('/patients/p50'); await sleep(700);
await shot('v30-visit-card-desktop', true);
console.log('CHIPS:', await p.evaluate(() => [...document.querySelectorAll('.exam-sum')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' || ')));

// 2. fill a new examination and save it
await clickText('New visit', '.card-h button'); await sleep(700);
console.log('TEMPLATE:', await p.evaluate(() => document.querySelector('.exam-top select')?.value));
await fillExam();
await setInput('.modal textarea', 1, 'Right ankle reflex 1+, straight-leg raise positive at 40 degrees.');
await scrollExam();
await shot('v30-exam-desktop');
await modalBottom(); await shot('v30-exam-desktop-bottom');
await p.evaluate(() => { const m = document.querySelector('.m-body'); if (m) m.scrollTop = 0; }); await sleep(250);
await setInput('.modal .form-grid input', 1, 'Low back pain, right leg');
await setInput('.modal .form-grid input', 2, 'Lumbar disc prolapse');
await clickText('Save visit', '.m-foot button'); await sleep(1000);
await shot('v30-visit-card-after-save', true);
console.log('AFTER SAVE:', await p.evaluate(() => [...document.querySelectorAll('.exam-sum')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' || ')));

// 3. the printed prescription carries vitals and findings
await clickText('Prescription', '.timeline button'); await sleep(800);
await shot('v30-rx-desktop', true);
await p.keyboard.press('Escape'); await sleep(400);

// 4. phone width
await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/patients/p50'); await sleep(700);
await shot('v30-visit-card-mobile', true);
await clickText('New visit', '.card-h button'); await sleep(700);
await setInput('.vital input', 0, '128'); await setInput('.vital input', 1, '82');
await examToggle('Reflexes', 'bad');
await scrollExam(); await shot('v30-exam-mobile');
await modalBottom(); await shot('v30-exam-mobile-bottom');
await p.keyboard.press('Escape'); await sleep(400);

// 5. Arabic, desktop first then phone
await p.setViewport({ width: 1366, height: 900 });
await p.evaluate(() => localStorage.setItem('cdp-lang', 'ar')); await p.reload({ waitUntil: 'networkidle0' }); await sleep(2500);
await go('/patients/p50'); await sleep(700);
await shot('v30-visit-card-desktop-ar', true);
await clickText('زيارة جديدة', '.card-h button'); await sleep(700);
await fillExam();
await setInput('.modal textarea', 1, 'منعكس الكاحل الأيمن ضعيف، ورفع الساق المستقيمة إيجابي عند ٤٠ درجة.');
await scrollExam(); await shot('v30-exam-desktop-ar');
await modalBottom(); await shot('v30-exam-desktop-ar-bottom');
await p.keyboard.press('Escape'); await sleep(400);

await p.setViewport({ width: 393, height: 852, isMobile: true, deviceScaleFactor: 2 });
await go('/patients/p50'); await sleep(700);
await shot('v30-visit-card-mobile-ar', true);
await clickText('زيارة جديدة', '.card-h button'); await sleep(700);
await setInput('.vital input', 0, '128'); await setInput('.vital input', 1, '82');
await p.evaluate(() => { const rows = [...document.querySelectorAll('.exam-row')]; rows[3]?.querySelector('button.bad')?.click(); rows[5]?.querySelector('button.bad')?.click(); rows[0]?.querySelector('button.ok')?.click(); });
await scrollExam(); await shot('v30-exam-mobile-ar');
await p.keyboard.press('Escape'); await sleep(400);

// 6. Arabic prescription sheet
await p.setViewport({ width: 1366, height: 900 });
await go('/patients/p50'); await sleep(700);
await clickText('روشتة', '.timeline button'); await sleep(800);
await shot('v30-rx-desktop-ar', true);

console.log('ERRS', JSON.stringify(errs));
await br.close();
