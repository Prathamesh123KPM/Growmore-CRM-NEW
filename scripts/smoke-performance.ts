import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = process.cwd();
const fixture = await mkdtemp(path.join(tmpdir(), 'crm-perf-smoke-'));
await mkdir(path.join(fixture, 'data'));
await writeFile(path.join(fixture, 'data/leads.json'), JSON.stringify([
  { id: 'perf_a', name: 'Zebra', seqNumber: 1, status: 'New Lead', createdAt: new Date().toISOString(), assignedStaffId: 'emp_1' },
  { id: 'perf_b', name: 'Alpha', seqNumber: 2, status: 'Prospect', createdAt: new Date().toISOString(), assignedStaffId: 'emp_1' },
  { id: 'perf_c', name: 'Middle', seqNumber: 3, status: 'Prospect', createdAt: new Date().toISOString(), assignedStaffId: 'emp_1' }
]));
await writeFile(path.join(fixture, 'data/routing_rules.json'), '[]');
await symlink(path.join(root, 'dist'), path.join(fixture, 'dist'));
const port = 3187;
const base = `http://127.0.0.1:${port}`;
const headers = { 'x-user-id': 'emp_1', 'x-user-role': 'Super Admin', 'content-type': 'application/json' };
const child = spawn(process.execPath, [path.join(root, 'dist/server.mjs')], {
  cwd: fixture, env: { ...process.env, NODE_ENV: 'production', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
});
let output = '';
child.stdout.on('data', chunk => { output += chunk; });
child.stderr.on('data', chunk => { output += chunk; });
const streams: AbortController[] = [];
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { ready = (await fetch(`${base}/api/health`)).ok; } catch {}
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, output);
  assert.equal((await fetch(base)).status, 200);
  assert.equal((await fetch(`${base}/api/bugs`)).status, 403);
  const query = async (suffix: string) => {
    const response = await fetch(`${base}/api/leads?${suffix}`, { headers });
    assert.equal(response.status, 200);
    return response.json();
  };
  const cachedResponse = await fetch(`${base}/api/leads?sortBy=name&pageSize=1`, { headers });
  const initialEtag = cachedResponse.headers.get('etag')!;
  assert.ok(initialEtag);
  assert.equal((await fetch(`${base}/api/leads?sortBy=name&pageSize=1`, {
    headers: { ...headers, 'if-none-match': initialEtag }
  })).status, 304);
  const first = await query('sortBy=name&pageSize=1');
  assert.equal(first.total, 3);
  assert.equal(first.leads[0].id, 'perf_b');
  assert.equal((await query('sortBy=name&pageSize=1&page=2')).leads[0].id, 'perf_c');
  assert.equal((await query('search=Alpha&status=Prospect')).total, 1);
  const readers = await Promise.all([0, 1].map(async () => {
    const controller = new AbortController(); streams.push(controller);
    const response = await fetch(`${base}/api/events`, { headers, signal: controller.signal });
    assert.equal(response.status, 200);
    return response.body!.getReader();
  }));
  const eventChecks = readers.map(async reader => {
    let buffer = '';
    while (!buffer.includes('LEAD_UPDATED')) {
      const next = await reader.read();
      if (next.done) throw new Error('SSE closed before update');
      buffer += new TextDecoder().decode(next.value);
    }
    assert.ok(buffer.includes('perf_a'));
  });
  const update = await fetch(`${base}/api/leads/update`, { headers, method: 'POST', body: JSON.stringify({ lead: { id: 'perf_a', name: 'Aardvark', status: 'Contacted' } }) });
  assert.equal(update.status, 200);
  await Promise.race([Promise.all(eventChecks), new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('SSE delivery timeout')), 3000); timer.unref();
  })]);
  const changedResponse = await fetch(`${base}/api/leads?sortBy=name&pageSize=1`, {
    headers: { ...headers, 'if-none-match': initialEtag }
  });
  assert.equal(changedResponse.status, 200);
  assert.notEqual(changedResponse.headers.get('etag'), initialEtag);
  const after = await query('sortBy=name&pageSize=1');
  assert.equal(after.leads[0].id, 'perf_a', 'Sorted cache must invalidate after writes');
  assert.equal((await query('search=Aardvark&status=Contacted')).total, 1);
  const metrics = await fetch(`${base}/api/metrics/shared`, { headers });
  assert.equal(metrics.status, 200);
  console.log('PASS: production startup, static shell, unauthorized access, pagination, conditional caching and write invalidation, combined filters, update persistence, sort invalidation, two SSE clients, metrics response. Temporary fixtures only.');
} finally {
  streams.forEach(controller => controller.abort());
  child.kill('SIGTERM');
  await new Promise<void>(resolve => child.exitCode !== null ? resolve() : child.once('exit', () => resolve()));
  await rm(fixture, { recursive: true, force: true });
}
