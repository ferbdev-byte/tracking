#!/usr/bin/env node
/**
 * Chạy `prisma migrate deploy` trong bước build, CHỈ trên Render (biến RENDER do Render đặt).
 * Lý do: nếu migration lỗi thì build lỗi, Render giữ nguyên bản API đang chạy — không bao giờ có lúc
 * code mới chạy trên cơ sở dữ liệu chưa nâng cấp. Ở máy dev / CI (không có RENDER) script không làm gì.
 */
const { spawnSync } = require('node:child_process');
if (!process.env.RENDER) {
  console.log('[render-migrate] không phải Render: bỏ qua migrate.');
  process.exit(0);
}
const r = spawnSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status === null ? 1 : r.status);
