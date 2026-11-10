#!/usr/bin/env node
'use strict';
/**
 * Chụp ảnh hướng dẫn bằng hình ảnh từ web THỬ NGHIỆM CỤC BỘ (không bao giờ production) và đánh dấu chỗ bấm
 * (khung cam + số thứ tự + nhãn ngắn). Ảnh lưu vào apps/web-admin/public/guides/<phần>/, rồi cập nhật width/height
 * của đúng bước trong các file nội dung hướng dẫn (*.json) dùng ảnh đó.
 *
 * Chuẩn bị (một lần mỗi ngày chụp):
 *   DB thử nghiệm phải dựng từ migration (`setup` của dev-e2e-local.cjs dùng db push nên thiếu bảng của các migration sau
 *   20261108, trang Kế toán sẽ báo lỗi). Trong apps/api-server, với DB e2e trống:
 *     node scripts/dev-e2e-local.cjs run node scripts/safe-prisma.js migrate deploy
 *     node scripts/dev-e2e-local.cjs run npx prisma generate
 *     node scripts/dev-e2e-local.cjs seed
 *   node apps/api-server/scripts/dev-e2e-local.cjs                          # API thử nghiệm cổng 4001 (Postgres docker tracking_e2e)
 *   node apps/web-admin/scripts/dev-e2e-local.cjs                           # web thử nghiệm cổng 3001
 *   node apps/api-server/scripts/dev-e2e-local.cjs run node ../../scripts/visual-guides/demo-data.cjs   # ca/GPS/ảnh hôm nay
 *   node scripts/visual-guides/demo-accounting.cjs                          # khoản chuyển khoản cho Sổ quỹ ACB, hồ sơ chờ ghi tiền, sao kê
 *   node scripts/visual-guides/demo-payroll.cjs                             # áp dụng Excel chấm công minh họa vào kỳ nháp
 *
 * Chụp:
 *   node scripts/visual-guides/capture.cjs                 # tất cả
 *   node scripts/visual-guides/capture.cjs accounting      # chỉ phần có tên/đường dẫn ảnh chứa "accounting"
 *
 * Cần playwright-core (không nằm trong dependencies của repo): `npm i playwright-core` ở một thư mục tạm rồi đặt
 * PLAYWRIGHT_CORE=<thư mục đó>/node_modules/playwright-core. Trình duyệt: Chrome đã cài trên máy (channel "chrome").
 *
 * Bảng điều khiển và Thư viện ảnh chỉ có dữ liệu trong khung giờ GPS (07:30–11:30, 13:00–17:30 giờ Việt Nam). Chụp ngoài
 * khung giờ đó thì chạy API, demo-data.cjs và file này với cùng một giờ giả: xem scripts/visual-guides/fake-clock.cjs.
 * Chạy lại demo-data.cjs NGAY TRƯỚC khi chụp "dashboard": điểm GPS cũ hơn vài phút sẽ hiện là "Trễ tín hiệu".
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const web = path.join(root, 'apps/web-admin');
const cfg = require(path.join(root, 'apps/api-server/scripts/e2e-local.seed.example.json'));
const BASE = `http://localhost:${cfg.webAdmin.port}`;
const { chromium } = (() => {
  try { return require(process.env.PLAYWRIGHT_CORE || 'playwright-core'); } catch {
    console.error('Thiếu playwright-core. Xem hướng dẫn ở đầu file scripts/visual-guides/capture.cjs.');
    process.exit(2);
  }
})();

const VIEWPORT = { width: 1280, height: 800 };
/** Chủ đề GuidePanel tự mở lần đầu: đánh dấu đã xem để ảnh không bị che. */
const SEEN_TOPICS = ['finance-home', 'entry-list', 'entry-detail'];
/** Giờ giả cho trình duyệt (mili giây lệch so với giờ thật), cùng số với API: xem fake-clock.cjs. 0 = giờ thật. */
const CLOCK_OFFSET = Number(process.env.GUIDE_CLOCK_OFFSET_MS || 0);
const { shiftDate } = require('./fake-clock.cjs');

function loadShots(filters) {
  const dir = path.join(__dirname, 'shots');
  const all = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.cjs')).sort()) {
    const { area, shots } = require(path.join(dir, file));
    for (const shot of shots) all.push({ ...shot, area, image: `/guides/${area}/${shot.file}` });
  }
  return filters.length ? all.filter((s) => filters.some((f) => s.image.includes(f))) : all;
}

/** Vẽ khung đánh dấu (position: fixed theo khung nhìn hiện tại). */
async function drawMarks(page, rects) {
  await page.evaluate((items) => {
    document.getElementById('fp-guide-marks')?.remove();
    const layer = document.createElement('div');
    layer.id = 'fp-guide-marks';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:"Be Vietnam Pro",Inter,system-ui,sans-serif';
    document.body.appendChild(layer); // gắn trước để đo được kích thước nhãn
    const vw = window.innerWidth, vh = window.innerHeight;
    const placed = [];
    const hits = (a, b) => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h;
    for (const r of items) {
      const box = document.createElement('div');
      box.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;border:3px solid #EA580C;border-radius:10px;box-shadow:0 0 0 4px rgba(234,88,12,.22),0 0 0 9999px rgba(15,23,42,${r.dim ? 0.18 : 0});box-sizing:border-box`;
      layer.appendChild(box);
      const badge = document.createElement('div');
      badge.textContent = String(r.n);
      badge.style.cssText = `position:absolute;left:${Math.max(2, r.x - 14)}px;top:${Math.max(2, r.y - 14)}px;width:28px;height:28px;border-radius:50%;background:#C2410C;color:#fff;font-size:15px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.3);border:2px solid #fff`;
      layer.appendChild(badge);
      if (r.label) {
        const pill = document.createElement('div');
        pill.textContent = `${r.n} · ${r.label}`;
        pill.style.cssText = 'position:absolute;max-width:300px;width:max-content;padding:5px 10px;border-radius:8px;background:#C2410C;color:#fff;font-size:13px;font-weight:600;line-height:1.35;box-shadow:0 2px 8px rgba(0,0,0,.25);white-space:normal';
        layer.appendChild(pill);
        const pw = pill.offsetWidth, ph = pill.offsetHeight;
        let left = r.x + 18, top = r.y - ph - 8;
        if (r.place === 'below' || top < 4) top = r.y + r.h + 8;
        if (r.place === 'right') { left = r.x + r.w + 10; top = r.y + r.h / 2 - ph / 2; }
        if (r.place === 'left') { left = r.x - pw - 10; top = r.y + r.h / 2 - ph / 2; }
        if (r.place === 'inside') { left = r.x + 20; top = r.y + 10; }
        if (r.place === 'inside-bottom') { left = r.x + 20; top = r.y + r.h - ph - 14; }
        left += r.dx || 0; top += r.dy || 0;
        const spot = { left: Math.min(Math.max(4, left), vw - pw - 6), top: Math.min(Math.max(4, top), vh - ph - 4), w: pw, h: ph };
        for (let i = 0; i < 12 && placed.some((p) => hits(spot, p)); i++) spot.top += ph + 4; // không đè nhãn trước
        placed.push(spot);
        pill.style.left = `${spot.left}px`;
        pill.style.top = `${spot.top}px`;
      }
    }
  }, rects);
}

async function locate(page, spec) {
  const loc = typeof spec === 'string' ? page.locator(spec) : spec;
  return loc.first();
}

async function capture(page, shot) {
  const helpers = {
    page,
    click: async (sel, opts) => { const l = await locate(page, sel); await l.click(opts); await page.waitForTimeout(500); },
    fill: async (sel, value) => { const l = await locate(page, sel); await l.fill(value); },
    wait: (ms) => page.waitForTimeout(ms),
    waitFor: async (sel, timeout = 15000) => { const l = await locate(page, sel); await l.waitFor({ state: 'visible', timeout }); },
    scroll: async (sel) => { const l = await locate(page, sel); await l.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); },
  };
  await page.setViewportSize(shot.viewport || VIEWPORT);
  if (shot.url) {
    await page.goto(BASE + shot.url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(shot.settle ?? 1800);
  }
  if (shot.waitFor) await helpers.waitFor(shot.waitFor, 30000);
  const firstLine = (e) => String(e.message).split(/\r?\n/)[0];
  if (shot.prepare) await shot.prepare(helpers).catch((e) => { throw new Error(`chuẩn bị lỗi: ${firstLine(e)}`); });
  await page.evaluate(() => document.getElementById('fp-guide-marks')?.remove());
  const rects = [];
  let n = 0;
  for (const m of shot.marks || []) {
    n = m.n ?? n + 1;
    const l = await locate(page, m.at);
    if (rects.length === 0 && m.scroll !== false) await l.scrollIntoViewIfNeeded().catch(() => {});
    const b = await l.boundingBox({ timeout: 8000 }).catch((e) => { throw new Error(`không thấy "${m.at}" (${firstLine(e)})`); });
    if (!b) throw new Error(`${shot.image}: không thấy "${m.at}"`);
    const vp = page.viewportSize();
    if (b.y < 0 || b.x < 0 || b.y + b.height > vp.height + 2 || b.x + b.width > vp.width + 2) throw new Error(`khung "${m.at}" nằm ngoài khung nhìn (${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}×${Math.round(b.height)})`);
    const pad = m.pad ?? 4;
    rects.push({ x: b.x - pad, y: b.y - pad, w: b.width + pad * 2, h: b.height + pad * 2, n, label: m.label, place: m.place, dx: m.dx, dy: m.dy, dim: false });
  }
  await page.waitForTimeout(250);
  await drawMarks(page, rects);
  let clip;
  if (shot.clip) {
    const box = shot.clip.at ? await (await locate(page, shot.clip.at)).boundingBox() : shot.clip;
    if (!box) throw new Error(`${shot.image}: không thấy vùng cắt`);
    const pad = shot.clip.pad ?? 16;
    const vp = page.viewportSize();
    const x = Math.max(0, Math.floor(box.x - pad)), y = Math.max(0, Math.floor(box.y - pad));
    clip = { x, y, width: Math.min(vp.width - x, Math.ceil(box.width + pad * 2)), height: Math.min(vp.height - y, Math.ceil(box.height + pad * 2)) };
  }
  const out = path.join(web, 'public', shot.image);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out, clip, animations: 'disabled' });
  await page.evaluate(() => document.getElementById('fp-guide-marks')?.remove());
  if (shot.cleanup) await shot.cleanup(helpers).catch(() => page.keyboard.press('Escape'));
  const buf = fs.readFileSync(out);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function contentFiles() {
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/GuideContent\.json$|[\\/]guide[\\/]visual[\\/][^\\/]+\.json$/.test(p)) found.push(p);
    }
  };
  walk(path.join(web, 'src'));
  return found;
}

/** Chỉ sửa hai số width/height của bước dùng ảnh đó; phần còn lại của file (định dạng, kiểu xuống dòng) giữ nguyên. */
function updateSizes(sizes) {
  for (const file of contentFiles()) {
    const before = fs.readFileSync(file, 'utf8');
    let text = before;
    for (const [image, size] of Object.entries(sizes)) {
      const step = new RegExp(`("image":\\s*"${image.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[\\s\\S]*?"width":\\s*)\\d+([\\s\\S]*?"height":\\s*)\\d+`, 'g');
      text = text.replace(step, `$1${size.width}$2${size.height}`);
    }
    if (text !== before) fs.writeFileSync(file, text);
  }
}

(async () => {
  const shots = loadShots(process.argv.slice(2));
  if (!shots.length) { console.error('Không có ảnh nào khớp bộ lọc.'); process.exit(2); }
  const login = await fetch(`${BASE}/login`).catch(() => null);
  if (!login || !login.ok) { console.error(`Web thử nghiệm chưa chạy ở ${BASE}.`); process.exit(2); }
  // --lang: ô ngày, ô tháng và nút chọn tệp của trình duyệt hiện tiếng Việt (10/11/2026, "Chọn tệp") như phần còn lại của trang
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--lang=vi-VN'] });
  const contexts = {};
  const pageFor = async (user) => {
    if (contexts[user]) return contexts[user];
    const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce' });
    await ctx.addInitScript((topics) => {
      const hide = () => { if (document.getElementById('fp-guide-hide')) return; const s = document.createElement('style'); s.id = 'fp-guide-hide'; s.textContent = 'nextjs-portal{display:none!important}*{caret-color:transparent!important}'; (document.head || document.documentElement).appendChild(s); };
      document.addEventListener('DOMContentLoaded', hide);
      try {
        const token = localStorage.getItem('admin_jwt_token') || sessionStorage.getItem('admin_jwt_token') || '';
        const name = token ? JSON.parse(atob(token.split('.')[1])).username : '';
        for (const t of topics) if (name) localStorage.setItem(`fp_guide_v1:${name}:${t}`, JSON.stringify({ seenVersion: 99 }));
      } catch { /* chưa đăng nhập */ }
    }, SEEN_TOPICS);
    if (CLOCK_OFFSET) await ctx.addInitScript(shiftDate, CLOCK_OFFSET);
    const page = await ctx.newPage();
    // Đăng nhập qua API thử nghiệm cục bộ rồi đặt token (điền form trước khi trang sẵn sàng sẽ bị React xóa).
    const auth = await fetch(`http://127.0.0.1:${cfg.api.port}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: cfg.password }) }).then((r) => r.json());
    if (!auth.token) throw new Error('đăng nhập thử nghiệm thất bại: ' + user);
    await page.goto(BASE + '/login');
    await page.evaluate((t) => localStorage.setItem('admin_jwt_token', t), auth.token);
    contexts[user] = page;
    return page;
  };
  const sizes = {};
  let failed = 0;
  for (const shot of shots) {
    try {
      const page = await pageFor(shot.as || 'superadmin');
      sizes[shot.image] = await capture(page, shot);
      console.log(`✓ ${shot.image} ${sizes[shot.image].width}×${sizes[shot.image].height}`);
    } catch (e) {
      failed++;
      console.error(`✗ ${shot.image}: ${e.message.split('\n')[0]}`);
    }
  }
  await browser.close();
  updateSizes(sizes);
  console.log(`Xong: ${Object.keys(sizes).length} ảnh, ${failed} lỗi.`);
  process.exit(failed ? 1 : 0);
})();
