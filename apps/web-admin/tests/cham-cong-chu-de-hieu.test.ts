// B121 chạy thử chấm công theo góc nhìn người mới: vào ca ngoài công trình trên web không báo gì (app có báo); ra ca xong trang
// lại ghi "Hôm nay bạn chưa vào ca."; danh sách ngoài công trình ghi "17-12, công trình X" (người đó ở NGOÀI X); nút Duyệt/Từ chối
// đơn nghỉ chỉ có hình; trang Đơn nghỉ có chữ kỹ thuật ("20 s", "phân trang").
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { outsideSiteNote } from '../src/lib/chamCong';

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  return originalRequire.apply(this, arguments as any);
};
const { when } = require('../src/components/calm/org/SitesPanel');
Module.prototype.require = originalRequire;

// same words as the app's outsideSiteMessage (apps/mobile/src/utils/siteMessage.ts)
assert.equal(outsideSiteNote({ status: 'OUTSIDE', name: 'Bãi A', distanceMeters: 350 }), ' Bạn đang cách Bãi A khoảng 350 m. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
assert.equal(outsideSiteNote({ status: 'OUTSIDE', name: 'Bãi A', distanceMeters: 2460 }), ' Bạn đang cách Bãi A khoảng 2,5 km. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
assert.equal(outsideSiteNote({ status: 'OUTSIDE', name: null, distanceMeters: null }), ' Bạn đang ở ngoài công trình được giao. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
assert.equal(outsideSiteNote({ status: 'INSIDE', name: 'Bãi A' }), '');
assert.equal(outsideSiteNote(undefined), '');

assert.equal(when('2026-12-17T13:21:00Z'), '20:21 ngày 17/12');
assert.equal(when(null), '');

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', 'src', ...p), 'utf8');
const page = read('app', 'cham-cong', 'page.tsx');
assert.ok(page.includes("outsideSiteNote(res.body?.data?.site)"), 'the start answer’s site is read');
assert.ok(page.includes('Đã ra ca lúc ${clockText(endedAt)}') && !page.includes('Hôm nay bạn chưa vào ca'), 'after Ra ca the line says when');
const sites = read('components', 'calm', 'org', 'SitesPanel.tsx');
assert.ok(sites.includes("ở ngoài {c.siteName || 'công trình đã xoá'}"));
const table = read('components', 'calm', 'hr', 'LeaveTable.tsx');
assert.ok(table.includes('aria-hidden="true" /> Duyệt') && table.includes('aria-hidden="true" /> Từ chối'), 'buttons carry words, not only a tick and a cross');
const leaves = read('app', 'leaves', 'page.tsx');
assert.ok(!/20 s|phân trang/.test(leaves), 'no technical words on Đơn nghỉ');
console.log('PASS: chấm công và đơn nghỉ nói bằng lời thường (ngoài công trình, đã ra ca, ngày giờ, nút có chữ)');
