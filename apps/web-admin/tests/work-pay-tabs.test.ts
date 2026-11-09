import assert from 'node:assert/strict';
import { WORK_PAY_TABS, REVIEW_COLOUR, STEPS, STEP_ORDER, periodSteps, periodStage } from '../src/components/payroll/workPayTabs';

// Công & Lương, giao diện mới (07/11/2026): màu và câu "dùng để làm gì" của từng khu, và 4 bước của một kỳ lương.
console.log('=== CÔNG & LƯƠNG: TAB MÀU VÀ 4 BƯỚC CỦA KỲ LƯƠNG ===\n');

const hex = /^#[0-9A-F]{6}$/;
for (const [id, t] of Object.entries(WORK_PAY_TABS)) {
  assert.ok(hex.test(t.color) && hex.test(t.tint) && t.hint.length > 10, `${id}: màu + câu giải thích`);
}
assert.notEqual(WORK_PAY_TABS.month.color, WORK_PAY_TABS.payroll.color, 'hai khu khác màu');
assert.ok(hex.test(REVIEW_COLOUR.color), 'Cần xác nhận có màu riêng');
assert.deepEqual(STEP_ORDER.map((id) => STEPS[id].n), [1, 2, 3, 4], '4 bước theo thứ tự');
assert.equal(new Set(STEP_ORDER.map((id) => STEPS[id].color)).size, 4, 'mỗi bước một màu');
assert.ok(!JSON.stringify({ WORK_PAY_TABS, STEPS }).match(/sếp|co-founder|đồng sáng lập/i), 'không dùng chữ cấm');
console.log('✓ 1. Hai khu và bốn bước đều có màu, câu giải thích, không chữ cấm');

const states = (s: ReturnType<typeof periodSteps>) => s.map((x) => x.state).join(',');

// Kỳ trống: đang ở bước 1
let steps = periodSteps({ status: 'DRAFT', salaryStatus: 'DRAFT', slipCount: 0, readySalaryCount: 0 }, false);
assert.equal(states(steps), 'current,todo,todo,todo', 'kỳ trống → bước 1');
assert.match(steps[0].detail, /Nhập Excel/);

// Có công, mới 3/5 phiếu sẵn sàng: bước 2, ghi rõ số
steps = periodSteps({ status: 'DRAFT', salaryStatus: 'DRAFT', slipCount: 5, readySalaryCount: 3 }, false);
assert.equal(states(steps), 'done,current,todo,todo', 'đang lập phiếu → bước 2');
assert.equal(steps[1].detail, '3/5 phiếu sẵn sàng');

// Đủ phiếu: chờ duyệt. Kế toán đọc "Chờ SUPER_ADMIN", SUPER_ADMIN đọc việc của mình
steps = periodSteps({ status: 'DRAFT', salaryStatus: 'DRAFT', slipCount: 5, readySalaryCount: 5 }, false);
assert.equal(states(steps), 'done,done,current,todo', 'đủ phiếu → bước 3');
assert.match(steps[2].detail, /Chờ SUPER_ADMIN/);
assert.match(periodSteps({ status: 'DRAFT', salaryStatus: 'DRAFT', slipCount: 5, readySalaryCount: 5 }, true)[2].detail, /Bạn kiểm tra rồi bấm Phát hành/);

// Đã phát hành phiếu: bước 4 là việc ngoài hệ thống, KHÔNG BAO GIỜ ghi là xong
steps = periodSteps({ status: 'PUBLISHED', salaryStatus: 'PUBLISHED', slipCount: 5, readySalaryCount: 2 }, true);
assert.equal(states(steps), 'done,done,done,current', 'đã phát hành → bước 4 đang chờ');
assert.match(steps[3].detail, /ngoài hệ thống/);
assert.ok(!steps.some((s) => /đã chuyển|đã trả|đã nhận tiền/i.test(s.detail)), 'không nói đã trả tiền khi chưa có bằng chứng');

// Số sẵn sàng lạ (lớn hơn số phiếu, âm) không làm sai bước
assert.equal(periodSteps({ status: 'DRAFT', slipCount: 2, readySalaryCount: 9 }, false)[1].detail, '2/2 phiếu sẵn sàng');
assert.equal(periodSteps({ status: 'DRAFT', slipCount: 2, readySalaryCount: -1 }, false)[1].detail, '0/2 phiếu sẵn sàng');

// Đã thu hồi: không bước nào "đang làm"
steps = periodSteps({ status: 'REVOKED', salaryStatus: 'DRAFT', slipCount: 4, readySalaryCount: 4 }, true);
assert.ok(!steps.some((s) => s.state === 'current'), 'thu hồi → không có bước hiện tại');
console.log('✓ 2. Bước của kỳ: trống → 1, đang lập → 2 (x/y), đủ phiếu → 3 (theo vai trò), phát hành → 4 (không bao giờ "xong"), thu hồi');

assert.equal(periodStage({ status: 'DRAFT', slipCount: 0 }).step, 'Bước 1/4');
// danh sách không có số phiếu sẵn sàng → không được nói chắc "bước 2" khi trang kỳ có thể đang ở bước 3
const drafting = periodStage({ status: 'DRAFT', salaryStatus: 'DRAFT', slipCount: 3 });
assert.ok(drafting.step === 'Bước 2–3/4' && drafting.label === 'Lập phiếu, chờ phát hành', 'nháp có phiếu → bước 2–3');
assert.equal(periodStage({ status: 'PUBLISHED', salaryStatus: 'PUBLISHED', slipCount: 3 }).label, 'Đã gửi phiếu, chờ chuyển tiền');
const revoked = periodStage({ status: 'REVOKED', salaryStatus: 'PUBLISHED', slipCount: 3 });
assert.ok(revoked.step === null && revoked.label === 'Đã thu hồi', 'thu hồi thắng mọi trạng thái khác');
console.log('✓ 3. Dòng trong danh sách kỳ: Chưa có bảng công / Lập phiếu, chờ phát hành (bước 2–3) / Đã gửi phiếu, chờ chuyển tiền / Đã thu hồi');

console.log('\n=== WORK_PAY_TABS PASS ===');
