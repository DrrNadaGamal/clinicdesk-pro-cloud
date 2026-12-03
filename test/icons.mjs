import puppeteer from 'puppeteer-core'; import fs from 'fs';
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const svg = fs.readFileSync('public/icon.svg', 'utf8');
for (const n of [192, 512]) { const p = await br.newPage(); await p.setViewport({ width: n, height: n }); await p.setContent(`<body style="margin:0">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body>`); await p.screenshot({ path: `public/icon-${n}.png` }); }
await br.close();
