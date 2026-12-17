// B121 chạy thử: mã hai lớp cho người mới. The reminder banner sat inside the header (clipped, never seen); the inputs had no
// border; the 32-letter key came as one block; the 8 recovery codes could only be copied by hand; nothing said where to get the app.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  return originalRequire.apply(this, arguments as any);
};
const { groupKey } = require('../src/components/TwoFactorDialog');
Module.prototype.require = originalRequire;

assert.equal(groupKey('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'), 'ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567');
assert.equal(groupKey('ABCDEF'), 'ABCD EF');
assert.equal(groupKey(''), '');

const src = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'src', 'components', f), 'utf8');
const dialog = src('TwoFactorDialog.tsx');
assert.ok(dialog.includes("border: '1px solid var(--calm-border"), 'inputs have a visible border');
assert.ok(dialog.includes('{groupKey(setup.key)}'), 'the key is shown in blocks of 4');
assert.ok(dialog.includes('CH Play') && dialog.includes('App Store'), 'says where to get the app');
assert.ok(dialog.includes('navigator.clipboard?.writeText(codes.join') && dialog.includes('Sao chép 8 mã'), 'a button copies the recovery codes');
const header = src('calm/CalmHeader.tsx');
assert.ok(/remindTotp && !showTwoFactor && createPortal\(/.test(header) && header.includes('document.body,'), 'the reminder is put on <body>, not inside the header');
console.log('PASS: mã hai lớp: khoá chia nhóm 4, ô có viền, chỉ chỗ cài ứng dụng, nút sao chép mã khôi phục, lời nhắc không bị che');
