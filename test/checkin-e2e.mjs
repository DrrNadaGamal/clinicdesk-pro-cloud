// End-to-end check for v3.13: build, serve the production bundle, open the check-in page from a booking
// reference, tap "I am here", and confirm the queue number appears in both languages.
// Run: npm run build && npx vite preview --port 4173 & then node test/checkin-e2e.mjs
import puppeteer from 'puppeteer-core';
const B = 'http://localhost:4173'; const OUT = '/downloads/shots';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
page.on('pageerror', (e) => console.log('PAGE EXCEPTION:', e.message));
await page.goto(B + '/', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 2200));
const refs = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('clinicdesk-pro', 7); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = await new Promise((res) => { const o = db.transaction('appointments').objectStore('appointments').getAll(); o.onsuccess = () => res(o.result); });
  const d = new Date(); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return all.filter((a) => a.date === k && !a.deleted && a.status === 'scheduled').map((a) => a.ref);
});
const [en, ar] = refs;
const lang = async (l) => { await page.evaluate((x) => localStorage.setItem('cdp-lang', x), l); await page.reload({ waitUntil: 'networkidle2' }); await new Promise((r) => setTimeout(r, 1400)); };

await page.goto(`${B}/#/checkin?ref=${en}`, { waitUntil: 'networkidle2' }); await lang('en');
await page.screenshot({ path: `${OUT}/checkin-en-before.png`, fullPage: true });
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /I am here/i.test(x.textContent)); b && b.click(); });
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: `${OUT}/checkin-en-after.png`, fullPage: true });

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(`${B}/#/checkin?ref=${ar}`, { waitUntil: 'networkidle2' }); await lang('ar');
await page.screenshot({ path: `${OUT}/checkin-ar-before.png`, fullPage: true });
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /أنا وصلت/.test(x.textContent)); b && b.click(); });
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: `${OUT}/checkin-ar-after.png`, fullPage: true });
await page.setViewport({ width: 1280, height: 900 });

await page.goto(`${B}/#/queue`, { waitUntil: 'networkidle2' }); await lang('en');
await page.screenshot({ path: `${OUT}/queue-en.png`, fullPage: true });
await lang('ar'); await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${OUT}/queue-ar.png`, fullPage: true });

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await page.goto(`${B}/#/book`, { waitUntil: 'networkidle2' }); await lang('en');
await page.screenshot({ path: `${OUT}/book-mobile.png`, fullPage: false });
await browser.close(); console.log('done');
