import assert from 'node:assert';
import { GUIDE_TOPICS, topicById } from '../src/components/guide/guideContent';
import { guideKey, hasNewerVersion, shouldAutoOpen, writeRecord, readRecord, StorageLike } from '../src/components/guide/guideState';
import { explainError, errorWithFix } from '../src/components/guide/errorCatalog';
import { nextStep, NextStepInput } from '../src/components/accounting/nextStep';

console.log('=== GUIDE FOUNDATION + NEXT STEP (Phase 1) ===\n');

class MemoryStorage implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.has(k) ? this.data.get(k)! : null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

// ---- never nag: auto-open at most once per user and topic
{
  const store = new MemoryStorage();
  const key = guideKey('ketoan1', 'finance-home');
  assert.strictEqual(shouldAutoOpen(store, key), true, 'first visit opens');
  writeRecord(store, key, 1); // recorded at first display
  for (let i = 0; i < 5; i++) assert.strictEqual(shouldAutoOpen(store, key), false, 'never again, however often the screen is opened');
  // a newer version shows a hint only
  assert.strictEqual(shouldAutoOpen(store, key), false);
  assert.strictEqual(hasNewerVersion(store, key, 2), true);
  assert.strictEqual(hasNewerVersion(store, key, 1), false);
  // other users / topics are independent
  assert.strictEqual(shouldAutoOpen(store, guideKey('ketoan2', 'finance-home')), true);
  assert.strictEqual(shouldAutoOpen(store, guideKey('ketoan1', 'entry-detail')), true);
  console.log('✓ 1. Guide opens by itself once per user+topic; a new version only adds a hint');
}
{
  assert.strictEqual(shouldAutoOpen(null, 'k'), false, 'no storage ⇒ never auto-open');
  const broken: StorageLike = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => writeRecord(broken, 'k', 1));
  assert.strictEqual(readRecord(broken, 'k'), null);
  const corrupt = new MemoryStorage();
  corrupt.setItem('k', '{not json');
  assert.strictEqual(readRecord(corrupt, 'k'), null);
  console.log('✓ 2. Blocked or corrupt storage never throws and never causes nagging');
}

// ---- content truthfulness
{
  const text = JSON.stringify(GUIDE_TOPICS);
  assert.ok(!/((?<!không )đồng bộ ngân hàng|(?<!không )kết nối ngân hàng|(?<!không )kết nối ACB|tự động chuyển|Lương đã về|hạn mức|CHECKED|kiểm tra hồ sơ bởi kế toán)/i.test(text), 'no claims about features that do not exist');
  assert.ok(text.includes('không chuyển tiền'), 'states that the system does not transfer money');
  assert.ok(text.includes('không kết nối ngân hàng'));
  for (const topic of GUIDE_TOPICS) {
    assert.ok(topic.steps.length >= 2 && topic.steps.length <= 5, `${topic.id}: short`);
    assert.ok(topic.title.length <= 70);
  }
  assert.strictEqual(topicById('finance-home', 'IT'), null, 'IT has no finance guide');
  assert.strictEqual(topicById('finance-home', 'EMPLOYEE'), null);
  assert.ok(topicById('finance-home', 'ACCOUNTANT')!.roleNotes!.ACCOUNTANT);
  console.log('✓ 3. Guide content only describes current behaviour and is role-scoped (IT/EMPLOYEE get none)');
}

// ---- error catalog
{
  assert.strictEqual(explainError(new Error('Có người vừa cập nhật hồ sơ. Tải lại trước khi tiếp tục.')).kind, 'stale');
  assert.match(errorWithFix(new Error('Bổ sung chứng từ hoặc ghi lý do chưa có trước khi gửi duyệt.')), /tab Chứng từ/);
  assert.strictEqual(explainError(new Error('Chỉ Kế toán và SUPER_ADMIN được truy cập.')).kind, 'unauthorized');
  assert.strictEqual(explainError(new Error('Phiên hoặc tài khoản đã thay đổi.')).kind, 'session');
  const unknown = explainError(new Error('Lỗi lạ chưa biết'));
  assert.deepStrictEqual([unknown.message, unknown.fix], ['Lỗi lạ chưa biết', undefined], 'unknown text is shown unchanged, never replaced');
  assert.strictEqual(explainError('not an Error').message, 'Chưa xử lý được. Tải lại để kiểm tra.');
  console.log('✓ 4. Error catalog adds a fix to known server messages and keeps unknown ones as-is');
}

// ---- next step: derived from today's rules only
{
  const base: NextStepInput = { status: 'DRAFT', kind: 'EXPENSE', createdBy: 'me', actor: 'me', documents: 0, missingDocumentReason: '', amount: '1000000', paid: '0', advanceBalance: '0', pendingAdjustments: 0, version: 3, reconciledVersion: null };
  const s = (o: Partial<NextStepInput>) => nextStep({ ...base, ...o });
  assert.deepStrictEqual([s({}).who, /chứng từ/.test(s({}).text)], ['YOU', true], 'expense draft without document asks for one');
  assert.match(s({ documents: 1 }).text, /Ghi nhận. Không cần người khác duyệt/, 'ordinary records are recorded directly');
  assert.match(s({ documents: 1, kind: 'PAYROLL' }).text, /gửi duyệt/, 'payroll keeps its independent approval');
  assert.strictEqual(s({ createdBy: 'other' }).who, 'OTHER');
  assert.strictEqual(s({ status: 'SUBMITTED' }).who, 'OTHER', 'the author waits for someone else (no self approval)');
  assert.match(s({ status: 'SUBMITTED' }).text, /không tự duyệt/);
  assert.strictEqual(s({ status: 'SUBMITTED', createdBy: 'other' }).who, 'YOU');
  assert.match(s({ status: 'SUBMITTED', createdBy: 'other' }).text, /Duyệt hoặc Trả lại/);
  assert.match(s({ status: 'REJECTED' }).text, /lý do bị trả lại/);
  const approved = { status: 'APPROVED' };
  assert.match(s(approved).text, /Ghi nhận khoản đã chi/);
  assert.match(s({ ...approved, kind: 'INCOME' }).text, /đã thu/);
  assert.match(s(approved).text, /không chuyển tiền/, 'never implies the system moves money');
  // Giai đoạn 1: once recorded and paid the job is done; reconciling the record is optional, offered, never demanded
  assert.match(s({ ...approved, paid: '1000000' }).text, /^Đã xong: đã ghi nhận và đã ghi tiền..*“Đối chiếu”/);
  assert.strictEqual(s({ ...approved, paid: '1000000', reconciledVersion: 3 }).who, 'NONE');
  assert.match(s({ ...approved, kind: 'ADVANCE', paid: '1000000', amount: '3000000' }).text, /chi ứng/);
  assert.match(s({ ...approved, kind: 'ADVANCE', paid: '3000000', amount: '3000000', advanceBalance: '1000000' }).text, /Quyết toán/);
  assert.match(s({ ...approved, pendingAdjustments: 1 }).text, /điều chỉnh/);
  assert.strictEqual(s({ status: 'CANCELLED' }).who, 'YOU');
  assert.strictEqual(s({ status: 'CANCELLED', createdBy: 'other' }).who, 'NONE');
  console.log('✓ 5. Next step follows the existing rules (no self approval, approval ≠ payment, no invented steps)');
}

console.log('\n=== ALL GUIDE/NEXT-STEP CHECKS PASSED ===');
