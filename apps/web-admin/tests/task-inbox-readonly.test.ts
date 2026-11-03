import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Phase 1 is READ-ONLY (docs/financial-audit/20 §11): the inbox must not write, approve or record money.
console.log('=== TASK INBOX / FOUR STATUS BAR: READ-ONLY CHECKS ===\n');
const dir = path.resolve(__dirname, '../src/components/accounting');
const inbox = fs.readFileSync(path.join(dir, 'TaskInbox.tsx'), 'utf-8');
const bar = fs.readFileSync(path.join(dir, 'FourStatusBar.tsx'), 'utf-8');

const requests = [...inbox.matchAll(/request\(\s*["'`]([^"'`]+)["'`]/g)].map((m) => m[1]);
assert.deepStrictEqual(requests, ['/tasks'], 'the inbox may only call GET /accounting/tasks');
assert.ok(!/method\s*:/.test(inbox) && !/\b(POST|PUT|PATCH|DELETE)\b/.test(inbox), 'no write verbs in the inbox');
assert.ok(!/transition|payments|settlements|reconcile|adjustment-decision/.test(inbox), 'no workflow endpoints in the inbox');
console.log('✓ 1. TaskInbox calls only GET /accounting/tasks and contains no write verbs');

assert.ok(!/request\(|authFetch|fetch\(/.test(bar), 'FourStatusBar is purely presentational');
console.log('✓ 2. FourStatusBar is presentational (no network)');

const forbidden = /(đồng bộ ngân hàng|kết nối ngân hàng|kết nối ACB|tự động chuyển tiền|Lương đã về)/i;
assert.ok(!forbidden.test(inbox) && !forbidden.test(bar), 'no misleading banking/payment claims');
assert.ok(inbox.includes('Hệ thống không chuyển tiền'), 'states that the system does not transfer money');
console.log('✓ 3. No misleading claims; the inbox says the system does not transfer money');

// The four states must stay separate labels (docs/financial-audit/15 §1)
for (const dim of ['Hồ sơ', 'Thanh toán', 'Ghi sổ', 'Đối chiếu hồ sơ']) assert.ok(bar.includes(`dimension="${dim}"`), `chip ${dim}`);
console.log('✓ 4. Four independent chips: Hồ sơ · Thanh toán · Ghi sổ · Đối chiếu hồ sơ');

console.log('\n=== ALL READ-ONLY CHECKS PASSED ===');
