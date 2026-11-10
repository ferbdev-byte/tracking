#!/usr/bin/env node
'use strict';
/**
 * Áp dụng file Excel chấm công MINH HỌA (demo-timesheet.cjs) vào kỳ nháp tháng hiện tại, QUA GIAO DIỆN web thử nghiệm cục bộ
 * (đúng các bước người dùng làm: Lập & gửi lương → Bắt đầu · Tải Excel chấm công → Áp dụng vào bảng công), để ảnh chi tiết kỳ
 * lương có ngày công, giờ tăng ca và khoản lương. Chạy lại được: lần sau chỉ cập nhật lại cùng số liệu.
 *
 *   node scripts/visual-guides/demo-payroll.cjs        # web 3001 + API 4001 đang chạy; PLAYWRIGHT_CORE như capture.cjs
 */
const os = require('node:os');
const path = require('node:path');
const { build } = require('./demo-timesheet.cjs');
const cfg = require('../../apps/api-server/scripts/e2e-local.seed.example.json');
const BASE = `http://localhost:${cfg.webAdmin.port}`;
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

(async () => {
  const vn = new Date(Date.now() + 7 * 3600e3);
  const file = await build(path.join(os.tmpdir(), 'bang-cham-cong-minh-hoa.xlsx'), vn.getUTCMonth() + 1, vn.getUTCFullYear());
  const auth = await fetch(`http://127.0.0.1:${cfg.api.port}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'superadmin', password: cfg.password }) }).then((r) => r.json());
  if (!auth.token) throw new Error('đăng nhập thử nghiệm thất bại');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
    await page.goto(BASE + '/login');
    await page.evaluate((t) => localStorage.setItem('admin_jwt_token', t), auth.token);
    await page.goto(BASE + '/timesheets?tab=payroll', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.locator('button:has-text("Bắt đầu · Tải Excel chấm công")').click({ timeout: 30000 });
    await page.locator('input[type=file]').first().setInputFiles(file);
    await page.locator('button:has-text("Áp dụng vào bảng công")').click({ timeout: 30000 });
    // Kỳ nháp đã có phiếu (seed e2e) nên web hỏi lại trước khi cập nhật ngày công.
    const confirm = page.locator('button:has-text("Xác nhận cập nhật")');
    if (await confirm.isVisible({ timeout: 5000 }).catch(() => false)) await confirm.click();
    const done = page.locator('text=/Nhập chấm công thành công[^.]*\\./').first();
    await done.waitFor({ state: 'visible', timeout: 30000 });
    console.log(`[guide-demo] ${(await done.innerText()).trim()}`);
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('[guide-demo] lỗi:', e.message.split('\n')[0]); process.exit(1); });
