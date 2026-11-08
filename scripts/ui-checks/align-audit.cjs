// Alignment audit of every Kế toán page on the LOCAL test web: controls (input, select, button) that sit on the same visual row
// must share their height and bottom edge, or at least their centre; text in a table row with a form control must sit on the
// control's centre line. Prints each problem with the page and the control; exit 0 always (it is a measuring tool).
//   PLAYWRIGHT_CORE=<...>/playwright-core node scripts/ui-checks/align-audit.cjs [shotsDir]   (web + API thử nghiệm phải đang chạy)
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '../..');
const cfg = require(path.join(root, 'apps/api-server/scripts/e2e-local.seed.example.json'));
const BASE = `http://localhost:${cfg.webAdmin.port}`;
const API = `http://127.0.0.1:${cfg.api.port}/api/v1`;
const { chromium } = require(process.env.PLAYWRIGHT_CORE);
const shots = process.argv[2];

async function token(u) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: cfg.password }) });
  return (await r.json()).token;
}

function measure() {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('placeholder') || (el.closest('label') && el.closest('label').textContent.trim().slice(0, 30)) || el.textContent.trim().slice(0, 30) || el.tagName + (el.type ? `[${el.type}]` : '')).replace(/\s+/g, ' ');
  const sel = 'main input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), main select, main .acct-btn, main textarea';
  const controls = [...document.querySelectorAll(sel)].filter(vis).filter((c) => !c.closest('table'));
  const groups = new Map();
  for (const c of controls) {
    let p = c.parentElement;
    while (p && p !== document.body) { const d = getComputedStyle(p).display; if ((d.includes('flex') || d.includes('grid')) && p.children.length >= 2) break; p = p.parentElement; }
    if (!p) continue;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(c);
  }
  const out = [];
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const rs = items.map((c) => ({ c, r: c.getBoundingClientRect() }));
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i].r, b = rs[j].r;
      if (rs[i].c.tagName === 'TEXTAREA' || rs[j].c.tagName === 'TEXTAREA') continue;
      const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlap < Math.min(a.height, b.height) * 0.4) continue; // not on the same row
      const dh = Math.abs(a.height - b.height), db = Math.abs(a.bottom - b.bottom), dc = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
      const ok = (dh <= 1.5 && db <= 1.5) || dc <= 1.5;
      if (!ok) out.push(`row: "${name(rs[i].c)}" (${Math.round(a.height)}px) vs "${name(rs[j].c)}" (${Math.round(b.height)}px): bottom Δ${Math.round(db)} centre Δ${Math.round(dc)}`);
    }
  }
  // tables: text beside a form control sits on the control's centre line
  for (const tr of document.querySelectorAll('main table tr')) {
    const ctl = [...tr.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, .acct-btn')].filter(vis)[0];
    if (!ctl) continue;
    const cc = (() => { const r = ctl.getBoundingClientRect(); return (r.top + r.bottom) / 2; })();
    for (const td of tr.children) {
      if (td.querySelector('input, select, button, .acct-btn')) continue;
      const range = document.createRange(); range.selectNodeContents(td);
      const first = [...range.getClientRects()].find((r) => r.height > 0);
      if (!first) continue;
      const lines = [...range.getClientRects()].filter((r) => r.height > 0);
      const top = Math.min(...lines.map((r) => r.top)), bottom = Math.max(...lines.map((r) => r.bottom));
      const d = Math.abs((top + bottom) / 2 - cc);
      if (d > 3) out.push(`table: "${td.textContent.trim().slice(0, 24)}" beside "${name(ctl)}": centre Δ${Math.round(d)}`);
    }
  }
  return [...new Set(out)];
}

(async () => {
  if (new URL(BASE).hostname !== 'localhost') throw new Error('local only');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let total = 0;
  for (const [user, pages] of [
    ['superadmin', ['/accounting', '/accounting/feed', '/accounting/data', '/accounting/contracts', '/accounting/money', '/accounting/cofounder', '/accounting/transparency', '/accounting/cashflow', '/accounting/worklist', '/accounting/bank', '/accounting/accounts', '/accounting/cashbook']],
    ['accountant', ['/accounting', '/accounting/feed', '/accounting/bank', '/accounting/data', '/accounting/contracts']],
  ]) {
    const t = await token(user);
    const seen = ['finance-home', 'entry-list', 'entry-detail'].map((x) => ({ name: `fp_guide_v1:${user}:${x}`, value: JSON.stringify({ seenVersion: 99 }) }));
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'vi-VN', storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [{ name: 'admin_jwt_token', value: t }, ...seen] }] } });
    const page = await ctx.newPage();
    const views = [];
    for (const p of pages) views.push([p, null]);
    // /accounting modules reached by the tab row and their sub-buttons
    views.push(['/accounting', 'Thu chi'], ['/accounting', 'Ứng và công nợ'], ['/accounting', 'Ứng và công nợ>Ứng lương'], ['/accounting', 'Ứng và công nợ>Công nợ'], ['/accounting', 'Ứng và công nợ>Trả lương']);
    // forms that open on a button
    views.push(['/accounting', 'Thu chi>>Ghi khoản chi'], ['/accounting', 'Thu chi>>Ghi khoản thu'], ['/accounting', 'Ứng và công nợ>Ứng tiền công việc'], ['/accounting', 'Ứng và công nợ>Công nợ>>Ghi khoản phải trả'],
      ['/accounting', 'Thu chi>>Ghi nhanh'], ['/accounting', 'Ứng và công nợ>Ứng lương>>Đã chuyển khoản']);
    if (user === 'superadmin') views.push(['/accounting/accounts', '>>Thêm tài khoản'], ['/accounting/contracts', '>>Thêm hợp đồng'], ['/accounting/data', '>>Thêm chi tiết cho tệp sắp tải']);
    for (const [p, click] of views) {
      try {
        await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 180000 });
        await page.waitForTimeout(2500); await page.keyboard.press('Shift').catch(() => {}); await page.waitForTimeout(400);
        if (click) {
          const [path2, opener] = click.split('>>');
          const [tab, ...subs] = path2.split('>').filter(Boolean);
          if (tab) { await page.getByRole('navigation', { name: 'Kế toán' }).locator('a,button').filter({ hasText: tab }).first().click(); await page.waitForTimeout(1500); }
          for (const sub of subs) { await page.getByRole('button', { name: sub, exact: true }).first().click({ timeout: 8000 }).catch(() => page.getByRole('tab', { name: sub }).first().click({ timeout: 8000 })); await page.waitForTimeout(1500); }
          if (opener) {
            const btn = page.getByRole('button', { name: opener }).or(page.getByText(opener, { exact: true })).first();
            await btn.click({ timeout: 8000 }); await page.waitForTimeout(1500);
          }
        }
        const issues = await page.evaluate(measure);
        const label = `${user} ${p}${click ? ' › ' + click : ''}`;
        total += issues.length;
        console.log(`${issues.length ? '✗' : '✓'} ${label}: ${issues.length}`);
        for (const i of issues.slice(0, 12)) console.log('   ' + i);
        if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${label.replace(/[^a-z0-9]+/gi, '-')}.jpg`), type: 'jpeg', quality: 70, fullPage: true }); }
      } catch (e) { console.log(`! ${user} ${p} ${click || ''}: ${String(e.message).split('\n')[0]}`); }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`TOTAL ${total}`);
})();
