#!/usr/bin/env node
'use strict';
/**
 * Một lệnh cho Kế toán ảo (09/11/2026):
 *   1. tạo database thử MỚI p0test_bot_<giờ> trong container Docker tracking_ux_e2e (cổng 55439), dựng bằng migrate deploy, seed;
 *   2. tạm trỏ apps/api-server/scripts/e2e-local.seed.example.json vào database đó (API 4011, web 3011) — trả lại đúng từng byte
 *      ở cuối, kể cả khi lỗi;
 *   3. chạy API và web thử, chờ sẵn sàng, chạy scripts/ui-checks/accountant-bot.cjs, tắt hết.
 * Không đụng production: mọi thứ ở 127.0.0.1/localhost.
 *
 *   PLAYWRIGHT_CORE=<...>/node_modules/playwright-core node scripts/ui-checks/run-accountant-bot.cjs
 * Cần: Docker Desktop đang chạy, container tracking_ux_e2e, Chrome đã cài. Mất khoảng 6–8 phút.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const apiDir = path.join(root, 'apps/api-server');
const webDir = path.join(root, 'apps/web-admin');
const CFG = path.join(apiDir, 'scripts/e2e-local.seed.example.json');
const CONTAINER = 'tracking_ux_e2e', PG_PORT = 55439, API_PORT = 4011, WEB_PORT = 3011;
const stamp = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');
const DB = `p0test_bot_${stamp}`;
const OUT = path.join(root, 'scratch/accountant-bot', stamp);
const win = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} → mã ${r.status}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(url, label, seconds = 300) {
  for (let i = 0; i < seconds / 3; i++) {
    const r = await fetch(url).catch(() => null);
    if (r && r.status < 500) return;
    await sleep(3000);
  }
  throw new Error(`${label} chưa sẵn sàng sau ${seconds}s (${url})`);
}
function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (win) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGTERM');
}

(async () => {
  // the config must be the committed one: it is restored to these exact bytes at the end
  if (spawnSync('git', ['diff', '--quiet', '--', CFG], { cwd: root }).status !== 0) {
    console.error('e2e-local.seed.example.json đang có thay đổi chưa commit. Trả nó về bản gốc trước khi chạy.');
    process.exit(2);
  }
  const original = fs.readFileSync(CFG);
  let api, web, code = 2;
  try {
    run('docker', ['start', CONTAINER], { stdio: 'ignore' });
    for (let i = 0; i < 30 && spawnSync('docker', ['exec', CONTAINER, 'pg_isready', '-U', 'postgres'], { stdio: 'ignore' }).status !== 0; i++) await sleep(1000);
    run('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', '-c', `CREATE DATABASE ${DB}`]);

    let s = original.toString('utf8');
    const swaps = [['"container": "tracking_e2e",', `"container": "${CONTAINER}",`], ['"port": 55433,', `"port": ${PG_PORT},`], ['"name": "e2e",', `"name": "${DB}",`],
      ['@127.0.0.1:55433/e2e"', `@127.0.0.1:${PG_PORT}/${DB}"`], ['"port": 4001', `"port": ${API_PORT}`], ['"port": 3001', `"port": ${WEB_PORT}`]];
    for (const [a, b] of swaps) { if (s.split(a).length !== 2) throw new Error(`không tìm thấy đúng một chỗ "${a}" trong cấu hình`); s = s.replace(a, b); }
    fs.writeFileSync(CFG, s);

    console.log(`\n— Database ${DB}: migrate deploy + seed`);
    run('node', ['scripts/dev-e2e-local.cjs', 'run', 'node', 'scripts/safe-prisma.js', 'migrate', 'deploy'], { cwd: apiDir });
    run('node', ['scripts/dev-e2e-local.cjs', 'seed'], { cwd: apiDir });

    fs.mkdirSync(OUT, { recursive: true });
    const log = (name) => fs.openSync(path.join(OUT, name), 'w');
    api = spawn('node', ['scripts/dev-e2e-local.cjs'], { cwd: apiDir, stdio: ['ignore', log('api.log'), log('api.log')] });
    web = spawn('node', ['scripts/dev-e2e-local.cjs'], { cwd: webDir, stdio: ['ignore', log('web.log'), log('web.log')] });
    console.log('— Chờ API và web thử…');
    await waitFor(`http://127.0.0.1:${API_PORT}/health`, 'API');
    await waitFor(`http://localhost:${WEB_PORT}/login`, 'Web');

    console.log('— Kế toán ảo bắt đầu làm việc\n');
    code = spawnSync('node', [path.join(__dirname, 'accountant-bot.cjs'), OUT], { stdio: 'inherit', env: process.env }).status ?? 2;
  } catch (e) {
    console.error(`Lỗi: ${e.message}`);
  } finally {
    stop(api); stop(web);
    fs.writeFileSync(CFG, original);
    console.log(`\nĐã tắt API/web thử và trả lại cấu hình. Database ${DB} giữ lại để xem lỗi (xóa được bất cứ lúc nào).`);
  }
  process.exit(code);
})();
