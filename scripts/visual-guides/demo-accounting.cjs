#!/usr/bin/env node
'use strict';
/**
 * Khoản chuyển khoản minh họa cho Sổ quỹ ACB, ghi QUA API THỬ NGHIỆM CỤC BỘ (cổng 4001) bằng tài khoản kế toán thử nghiệm,
 * để ảnh hướng dẫn có dòng "Khớp", "Lệch" và "Chưa nhập số dư ACB". Chạy lại không tạo trùng (mã hồ sơ/mã giao dịch cố định).
 *
 *   node scripts/visual-guides/demo-accounting.cjs
 */
const crypto = require('node:crypto');
const cfg = require('../../apps/api-server/scripts/e2e-local.seed.example.json');
const API = `http://127.0.0.1:${cfg.api.port}/api/v1`;
if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(API + '/')) throw new Error('chỉ dùng API cục bộ');
const uid = (key) => { const h = crypto.createHash('md5').update('guide-demo:' + key).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const vnDay = (offset) => new Date(Date.now() + 7 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10);

async function main() {
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'accountant', password: cfg.password }) }).then((r) => r.json());
  if (!login.token) throw new Error('đăng nhập kế toán thử nghiệm thất bại');
  const call = async (method, path, body) => {
    const res = await fetch(API + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${login.token}` }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${path}: ${data.error || res.status}`);
    return data;
  };
  const current = BigInt((await call('GET', '/accounting/cashbook/balance')).balance ?? '0');
  // [khóa, loại, tiêu đề, đối tượng, nhóm, số tiền, ngày, mã GD, lệch so với số dư hệ thống (null = chưa nhập)]
  const items = [
    ['thu-khach', 'INCOME', 'Khách trả tiền lắp đặt trạm Q1', 'Công ty Viễn thông Sao Mai', 'Doanh thu dịch vụ', 5000000, -1, 'FT26308001', 0n],
    ['chi-vat-tu', 'EXPENSE', 'Mua cáp quang và phụ kiện', 'Cửa hàng Điện Quang Minh', 'Vật tư', 1200000, -1, 'FT26308002', 0n],
    ['chi-van-chuyen', 'EXPENSE', 'Thuê xe chở vật tư Khu A', 'Nhà xe Thành Công', 'Vận chuyển', 800000, 0, 'FT26309001', -100000n],
    ['chi-an-trua', 'EXPENSE', 'Cơm trưa đội thi công', 'Quán cơm Bà Năm', 'Ăn uống', 450000, 0, 'FT26309002', null],
  ];
  let running = current;
  for (const [key, kind, title, party, category, amount, day, reference, diff] of items) {
    const id = uid(key);
    let detail = await call('GET', `/accounting/entries/${id}`).catch(() => null);
    if (!detail) {
      await call('POST', '/accounting/entries', { id, kind, title, party, category, amount: String(amount), date: vnDay(day), note: 'Dữ liệu minh họa cho hướng dẫn', missingDocumentReason: kind === 'EXPENSE' ? 'Minh họa: hóa đơn giấy lưu tại văn phòng' : '' });
      detail = await call('GET', `/accounting/entries/${id}`);
    }
    let entry = detail.entry || detail.data || detail;
    if (entry.status === 'DRAFT') {
      await call('POST', `/accounting/entries/${id}/transition`, { action: 'POST', version: entry.version });
      entry = (await call('GET', `/accounting/entries/${id}`)).entry;
    }
    const paid = (detail.movements || []).length > 0 || BigInt(entry.paid ?? 0) > 0n;
    running += kind === 'INCOME' ? BigInt(amount) : -BigInt(amount);
    if (!paid) {
      await call('POST', `/accounting/entries/${id}/payments`, { id: uid(key + ':pay'), version: entry.version, amount: String(amount), date: vnDay(day), method: 'BANK', reference, note: '',
        bankBalanceAfter: diff === null ? '' : String(running + diff) });
    }
    console.log(`[guide-demo] ${title}: ${paid ? 'đã có' : 'đã ghi'} (${kind === 'INCOME' ? '+' : '−'}${amount.toLocaleString('vi-VN')} đ)`);
  }
  // Hai dòng sao kê nhập tay hôm nay (chưa đối soát) ứng với hai khoản chi chuyển khoản ở trên, để tab Đối soát có việc để khớp.
  const bank = (await call('GET', '/accounting/accounts')).data.find((a) => a.type === 'BANK');
  if (bank) {
    const rows = [
      { date: vnDay(0), direction: 'OUT', amount: '800000', description: 'CK thue xe cho vat tu Khu A', reference: 'FT26309001' },
      { date: vnDay(0), direction: 'OUT', amount: '450000', description: 'CK com trua doi thi cong', reference: 'FT26309002' },
    ];
    const r = await call('POST', '/accounting/bank/import', { accountId: bank.id, rows, fileName: 'sao-ke-minh-hoa.csv', fileHash: crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex') });
    console.log(`[guide-demo] sao kê ${bank.name}: ${r.imported} dòng mới, ${r.duplicate} dòng đã có`);
  }
}
main().catch((e) => { console.error('[guide-demo] lỗi:', e.message); process.exit(1); });
