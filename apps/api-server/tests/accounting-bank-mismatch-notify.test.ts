// B116: the "LỆCH ngân hàng" push never fired because it only compared a balance typed by hand. afterMatch takes the
// balance printed on the matched ACB statement line and compares it with the cashbook balance at that movement.
// Fake DB (no Postgres): answers each query by its SQL text. Synthetic data only.
import assert from 'node:assert/strict';
import { afterMatch } from '../src/services/accounting/notify';

const actor = { id: 'acc1', organizationId: 'org-a', role: 'ACCOUNTANT' } as any;
function fake(o: { balanceAfter: string | null; holderType?: string; banks?: number; movementId?: string | null }) {
  return {
    async $queryRaw(strings: TemplateStringsArray) {
      const sql = strings.join('?');
      if (sql.includes('FROM "AccountingBankTransaction" b JOIN "AccountingAccount"'))
        return [{ movementId: o.movementId === undefined ? 'mv1' : o.movementId, balanceAfter: o.balanceAfter, type: 'BANK', holderType: o.holderType ?? 'COMPANY' }];
      if (sql.includes('COUNT(*)::int AS n FROM "AccountingAccount"')) return [{ n: o.banks ?? 1 }];
      if (sql.includes('SELECT m."entryId",m."date"')) return [{ entryId: 'e1', date: '2026-12-02', title: 'Mua dầu', party: 'Cây xăng ví dụ', category: 'Nhiên liệu' }];
      if (sql.includes('FROM "AccountingCashbook"')) return [{ account: 'ACB ví dụ', openingBalance: '1000000', openingDate: '2026-12-01' }];
      if (sql.includes('ORDER BY m."date"'))
        return [{ id: 'mv1', entryId: 'e1', date: '2026-12-02', createdAt: new Date('2026-12-02T03:00:00Z'), direction: 'OUT', amount: '200000', bankBalanceAfter: null, reversed: false, category: 'Nhiên liệu' }];
      if (sql.includes('FROM "User" u')) return [{ id: 'sa1' }];
      throw Error('unexpected query: ' + sql.slice(0, 80));
    },
    async $executeRaw() { return 0; },
  } as any;
}
async function pushes(o: Parameters<typeof fake>[0]) {
  const sent: any[] = [];
  await afterMatch(fake(o), actor, 'bt1', { push: async (...a) => { sent.push(a); }, emit: () => {} });
  return sent;
}

(async () => {
  // Book: 1.000.000 opening minus 200.000 = 800.000 after the movement.
  assert.equal((await pushes({ balanceAfter: '800000' })).length, 0, 'ACB matches the book: no push');
  const sent = await pushes({ balanceAfter: '750000' });
  assert.equal(sent.length, 1, 'mismatch: one push per SUPER_ADMIN');
  assert.equal(sent[0][0], 'sa1');
  assert.ok(sent[0][1].startsWith('LỆCH ngân hàng') && sent[0][1].includes('50.000'), sent[0][1]);
  assert.ok(sent[0][2].includes('ACB báo 750.000') && sent[0][2].includes('Sổ quỹ 800.000'), sent[0][2]);
  assert.deepEqual({ ...sent[0][3] }, { entryId: 'e1', movementId: 'mv1', bankTransactionId: 'bt1', type: 'ACCOUNTING_CASH' });
  assert.equal((await pushes({ balanceAfter: null })).length, 0, 'line without a balance: nothing to compare');
  assert.equal((await pushes({ balanceAfter: '750000', holderType: 'PERSONAL' })).length, 0, 'personal account is not the company cashbook');
  assert.equal((await pushes({ balanceAfter: '750000', banks: 2 })).length, 0, 'several company bank accounts: one cashbook cannot judge, stay silent');
  assert.equal((await pushes({ balanceAfter: '750000', movementId: null })).length, 0, 'unmatched line: nothing to compare');
  const broken = { async $queryRaw() { throw Error('db down'); }, async $executeRaw() { return 0; } } as any;
  await afterMatch(broken, actor, 'bt1', { push: async () => assert.fail('no push'), emit: () => {} }); // must not throw
  console.log('PASS: matched ACB line balance vs cashbook: push only on mismatch, only for the single company bank account, never throws');
})().catch((e) => { console.error(e); process.exitCode = 1; });
