#!/usr/bin/env node
'use strict';
/**
 * Quay video hướng dẫn từng bước từ web THỬ NGHIỆM CỤC BỘ (không bao giờ production). Mỗi video là thao tác thật trên giao
 * diện thật, có con trỏ, khung cam chỉ chỗ bấm và phụ đề "Bước n/N" in sẵn trong hình. Video (.webm) và ảnh bìa (.jpg) lưu
 * vào apps/web-admin/public/guides/videos/; chữ từng bước và mốc thời gian ghi vào file nội dung (videoGuides.json) mà trang
 * Hướng dẫn đọc, nên chữ trên trang luôn khớp với video.
 *
 * Chuẩn bị (database e2e MỚI dựng và seed, vì các bài nối tiếp nhau: bài 1 tạo tài khoản mà bài 3, 4, 5, 7 dùng):
 *   node apps/api-server/scripts/dev-e2e-local.cjs run node scripts/safe-prisma.js migrate deploy   # trong apps/api-server
 *   node apps/api-server/scripts/dev-e2e-local.cjs seed
 *   node apps/api-server/scripts/dev-e2e-local.cjs                  # API thử nghiệm
 *   node apps/web-admin/scripts/dev-e2e-local.cjs                   # web thử nghiệm
 *
 * Quay:
 *   node scripts/video-guides/record.cjs            # mọi bài, theo thứ tự trong accounting.cjs
 *   node scripts/video-guides/record.cjs hom-nay    # chỉ những bài có id này (các bài khác giữ nguyên trong file nội dung)
 *   node scripts/video-guides/record.cjs --set=it-sepay   # bài cho IT: lưu vào apps/api-server/assets/it-guides (chỉ API phát,
 *                                                         # chỉ vai trò IT xem); cần API thử nghiệm chạy với BANK_LIVE_ENABLED=true
 *
 * Hình lấy từ screencast của trình duyệt kèm giờ vẽ từng khung, rồi dựng lại đúng 20 hình/giây theo giờ thật: máy bận cũng không
 * làm video ngắn đi, và mốc thời gian từng bước khớp đúng chỗ trong video.
 *
 * Cần playwright-core (không nằm trong dependencies của repo): đặt PLAYWRIGHT_CORE=<thư mục>/node_modules/playwright-core.
 * Trình duyệt: Chrome đã cài trên máy (channel "chrome"). Bộ mã hóa: ffmpeg của Playwright (ms-playwright/ffmpeg-*), hoặc
 * đặt FFMPEG=<đường dẫn ffmpeg>.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const web = path.join(root, 'apps/web-admin');
const cfg = require(path.join(root, 'apps/api-server/scripts/e2e-local.seed.example.json'));
const BASE = `http://localhost:${cfg.webAdmin.port}`;
const API = `http://127.0.0.1:${cfg.api.port}/api/v1`;
const VIEWPORT = { width: 1280, height: 800 };
const OUT_DIR = path.join(web, 'public/guides/videos');
/** Frames a second in the finished video. */
const FPS = 20;

const { chromium } = (() => {
  try { return require(process.env.PLAYWRIGHT_CORE || 'playwright-core'); } catch {
    console.error('Thiếu playwright-core. Xem hướng dẫn ở đầu file scripts/video-guides/record.cjs.');
    process.exit(2);
  }
})();

function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const base = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
    : process.platform === 'darwin' ? path.join(os.homedir(), 'Library/Caches/ms-playwright') : path.join(os.homedir(), '.cache/ms-playwright');
  const dir = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => d.startsWith('ffmpeg-')).sort().pop() : null;
  const exe = dir && fs.readdirSync(path.join(base, dir)).find((f) => f.startsWith('ffmpeg'));
  if (!exe) { console.error('Không thấy ffmpeg. Đặt FFMPEG=<đường dẫn> hoặc cài ffmpeg của Playwright.'); process.exit(2); }
  return path.join(base, dir, exe);
}

// ── Local API (data a lesson needs before it starts). Local hosts only, by construction of API above.
const tokens = {};
async function login(user) {
  if (tokens[user]) return tokens[user];
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: cfg.password }) });
  const j = await r.json().catch(() => ({}));
  if (!j.token) throw new Error(`đăng nhập thử nghiệm thất bại: ${user} (${r.status})`);
  return (tokens[user] = j.token);
}
const api = (user) => async (method, p, body) => {
  const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${await login(user)}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (r.status >= 400) throw new Error(`${method} ${p} → ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  return j;
};

// ── Overlay drawn inside the page (cursor, ring, caption, title and end cards). It is part of the recorded picture only.
function overlayInit() {
  const FONT = '"Be Vietnam Pro",Inter,system-ui,sans-serif';
  const layer = () => {
    let l = document.getElementById('vg-layer');
    if (!l) {
      l = document.createElement('div');
      l.id = 'vg-layer';
      l.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:${FONT}`;
      l.innerHTML = `
        <div id="vg-dim" style="position:absolute;inset:0;display:none;background:rgba(15,23,42,.62)"></div>
        <div id="vg-panel" style="position:absolute;left:50%;top:56px;transform:translateX(-50%);width:900px;display:none;background:#fff;color:#0F172A;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.35);padding:24px 32px 26px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;border-bottom:1px solid #E2E8F0;padding-bottom:12px">
            <div id="vg-panel-where" style="font-size:16px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#1E3A8A"></div>
            <div style="font-size:14px;color:#64748B">Hình minh họa · màn hình thật có thể khác</div></div>
          <ol id="vg-panel-list" style="margin:16px 0 0;padding-left:28px;font-size:21px;line-height:1.5;display:grid;gap:8px"></ol></div>
        <div id="vg-ring" style="position:absolute;opacity:0;border:3px solid #EA580C;border-radius:10px;box-shadow:0 0 0 5px rgba(234,88,12,.22);transition:all .45s ease"></div>
        <div id="vg-ripple" style="position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(234,88,12,.35);opacity:0;transform:scale(.3)"></div>
        <svg id="vg-cursor" width="26" height="30" viewBox="0 0 26 30" style="position:absolute;left:640px;top:420px;transition:left .7s cubic-bezier(.4,0,.2,1),top .7s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))"><path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12 17 L20 17 Z" fill="#111827" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>
        <div id="vg-caption" style="position:absolute;left:50%;bottom:22px;transform:translateX(-50%);max-width:880px;width:max-content;display:none;align-items:flex-start;gap:12px;padding:12px 18px;border-radius:14px;background:rgba(15,23,42,.92);color:#fff;font-size:19px;line-height:1.45;font-weight:500;box-shadow:0 8px 28px rgba(0,0,0,.3)">
          <span id="vg-step" style="flex:none;padding:2px 10px;border-radius:999px;background:#EA580C;font-size:15px;font-weight:700;margin-top:2px"></span><span id="vg-text"></span></div>
        <div id="vg-card" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(15,23,42,.9);color:#fff;text-align:center;transition:opacity .4s">
          <div style="max-width:880px;padding:0 40px"><div id="vg-card-eyebrow" style="font-size:18px;letter-spacing:.06em;text-transform:uppercase;color:#FDBA74;font-weight:700"></div>
          <div id="vg-card-title" style="font-size:44px;line-height:1.2;font-weight:700;margin-top:14px"></div>
          <div id="vg-card-sub" style="font-size:21px;line-height:1.5;margin-top:18px;color:#E2E8F0"></div></div></div>`;
      document.body.appendChild(l);
    }
    return l;
  };
  const $ = (id) => { layer(); return document.getElementById(id); };
  window.__vg = {
    card(eyebrow, title, sub) { $('vg-card-eyebrow').textContent = eyebrow; $('vg-card-title').textContent = title; $('vg-card-sub').textContent = sub; const c = $('vg-card'); c.style.display = 'flex'; c.style.opacity = '1'; },
    hideCard() { const c = $('vg-card'); c.style.opacity = '0'; setTimeout(() => { c.style.display = 'none'; }, 400); },
    caption(step, text, top) {
      const c = $('vg-caption');
      $('vg-step').textContent = step; $('vg-text').textContent = text;
      c.style.display = text ? 'flex' : 'none';
      c.style.top = top ? '18px' : ''; c.style.bottom = top ? '' : '22px';
    },
    ring(r) { const g = $('vg-ring'); if (!r) { g.style.opacity = '0'; return; } Object.assign(g.style, { left: `${r.x - 6}px`, top: `${r.y - 6}px`, width: `${r.w + 12}px`, height: `${r.h + 12}px`, opacity: '1' }); },
    cursor(x, y, instant) { const c = $('vg-cursor'); if (instant) c.style.transition = 'none'; c.style.left = `${x}px`; c.style.top = `${y}px`; if (instant) { void c.offsetWidth; c.style.transition = ''; } },
    // a step done outside Tracking (SePay, Render): a plain card listing what to press there, “quoted” names in bold
    panel(where, lines) {
      const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
      $('vg-panel-where').textContent = where;
      $('vg-panel-list').innerHTML = lines.map((t) => `<li>${esc(t).replace(/“([^”]+)”/g, '<b>“$1”</b>')}</li>`).join('');
      $('vg-dim').style.display = 'block'; $('vg-panel').style.display = 'block'; $('vg-cursor').style.display = 'none'; $('vg-ring').style.opacity = '0';
    },
    hidePanel() { $('vg-dim').style.display = 'none'; $('vg-panel').style.display = 'none'; $('vg-cursor').style.display = ''; },
    tap(x, y) { const r = $('vg-ripple'); r.style.left = `${x}px`; r.style.top = `${y}px`; r.animate([{ opacity: 0.9, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 550, easing: 'ease-out' }); },
  };
  // Next.js dev overlay badge and the text caret are not part of the product.
  const hide = () => { if (document.getElementById('vg-hide')) return; const s = document.createElement('style'); s.id = 'vg-hide'; s.textContent = 'nextjs-portal{display:none!important}'; (document.head || document.documentElement).appendChild(s); };
  document.addEventListener('DOMContentLoaded', hide);
}

/** Reading time for one caption: about 14 characters a second, at least 2.2 s. */
const holdFor = (text) => Math.max(2200, Math.round(text.length * 72));

/**
 * Builds the video at a steady FPS from the screencast frames, by their wall-clock time: each tick shows the last frame painted
 * by then. A busy machine therefore never squeezes the video, and a step's mark (taken on the same clock) is where it plays.
 */
async function encode(ffmpeg, frames, from, to, out) {
  if (!frames.length) throw new Error('trình duyệt không gửi khung hình nào');
  frames.sort((a, b) => a.t - b.t);
  const enc = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', 'pipe:0', '-an', '-c:v', 'libvpx', '-b:v', '600k', '-crf', '12', '-qmin', '4', '-qmax', '42', '-deadline', 'good', '-cpu-used', '1', '-g', '100', out]);
  let err = '';
  enc.stderr.on('data', (d) => { err += d; });
  const closed = new Promise((resolve) => enc.on('close', resolve));
  const ticks = Math.ceil(((to - from) / 1000) * FPS);
  let j = 0;
  for (let k = 0; k < ticks; k++) {
    const tick = from + (k * 1000) / FPS;
    while (j + 1 < frames.length && frames[j + 1].t <= tick) j++;
    if (!enc.stdin.write(frames[j].jpg)) await new Promise((resolve) => enc.stdin.once('drain', resolve));
  }
  enc.stdin.end();
  if ((await closed) !== 0) throw new Error(`ffmpeg lỗi: ${err}`);
}

async function recordLesson(browser, lesson, ffmpeg, outDir) {
  const token = await login(lesson.as);
  const seen = ['finance-home', 'entry-list', 'entry-detail'].map((t) => ({ name: `fp_guide_v1:${lesson.as}:${t}`, value: JSON.stringify({ seenVersion: 99 }) }));
  const ctx = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh',
    storageState: { cookies: [], origins: [{ origin: BASE, localStorage: [{ name: 'admin_jwt_token', value: token }, ...seen] }] },
  });
  await ctx.addInitScript(overlayInit);
  const page = await ctx.newPage();
  // every frame the page paints, with the time it was painted (seconds since epoch, the same clock as Date.now())
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ t: metadata.timestamp ? metadata.timestamp * 1000 : Date.now(), jpg: Buffer.from(data, 'base64') });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  let cursor = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 };
  let caption = ['', '', false];
  const vg = (fn, ...args) => page.evaluate(([f, a]) => window.__vg && window.__vg[f](...a), [fn, args]).catch(() => {});
  const restore = async () => { await vg('cursor', cursor.x, cursor.y, true); await vg('caption', ...caption); };
  const loc = (l) => (typeof l === 'string' ? page.locator(l) : l).first();
  const point = async (l) => {
    const el = loc(l);
    await el.waitFor({ state: 'visible', timeout: 20000 });
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const b = await el.boundingBox();
    if (!b) throw new Error('không thấy chỗ cần chỉ');
    // keep the caption clear of what the step points at
    const low = b.y + b.height > VIEWPORT.height - 140;
    if (low !== caption[2]) { caption[2] = low; await vg('caption', ...caption); }
    await vg('ring', { x: b.x, y: b.y, w: b.width, h: b.height });
    cursor = { x: Math.round(b.x + Math.min(b.width / 2, 60)), y: Math.round(b.y + b.height / 2) };
    await vg('cursor', cursor.x, cursor.y);
    await page.waitForTimeout(800);
    return el;
  };
  // an action can reflow the form (a choice shows or hides fields): move the ring and the cursor back onto the field
  const follow = async (el) => {
    const b = await el.boundingBox().catch(() => null);
    if (!b) { await vg('ring', null); return; }
    await vg('ring', { x: b.x, y: b.y, w: b.width, h: b.height });
    cursor = { x: Math.round(b.x + Math.min(b.width / 2, 60)), y: Math.round(b.y + b.height / 2) };
    await vg('cursor', cursor.x, cursor.y);
  };
  const h = {
    page,
    async go(url, ready = 'h1') {
      await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.locator(ready).first().waitFor({ state: 'visible', timeout: 180000 });
      await page.waitForTimeout(900);
      await restore();
    },
    point: (l) => point(l),
    async click(l, settle = 900) {
      const el = await point(l);
      await vg('tap', cursor.x, cursor.y);
      await page.waitForTimeout(200);
      await el.click();
      await vg('ring', null);
      await page.waitForTimeout(settle);
      await restore();
    },
    async type(l, text) {
      const el = await point(l);
      await vg('tap', cursor.x, cursor.y);
      await el.click();
      await el.fill('');
      await el.pressSequentially(text, { delay: 65 });
      await page.waitForTimeout(400);
      await follow(el);
    },
    async fill(l, value) {
      const el = await point(l);
      await vg('tap', cursor.x, cursor.y);
      await el.fill(value);
      await page.waitForTimeout(600);
      await follow(el);
    },
    async select(l, label) {
      const el = await point(l);
      await vg('tap', cursor.x, cursor.y);
      await el.selectOption({ label });
      await page.waitForTimeout(700);
      await follow(el);
    },
    async check(l) { const el = await point(l); await vg('tap', cursor.x, cursor.y); await el.check(); await page.waitForTimeout(500); await follow(el); },
    panel: (where, lines) => vg('panel', where, lines),
    hidePanel: () => vg('hidePanel'),
  };

  await h.go(lesson.start, lesson.ready || 'h1');
  if (lesson.prepare) await lesson.prepare(h);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: VIEWPORT.width, maxHeight: VIEWPORT.height, everyNthFrame: 1 });
  // title card
  const tStart = Date.now();
  await vg('card', `Video hướng dẫn · ${lesson.whoLabel}`, lesson.title, lesson.summary);
  await page.waitForTimeout(500);
  const poster = path.join(outDir, `${lesson.id}.jpg`);
  fs.mkdirSync(outDir, { recursive: true });
  await page.screenshot({ path: poster, type: 'jpeg', quality: 82 });
  await page.waitForTimeout(2300);
  await vg('hideCard');
  await page.waitForTimeout(500);

  const steps = [];
  for (const [i, s] of lesson.steps.entries()) {
    const label = `Bước ${i + 1}/${lesson.steps.length}`;
    caption = [label, s.text, caption[2]];
    await vg('caption', ...caption);
    // a step outside Tracking shows its card of what to press there; a Tracking step clears it
    await (s.detail ? vg('panel', s.where || '', s.detail) : vg('hidePanel'));
    steps.push({ text: s.text, at: Math.round((Date.now() - tStart) / 100) / 10, ...(s.part ? { part: s.part } : {}), ...(s.detail ? { where: s.where, detail: s.detail } : {}) });
    const started = Date.now();
    try { if (s.run) await s.run(h); } catch (e) {
      const shot = path.join(os.tmpdir(), `vg-loi-${lesson.id}.png`);
      await page.screenshot({ path: shot }).catch(() => {});
      await ctx.close().catch(() => {});
      throw new Error(`${label} "${s.text.slice(0, 50)}…": ${String(e.message).split('\n')[0]} (ảnh lúc lỗi: ${shot})`);
    }
    // a card adds its own lines to read (about 16 characters a second)
    const rest = holdFor(s.text) + (s.detail ? Math.round(s.detail.join(' ').length * 62) : 0) - (Date.now() - started);
    await page.waitForTimeout(Math.max(900, rest));
  }
  await vg('hidePanel');
  await vg('ring', null);
  caption = ['', '', false];
  await vg('caption', ...caption);
  await vg('card', 'Xong', 'Đã làm xong', lesson.result);
  await page.waitForTimeout(3200);
  const tEnd = Date.now();
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  const out = path.join(outDir, `${lesson.id}.webm`);
  await encode(ffmpeg, frames, tStart, tEnd, out);
  return { duration: Math.round((tEnd - tStart) / 1000), steps, size: fs.statSync(out).size };
}

(async () => {
  // --set=it-sepay records scripts/video-guides/it-sepay.cjs (default: accounting.cjs)
  const setArg = process.argv.slice(2).find((a) => a.startsWith('--set='));
  const setName = setArg ? setArg.slice(6) : 'accounting';
  if (!/^[a-z-]+$/.test(setName)) { console.error('Tên bộ bài không hợp lệ.'); process.exit(2); }
  const filters = process.argv.slice(2).filter((a) => a !== setArg);
  const set = require(`./${setName}.cjs`);
  const outDir = set.outDir ? path.join(root, set.outDir) : OUT_DIR;
  const fileUrl = set.fileUrl || ((id, kind) => `/guides/videos/${id}.${kind === 'video' ? 'webm' : 'jpg'}`);
  const lessons = filters.length ? set.lessons.filter((l) => filters.includes(l.id)) : set.lessons;
  if (!lessons.length) { console.error('Không có bài nào khớp.'); process.exit(2); }
  if (new URL(BASE).hostname !== 'localhost') throw new Error('chỉ quay trên web thử nghiệm cục bộ');
  const ping = await fetch(`${BASE}/login`).catch(() => null);
  if (!ping || !ping.ok) { console.error(`Web thử nghiệm chưa chạy ở ${BASE}.`); process.exit(2); }
  const ffmpeg = findFfmpeg();
  const outFile = path.join(root, set.out);
  const existing = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')).lessons : [];
  const done = Object.fromEntries(existing.map((l) => [l.id, l]));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let failed = 0;
  for (const lesson of lessons) {
    try {
      if (lesson.before) await lesson.before(lessonApi());
      const r = await recordLesson(browser, lesson, ffmpeg, outDir);
      done[lesson.id] = {
        id: lesson.id, title: lesson.title, who: lesson.who, sections: lesson.sections, summary: lesson.summary,
        video: fileUrl(lesson.id, 'video'), poster: fileUrl(lesson.id, 'poster'), duration: r.duration,
        steps: r.steps, result: lesson.result,
        // optional, for guides whose page also prints the steps by part with notes and sources
        ...(lesson.parts ? { parts: lesson.parts } : {}), ...(lesson.notes ? { notes: lesson.notes } : {}), ...(lesson.sources ? { sources: lesson.sources } : {}),
      };
      console.log(`✓ ${lesson.id} ${r.duration}s ${(r.size / 1024).toFixed(0)} KB`);
    } catch (e) {
      failed++;
      console.error(`✗ ${lesson.id}: ${e.message}`);
    }
  }
  await browser.close();
  const ordered = set.lessons.map((l) => done[l.id]).filter(Boolean);
  const json = JSON.stringify({ $comment: set.comment, lessons: ordered }, null, 2) + '\n';
  for (const f of [outFile, set.outApp && path.join(root, set.outApp)].filter(Boolean)) fs.writeFileSync(f, json);
  console.log(`Xong: ${lessons.length - failed}/${lessons.length} video, ${failed} lỗi.`);
  process.exit(failed ? 1 : 0);
})();

function lessonApi() { return { owner: api('superadmin'), accountant: api('accountant') }; }
