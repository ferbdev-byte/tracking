#!/usr/bin/env node
'use strict';
/**
 * web-admin against the local E2E api (see apps/api-server/scripts/dev-e2e-local.cjs).
 *   node apps/web-admin/scripts/dev-e2e-local.cjs      → `npm run dev -- -p <webAdmin.port>` with NEXT_PUBLIC_API_URL=http://127.0.0.1:<api.port>
 * Ports and the api URL come from apps/api-server/scripts/e2e-local.seed.example.json; cwd does not matter (the script chdirs itself).
 */
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const webRoot = path.resolve(__dirname, '..');
const cfg = require(path.resolve(webRoot, '..', 'api-server', 'scripts', 'e2e-local.seed.example.json'));
const win = process.platform === 'win32';
const apiUrl = `http://127.0.0.1:${cfg.api.port}`;
const port = String(cfg.webAdmin.port);

process.chdir(webRoot);
console.error(`[e2e] web-admin → http://127.0.0.1:${port}   NEXT_PUBLIC_API_URL=${apiUrl}`);
const args = ['run', 'dev', '--', '-p', port];
const opts = { cwd: webRoot, stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_API_URL: apiUrl, PORT: port, NODE_ENV: 'development' } };
// Windows: `.cmd` shims need a shell; one command string avoids DEP0190 (args are simple tokens).
const child = win ? spawn(['npm.cmd', ...args].join(' '), { ...opts, shell: true }) : spawn('npm', args, opts);
const stop = () => {
  if (win) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code === null ? 1 : code));
