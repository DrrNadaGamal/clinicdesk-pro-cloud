import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DB = '/tmp/api-probe.db';
for (const f of [DB, DB + '-wal', DB + '-shm']) { try { rmSync(f); } catch {} }
const srv = spawn('node', ['server/src/index.js'], { env: { ...process.env, PORT: '8791', CDP_DB: DB, CDP_DEBUG: '1', CDP_ORIGIN: 'http://localhost:4173' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stdout.on('data', (b) => process.stdout.write('OUT ' + b));
srv.stderr.on('data', (b) => { const s = String(b); if (!/ExperimentalWarning|trace-warnings/.test(s)) process.stdout.write('ERR ' + s); });
for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:8791/api/health')).ok) break; } catch {} await sleep(250); }
const j = async (p, opt) => { const r = await fetch('http://localhost:8791' + p, opt); return [r.status, await r.text()]; };
const [s1, b1] = await j('/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clinicName: 'C', name: 'N', email: 'a@b.co', password: 'pass1234' }) });
console.log('signup', s1, b1.slice(0, 120));
const tok = JSON.parse(b1).token;
const rec = (i) => ({ store: 'patients', id: 'p' + i, updatedAt: Date.now(), data: { id: 'p' + i, name: 'P' + i, phone: '0100', notes: 'x'.repeat(200) } });
for (const n of [1, 50, 400]) {
  const changes = Array.from({ length: n }, (_, i) => rec(i + n * 1000));
  const [s, b] = await j('/api/sync?since=0', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ device: 'dev-x', changes }) });
  console.log('push', n, '->', s, b.slice(0, 160));
}
const [s3, b3] = await j('/api/sync?since=0', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ device: 'dev-x', changes: [{ store: 'settings', id: 'main', updatedAt: Date.now(), data: { id: 'main', clinic: { name: 'C' } } }] }) });
console.log('settings push', s3, b3.slice(0, 200));
const [s4, b4] = await j('/api/sync?since=0', { method: 'GET', headers: { authorization: 'Bearer ' + tok } });
console.log('pull', s4, b4.slice(0, 160));
srv.kill();
