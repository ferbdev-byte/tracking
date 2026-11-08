#!/usr/bin/env node
'use strict';
/**
 * Kế toán ảo (09/11/2026): làm thật các việc của kế toán trên web THỬ NGHIỆM CỤC BỘ — đúng các bước của 11 video hướng dẫn
 * (scripts/video-guides/accounting.cjs), thêm "Ứng lương có ghi chú" và "Quyền của kế toán" — rồi kiểm kết quả từng việc qua
 * API (tài khoản, người giữ, số dư đầu, biến động đã xác nhận, khoản chi, ghi nhanh, tạm ứng và quyết toán, công nợ và đã trả,
 * ứng lương, chặn quyền). Không bao giờ chạy trên production: chỉ nhận web ở localhost.
 *
 * Thường chạy bằng scripts/ui-checks/run-accountant-bot.cjs (tự dựng database mới, chạy web và API thử, dọn dẹp).
 * Chạy riêng khi web + API thử đã chạy trên database MỚI đã seed:
 *   PLAYWRIGHT_CORE=<...>/node_modules/playwright-core node scripts/ui-checks/accountant-bot.cjs [thư-mục-báo-cáo]
 * Thoát mã 0 khi mọi việc đạt, 1 khi có việc không đạt. Báo cáo: report.md + results.json + ảnh lúc lỗi.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '../..');
const cfg = require(path.join(root, 'apps/api-server/scripts/e2e-local.seed.example.json'));
const BASE = `http://localhost:${cfg.webAdmin.port}`;
const API = `http://127.0.0.1:${cfg.api.port}/api/v1`;
const OUT = process.argv[2] || path.join(root, 'scratch/accountant-bot', new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 16).replace(/[:T]/g, '-'));
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { lessons } = require(path.join(root, 'scripts/video-guides/accounting.cjs'));

const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const month = () => vnToday().slice(0, 7);
const NOTE = 'Kế toán ảo: ứng giữa tháng';

// ── API (local test hosts only, see BASE/API above)
const tokens = {};
async function login(user) {
  if (tokens[user]) return tokens[user];
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: cfg.password }) });
  const j = await r.json().catch(() => ({}));
  if (!j.token) throw new Error(`đăng nhập thử thất bại: ${user} (${r.status})`);
  return (tokens[user] = j.token);
}
const raw = (user) => async (method, p, body) => {
  const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${await login(user)}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const api = (user) => async (method, p, body) => {
  const r = await raw(user)(method, p, body);
  if (r.status >= 400) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`);
  return r.json;
};
const owner = api('superadmin'), accountant = api('accountant');
const list = (j) => j.data || j.accounts || j;
const account = async (name) => (list(await owner('GET', '/accounting/accounts'))).find((a) => a.name === name);
const entry = async (module, search) => {
  const j = await accountant('GET', `/accounting/entries?module=${module}&filter=ALL&month=${month()}&search=${encodeURIComponent(search)}`);
  const row = (j.data || []).find((e) => e.title.includes(search) || (e.party || '').includes(search));
  assert.ok(row, `không thấy hồ sơ "${search}"`);
  return row;
};

// ── What each job must have produced (read back through the API, not from the screen)
const CHECKS = {
  'them-tk-ke-toan': async () => {
    const a = await account('ACB kế toán');
    assert.ok(a, 'có tài khoản ACB kế toán');
    assert.equal(a.bookTreatment, 'COMPANY'); assert.equal(a.holderType, 'PERSONAL'); assert.equal(a.accountLast4, '4321');
  },
  'them-tk-cap-tien': async () => { assert.equal((await account('ACB Lê Thanh Duy'))?.bookTreatment, 'FUNDING_SOURCE'); },
  'giao-nguoi-giu': async () => {
    const me = await accountant('GET', '/auth/me');
    const id = me.id || me.user?.id || me.data?.id;
    assert.equal((await account('ACB kế toán')).keeperUserId, id, 'kế toán giữ ACB kế toán');
  },
  'so-du-dau': async () => {
    const a = await account('ACB kế toán');
    assert.ok(a.openingDate, 'đã có ngày bắt đầu theo dõi'); assert.equal(Number(a.openingBalance), 10000000);
  },
  'doi-chieu-tuan': async ({ page }) => { assert.match(await page.locator('main').innerText(), /Khớp|Lệch/); },
  'hom-nay': async () => { assert.ok(Array.isArray((await accountant('GET', '/accounting/tasks')).groups)); },
  'xac-nhan-bien-dong': async () => {
    const feed = await accountant('GET', '/accounting/bank/feed');
    for (const t of ['CK CAY XANG', 'UBND XA BINH HOA', 'PHI SMS BANKING']) {
      const l = feed.lines.find((x) => (x.description || '').includes(t));
      assert.ok(l, `có dòng ${t}`); assert.equal(l.state, 'DONE', `${t} đã xác nhận`);
    }
  },
  'ghi-khoan-chi': async () => {
    const e = await entry('cash', 'Mua dây đai và bao jumbo');
    assert.equal(e.kind, 'EXPENSE'); assert.equal(Number(e.amount), 850000); assert.equal(e.status, 'APPROVED'); assert.equal(Number(e.paid), 850000, 'đã chi đủ');
  },
  'ghi-nhanh': async () => {
    const e = await entry('cash', 'dầu máy cắt sắt');
    assert.equal(e.kind, 'EXPENSE'); assert.equal(Number(e.amount), 350000);
  },
  'ung-tien': async () => {
    const e = await entry('advances', 'Dầu xe và vé cầu');
    assert.equal(Number(e.amount), 2000000); assert.equal(Number(e.paid), 2000000, 'đã đưa tiền'); assert.equal(Number(e.expensed), 1850000, 'đã quyết toán 1.850.000 đ');
  },
  'cong-no': async () => {
    const e = await entry('debts', 'Thuê xe chở bao bì');
    assert.equal(e.kind, 'PAYABLE'); assert.equal(Number(e.amount), 4500000); assert.equal(Number(e.paid), 2000000, 'đã trả 2.000.000 đ, còn nợ 2.500.000 đ');
  },
};

// ── Jobs that are not in the videos
const tab = (h, name) => h.page.getByRole('navigation', { name: 'Kế toán' }).locator('a,button').filter({ hasText: name }).first();
const EXTRA = [
  {
    id: 'ung-luong', title: 'Ứng lương có ghi chú, rồi ghi đã chuyển khoản', as: 'accountant', start: '/accounting', ready: '[aria-label="Việc chính hôm nay"]',
    steps: [
      { text: 'Mở Ứng và công nợ › Ứng lương', run: async (h) => { await h.click(tab(h, 'Ứng và công nợ'), 1500); await h.click(h.page.getByRole('button', { name: 'Ứng lương', exact: true }).first(), 1500); await h.page.getByRole('heading', { name: 'Ứng lương mới' }).waitFor(); } },
      { text: 'Nhập 1.500.000 đ cho người đầu tiên và ghi chú, bấm Xác nhận', run: async (h) => {
        const amount = h.page.getByLabel(/^Số tiền ứng cho /).first();
        h.state.employee = (await amount.getAttribute('aria-label')).replace('Số tiền ứng cho ', '');
        await h.fill(amount, '1500000');
        await h.fill(h.page.getByPlaceholder('Ví dụ: ứng giữa tháng 11'), NOTE);
        await h.click(h.page.getByRole('button', { name: /^Xác nhận ứng lương / }), 1500);
        await h.page.getByText(/^Đã ghi nhận \d+ khoản ứng lương/).waitFor({ timeout: 20000 });
      } },
      { text: 'Ở danh sách: bấm Đã chuyển khoản, chọn tài khoản nếu được hỏi, Xác nhận đã chuyển', run: async (h) => {
        const row = h.page.getByRole('row').filter({ hasText: h.state.employee }).filter({ hasText: NOTE });
        await h.click(row.getByRole('button', { name: 'Đã chuyển khoản' }), 800);
        const from = h.page.getByLabel('Từ tài khoản');
        if (await from.isVisible().catch(() => false)) await from.selectOption({ index: 1 });
        await h.click(h.page.getByRole('button', { name: 'Xác nhận đã chuyển' }), 1500);
        await h.page.getByText(/^Đã ghi chuyển khoản /).waitFor({ timeout: 20000 });
      } },
    ],
    check: async ({ state }) => {
      const rows = (await accountant('GET', `/accounting/salary-advances?month=${month()}`)).data;
      const a = rows.find((r) => r.note === NOTE && r.employeeName === state.employee);
      assert.ok(a, 'có khoản ứng lương kèm ghi chú'); assert.equal(Number(a.amount), 1500000); assert.ok(['TRANSFERRED', 'RECONCILED'].includes(a.state), `đã ghi chuyển khoản (${a.state})`);
    },
  },
  {
    id: 'quyen-ke-toan', title: 'Kế toán không vào được phần của chủ', as: 'accountant', start: '/accounting', ready: '[aria-label="Việc chính hôm nay"]',
    steps: [
      { text: 'Thanh Kế toán không có Tiền công ty và Thiết lập', run: async (h) => {
        const nav = await h.page.getByRole('navigation', { name: 'Kế toán' }).innerText();
        assert.ok(!nav.includes('Tiền công ty') && !nav.includes('Thiết lập'), nav.replace(/\s+/g, ' ').slice(0, 200));
      } },
    ],
    check: async () => {
      const r = raw('accountant');
      assert.equal((await r('POST', '/accounting/accounts', { name: 'TK lạ', type: 'BANK' })).status, 403, 'không thêm được tài khoản');
      assert.equal((await r('GET', '/accounting/cashbook')).status, 403, 'không xem được sổ quỹ ngân hàng');
      assert.equal((await r('GET', '/bank-integration/connections')).status, 403, 'không xem được kết nối ngân hàng');
      const accts = list(await accountant('GET', '/accounting/accounts'));
      assert.ok(accts.every((a) => a.openingBalance == null || a.openingBalance === undefined), 'không thấy số dư');
    },
  },
];

function helper(page) {
  const loc = (l) => (typeof l === 'string' ? page.locator(l) : l).first();
  const ready = async (l) => { const el = loc(l); await el.waitFor({ state: 'visible', timeout: 20000 }); await el.scrollIntoViewIfNeeded(); return el; };
  return {
    page, state: {},
    async go(url, sel = 'h1') { await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.locator(sel).first().waitFor({ state: 'visible', timeout: 180000 }); await page.keyboard.press('Shift').catch(() => {}); await page.waitForTimeout(500); },
    async point(l) { await ready(l); },
    async click(l, settle = 600) { const el = await ready(l); await el.click(); await page.waitForTimeout(Math.min(settle, 2000)); },
    async type(l, text) { const el = await ready(l); await el.click(); await el.fill(''); await el.pressSequentially(text, { delay: 15 }); await page.waitForTimeout(250); },
    async fill(l, v) { const el = await ready(l); await el.fill(v); await page.waitForTimeout(250); },
    async select(l, label) { const el = await ready(l); await el.selectOption({ label }); await page.waitForTimeout(300); },
    async check(l) { const el = await ready(l); await el.check(); await page.waitForTimeout(200); },
  };
}

async function runJob(browser, job, check) {
  const started = Date.now();
  const token = await login(job.as);
  const seen = ['finance-home', 'entry-list', 'entry-detail'].map((t) => ({ name: `fp_guide_v1:${job.as}:${t}`, value: JSON.stringify({ seenVersion: 99 }) }));
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [{ name: 'admin_jwt_token', value: token }, ...seen] }] } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
  const h = helper(page);
  let step = '(mở trang)';
  try {
    if (job.before) await job.before({ owner, accountant });
    await h.go(job.start, job.ready || 'h1');
    for (const [i, s] of job.steps.entries()) { step = `bước ${i + 1}: ${s.text}`; await s.run(h); }
    step = 'kiểm kết quả';
    if (check) await check({ page, state: h.state });
    return { id: job.id, title: job.title, who: job.as, ok: true, seconds: Math.round((Date.now() - started) / 1000), pageErrors: errors };
  } catch (e) {
    const shot = path.join(OUT, `loi-${job.id}.png`);
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    return { id: job.id, title: job.title, who: job.as, ok: false, seconds: Math.round((Date.now() - started) / 1000), failedAt: step, error: String(e.message).split('\n')[0].slice(0, 300), screenshot: path.basename(shot), pageErrors: errors };
  } finally { await ctx.close().catch(() => {}); }
}

(async () => {
  if (new URL(BASE).hostname !== 'localhost') throw new Error('Kế toán ảo chỉ chạy trên web thử nghiệm cục bộ.');
  const ping = await fetch(`${BASE}/login`).catch(() => null);
  if (!ping || !ping.ok) { console.error(`Web thử nghiệm chưa chạy ở ${BASE}.`); process.exit(2); }
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  for (const job of [...lessons, ...EXTRA]) {
    const r = await runJob(browser, job, job.check || CHECKS[job.id]);
    results.push(r);
    console.log(`${r.ok ? '✓' : '✗'} ${r.title} (${r.seconds}s)${r.ok ? '' : ` — ${r.failedAt}: ${r.error}`}`);
  }
  await browser.close();
  const passed = results.filter((r) => r.ok).length;
  const lines = [
    `# Kế toán ảo — ${vnToday()}`, '',
    `Web thử nghiệm ${BASE}, tài khoản kế toán thử và SUPER_ADMIN thử (xem e2e-local.seed.example.json). **${passed}/${results.length} việc đạt.**`, '',
    '| Việc | Ai làm | Kết quả | Thời gian |', '| --- | --- | --- | --- |',
    ...results.map((r) => `| ${r.title} | ${r.who === 'superadmin' ? 'Chủ' : 'Kế toán'} | ${r.ok ? 'Đạt' : `**Không đạt** — ${r.failedAt}: ${r.error} (ảnh ${r.screenshot})`} | ${r.seconds}s |`),
    '', results.some((r) => r.pageErrors.length) ? `Lỗi JavaScript trên trang: ${results.filter((r) => r.pageErrors.length).map((r) => `${r.id}: ${r.pageErrors.join('; ')}`).join(' · ')}` : 'Không có lỗi JavaScript trên trang.',
  ];
  fs.writeFileSync(path.join(OUT, 'report.md'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${passed}/${results.length} việc đạt. Báo cáo: ${path.join(OUT, 'report.md')}`);
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
