/**
 * G6 (B225): the API that tests start on port 4000 (tests/helpers/apiServer.ts) listens on 127.0.0.1 only. src/index.ts
 * used to bind '0.0.0.0' always, so each test:all and e2e run on the Host opened the API to the LAN and Tailscale.
 * Measured from outside the API process: 127.0.0.1:4000 answers, every non-loopback IPv4 address of this machine is
 * refused, and on Windows netstat lists port 4000 as LISTENING on 127.0.0.1 only.
 * Needs TEST_DATABASE_URL like the other port-4000 tests (the API it starts reads that database).
 */
import './helpers/requireTestDb';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { startApiServer } from './helpers/apiServer';

const answers = (host: string) => new Promise<boolean>((resolve) => {
  const s = net.connect({ host, port: 4000, timeout: 3000 });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('timeout', () => { s.destroy(); resolve(false); });
  s.once('error', () => resolve(false));
});

(async () => {
  // Interface names only in the output: the addresses are this machine's LAN and Tailscale ones.
  const outside = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
    (list || []).filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address })));
  assert.ok(outside.length, 'this machine has no non-loopback IPv4 address to try the API from');
  const stop = await startApiServer();
  try {
    const loopback = await answers('127.0.0.1');
    const open: string[] = [];
    for (const o of outside) if (await answers(o.address)) open.push(o.name);
    const listening = process.platform === 'win32'
      ? spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout.split(/\r?\n/)
        .filter((l) => /^\s*TCP\s/.test(l) && /\sLISTENING\s/.test(l)).map((l) => l.trim().split(/\s+/)[1]).filter((a) => /:4000$/.test(a))
      : null;
    console.log(`127.0.0.1:4000 ${loopback ? 'answers' : 'does not answer'}; answering on ${open.length}/${outside.length} other interfaces (${open.join(', ') || 'none'}); netstat LISTENING on 4000: ${listening ? listening.join(', ') || 'none' : 'not checked'}`);
    assert.equal(loopback, true, '127.0.0.1:4000 must answer');
    assert.deepEqual(open, [], `the test API must not answer on: ${open.join(', ')}`);
    if (listening) assert.deepEqual([...new Set(listening)], ['127.0.0.1:4000'], `netstat must show 127.0.0.1:4000 only, not ${listening.join(', ')}`);
    console.log('✅ PASS: the test API listens on 127.0.0.1:4000 only');
  } finally {
    stop();
  }
})().catch((error) => { console.error(`❌ FAIL: ${error.message}`); process.exit(1); });
