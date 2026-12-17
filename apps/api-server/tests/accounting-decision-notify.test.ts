// B121: an accountant's "Xin chi" approved or refused by the owner told nobody; the accountant had to keep opening the page.
// afterAction now tells the person who made the record. Fake DB (no Postgres): answers each query by its SQL text. Synthetic data only.
import assert from 'node:assert/strict';
import { afterAction } from '../src/services/accounting/notify';

const owner = { id: 'sa1', organizationId: 'org-a', role: 'SUPER_ADMIN' } as any;
function fake(o: { amount: string; kind?: string; createdBy?: string }) {
  return {
    async $queryRaw(strings: TemplateStringsArray) {
      const sql = strings.join('?');
      if (sql.includes('FROM "AccountingEntry"'))
        return [{ title: 'Mua dây điện', party: 'Cửa hàng ví dụ', category: 'Vật tư', kind: o.kind ?? 'EXPENSE', amount: o.amount, createdBy: o.createdBy ?? 'acc1' }];
      if (sql.includes('to_regclass')) return [{ ok: true }];
      if (sql.includes('FROM "SystemSetting"')) return [{ v: '5000000' }];
      if (sql.includes('FROM "User" u')) return [{ id: 'sa2' }];
      throw Error('unexpected query: ' + sql.slice(0, 80));
    },
    async $executeRaw() { return 0; },
  } as any;
}
async function pushes(o: Parameters<typeof fake>[0], input: any, actor = owner) {
  const sent: any[] = [];
  await afterAction(fake(o), actor, 'transition', 'e1', input, { push: async (...a) => { sent.push(a); }, emit: () => {} });
  return sent;
}

(async () => {
  let sent = await pushes({ amount: '7000000' }, { action: 'APPROVE' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'acc1', 'the maker hears it, not the other owners');
  assert.equal(sent[0][1], 'Chủ công ty đã duyệt chi: 7.000.000đ');
  assert.ok(sent[0][2].includes('Mua dây điện') && sent[0][2].includes('Ghi đã chi'), sent[0][2]);
  assert.deepEqual({ ...sent[0][3] }, { entryId: 'e1', type: 'ACCOUNTING_REVIEW' });

  sent = await pushes({ amount: '7000000' }, { action: 'REJECT', note: 'Thiếu hoá đơn' });
  assert.equal(sent[0][1], 'Xin chi bị từ chối: 7.000.000đ');
  assert.ok(sent[0][2].includes('Lý do: Thiếu hoá đơn'), sent[0][2]);

  sent = await pushes({ amount: '300000', kind: 'PAYROLL' }, { action: 'APPROVE' });
  assert.equal(sent[0][1], 'Hồ sơ đã được duyệt: 300.000đ', 'below the limit / not a spend: plain wording');
  sent = await pushes({ amount: '300000', kind: 'PAYROLL' }, { action: 'REJECT', note: 'Sai ngày công' });
  assert.equal(sent[0][1], 'Hồ sơ bị trả lại: 300.000đ');

  assert.equal((await pushes({ amount: '7000000', createdBy: 'sa1' }, { action: 'APPROVE' })).length, 0, 'never tell yourself');
  assert.equal((await pushes({ amount: '7000000' }, { action: 'CANCEL', note: 'x' })).length, 0, 'other actions: no decision push');

  // SUBMIT still goes to the owners, as before
  sent = await pushes({ amount: '7000000' }, { action: 'SUBMIT' }, { id: 'acc1', organizationId: 'org-a', role: 'ACCOUNTANT' } as any);
  assert.equal(sent[0][0], 'sa2');
  assert.equal(sent[0][1], 'Xin chi chờ bạn duyệt: 7.000.000đ');

  const broken = { async $queryRaw() { throw Error('db down'); }, async $executeRaw() { return 0; } } as any;
  await afterAction(broken, owner, 'transition', 'e1', { action: 'APPROVE' }, { push: async () => assert.fail('no push'), emit: () => {} });
  console.log('PASS: approve/refuse tells the maker (Xin chi wording above the limit, reason on refusal), never yourself, never throws');
})().catch((e) => { console.error(e); process.exitCode = 1; });
