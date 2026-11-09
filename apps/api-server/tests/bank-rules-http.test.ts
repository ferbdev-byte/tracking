/**
 * Làm lại Kế toán, đợt 5 — quy tắc cho dòng sao kê lặp lại. Real Express app, real login/JWT/roles, real PostgreSQL.
 * Proves: a rule only CLASSIFIES (no record, no money, no match); it labels the waiting lines it fits and, on import, the new
 * ones; it never touches a matched line, another account or another organisation; it never says PERSONAL (server and
 * database); the screen data says which rule labelled a line and one press undoes it; turning a rule off stops it; a second
 * press, five presses at once and two rules that disagree never label anything twice or wrongly; IT/EMPLOYEE are refused.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/bank-rules-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
process.env.NODE_ENV = 'development';
process.env.RATE_LIMIT_API = '100000';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `BR-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function api(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + '/accounting' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);
const sha = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `br-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `brb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    acct: await mk('acct', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id), it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  const account = async (who: string, body: Record<string, unknown>) => {
    const r = await api(who, 'POST', '/accounts', body);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data.id as string;
  };
  const acc1 = await account('sa', { name: 'ACB doanh nghiệp', bankName: 'ACB', accountLast4: '5678', bookTreatment: 'COMPANY' });
  const acc2 = await account('sa', { name: 'ACB vận hành', bankName: 'ACB', accountLast4: '4321', bookTreatment: 'COMPANY' });
  const accP = await account('sa', { name: 'ACB cá nhân kế toán', bankName: 'ACB', accountLast4: '1111', holderType: 'PERSONAL' });

  const importRows = async (who: string, accountId: string, rows: any[]) => {
    const r = await api(who, 'POST', '/bank/import', { accountId, rows, fileHash: sha() });
    assert.ok([200, 201].includes(r.status), `import: ${r.status} ${JSON.stringify(r.json)}`);
    return r.json;
  };
  const lineOf = async (reference: string) => ((await db.$queryRaw`SELECT "id","classification","classifiedByRuleId","movementId" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${reference}`) as any[])[0];
  const classifyHistory = async (id: string) => (await db.$queryRaw`SELECT "detail" FROM "AccountingBankHistory" WHERE "transactionId"=${id} AND "action"='CLASSIFY' ORDER BY "createdAt","id"`) as any[];
  const ruleRows = async (where = '') => ((await db.$queryRawUnsafe(`SELECT * FROM "AccountingBankRule" WHERE "organizationId"=$1 ${where}`, org.id)) as any[]);

  await importRows('sa', acc1, [
    { date: day(-5), reference: 'S1', direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING THANG 10/2026' },
    { date: day(-35), reference: 'S2', direction: 'OUT', amount: '11000', description: 'Phí SMS Banking tháng 09/2026' },
    { date: day(-4), reference: 'S3', direction: 'OUT', amount: '500000', description: 'Chuyen tien mua vat tu' },
    { date: day(-3), reference: 'S4', direction: 'IN', amount: '2000000', description: 'LE THANH DUY chuyen tien' },
    { date: day(-2), reference: 'S6', direction: 'OUT', amount: '22000', description: 'PHI SMS BANKING THANG 11' },
  ]);
  await importRows('sa', acc2, [{ date: day(-5), reference: 'S5', direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING THANG 10/2026' }]);
  const L = { s1: (await lineOf('S1')).id, s2: (await lineOf('S2')).id, s3: (await lineOf('S3')).id, s4: (await lineOf('S4')).id, s5: (await lineOf('S5')).id, s6: (await lineOf('S6')).id };

  // S6 is matched by hand to a recorded bank payment first: a rule must never touch a matched line
  {
    const id = randomUUID();
    const c = await api('acct', 'POST', '/entries', { id, kind: 'EXPENSE', title: 'Phí SMS', party: '', noParty: true, category: '', workplace: '', amount: '22000', date: day(-2), dueDate: '', note: '', missingDocumentReason: 'Phí ngân hàng' });
    assert.ok([200, 201].includes(c.status), JSON.stringify(c.json));
    let v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    assert.equal((await api('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: v, note: '' })).status, 200);
    v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    assert.equal((await api('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: v, amount: '22000', date: day(-2), method: 'BANK', reference: 'PC-SMS', note: '', bankBalanceAfter: '', accountId: acc1 })).status, 200);
    const m = await db.accountingMovement.findFirst({ where: { entryId: id, organizationId: org.id } });
    const r = await api('sa', 'POST', `/bank/${L.s6}/match`, { movementId: m.id, confirm: true, note: 'Khớp tay trước khi có quy tắc' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  }

  const ruleSms = { id: randomUUID(), accountId: acc1, direction: 'OUT', pattern: 'Phí SMS banking', classification: 'EXPENSE', fromLineId: L.s1 };

  await test('Access: unauthenticated 401; IT, EMPLOYEE and the accountant (statements are the SUPER_ADMIN\u2019s, 06/11/2026) 403 on list, save and turn off; nothing saved', async () => {
    const someRule = randomUUID();
    for (const [m, p, b] of [['GET', '/bank/rules', undefined], ['POST', '/bank/rules', ruleSms], ['POST', `/bank/rules/${someRule}/disable`, {}]] as const) {
      assert.equal((await api(null, m, p, b)).status, 401, `${m} ${p}`);
      for (const who of ['it', 'emp', 'acct']) assert.equal((await api(who, m, p, b)).status, 403, `${who} ${m} ${p}`);
    }
    assert.equal((await ruleRows()).length, 0);
    assert.equal((await lineOf('S1')).classification, 'UNCLASSIFIED');
  });

  await test('Refused: a PERSONAL rule, no label, a label that does not fit the direction, too few words, words not in the line', async () => {
    const bad = async (body: any, code?: string) => {
      const r = await api('sa', 'POST', '/bank/rules', { ...ruleSms, id: randomUUID(), ...body });
      assert.equal(r.status, 400, JSON.stringify(body) + ' ' + JSON.stringify(r.json));
      if (code) assert.equal(r.json.code, code);
    };
    await bad({ classification: 'PERSONAL' }, 'RULE_NO_PERSONAL');
    await bad({ classification: 'UNCLASSIFIED' });
    await bad({ classification: 'REVENUE' });
    await bad({ direction: 'IN', fromLineId: undefined });
    await bad({ pattern: 'ck' }, 'RULE_PATTERN');
    await bad({ pattern: 'phi chuyen tien' }, 'RULE_PATTERN');
    assert.equal((await ruleRows()).length, 0, 'nothing saved');
  });

  let smsRuleId = '';
  await test('Saving a rule labels the waiting lines it fits (the line first) — never a matched line or another account', async () => {
    const r = await api('sa', 'POST', '/bank/rules', ruleSms);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    smsRuleId = r.json.rule.id;
    assert.equal(smsRuleId, ruleSms.id);
    assert.equal(r.json.rule.pattern, 'phi sms banking', 'stored as accent-free words');
    assert.equal(r.json.classified, 2);
    for (const ref of ['S1', 'S2']) {
      const l = await lineOf(ref);
      assert.equal(l.classification, 'EXPENSE');
      assert.equal(l.classifiedByRuleId, smsRuleId);
      const h = await classifyHistory(l.id);
      assert.equal(h.length, 1);
      assert.deepEqual([h[0].detail.before, h[0].detail.after, h[0].detail.ruleId], ['UNCLASSIFIED', 'EXPENSE', smsRuleId]);
    }
    assert.equal((await lineOf('S3')).classification, 'UNCLASSIFIED', 'words not in the line');
    assert.equal((await lineOf('S5')).classification, 'UNCLASSIFIED', 'another account');
    const matched = await lineOf('S6');
    assert.equal(matched.classification, 'UNCLASSIFIED', 'a matched line keeps its record\'s meaning');
    assert.equal(matched.classifiedByRuleId, null);
    assert.ok(matched.movementId);
    const created = (await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=${org.id}`) as any[];
    assert.equal(created[0].n, 1, 'a rule creates no record (only the one recorded by hand for S6)');
    const audit = (await db.$queryRaw`SELECT "metadata" FROM "AuditLog" WHERE "organizationId"=${org.id} AND "action"='ACCOUNTING_BANK_RULE_CREATE'`) as any[];
    assert.equal(audit.length, 1);
  });

  await test('A second press returns the same rule and labels nothing again', async () => {
    const r = await api('sa', 'POST', '/bank/rules', ruleSms);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.already, true);
    assert.equal(r.json.classified, 0);
    assert.equal((await ruleRows()).length, 1);
    assert.equal((await classifyHistory(L.s1)).length, 1);
    assert.equal((await classifyHistory(L.s2)).length, 1);
  });

  let fundingRuleId = '';
  await test('Five presses at once (different ids, same words): one rule, the line labelled once; another label for the same words is refused', async () => {
    const body = () => ({ id: randomUUID(), accountId: acc1, direction: 'IN', pattern: 'LÊ THANH DUY', classification: 'FUNDING' });
    const all = await Promise.all(Array.from({ length: 5 }, () => api('sa', 'POST', '/bank/rules', body())));
    assert.deepEqual(all.map((r) => r.status).sort(), [200, 200, 200, 200, 201], JSON.stringify(all.map((r) => r.json)));
    const rules = await ruleRows(`AND "pattern"='le thanh duy'`);
    assert.equal(rules.length, 1);
    fundingRuleId = rules[0].id;
    assert.equal(all.reduce((n, r) => n + r.json.classified, 0), 1);
    const s4 = await lineOf('S4');
    assert.deepEqual([s4.classification, s4.classifiedByRuleId], ['FUNDING', fundingRuleId]);
    assert.equal((await classifyHistory(L.s4)).length, 1);
    const sameId = { id: randomUUID(), accountId: acc1, direction: 'OUT', pattern: 'mua vat tu', classification: 'PURCHASE' };
    const twins = await Promise.all(Array.from({ length: 5 }, () => api('sa', 'POST', '/bank/rules', sameId)));
    assert.equal(twins.filter((r) => r.status === 201).length, 1, JSON.stringify(twins.map((r) => [r.status, r.json])));
    assert.equal((await ruleRows(`AND "pattern"='mua vat tu'`)).length, 1);
    assert.equal((await classifyHistory(L.s3)).length, 1, 'S3 labelled once by the purchase rule');
    const other = await api('sa', 'POST', '/bank/rules', { ...body(), classification: 'REVENUE' });
    assert.equal(other.status, 409);
    assert.equal(other.json.code, 'RULE_EXISTS');
  });

  await test('The screens see which rule labelled a line (list with counts; the worklist line carries the rule)', async () => {
    const r = await api('sa', 'GET', '/bank/rules');
    assert.equal(r.status, 200);
    const byPattern = new Map(r.json.data.map((x: any) => [x.pattern, x]));
    assert.equal((byPattern.get('phi sms banking') as any)?.lines, 2);
    assert.equal((byPattern.get('le thanh duy') as any)?.lines, 1);
    assert.equal((byPattern.get('phi sms banking') as any)?.accountName, 'ACB doanh nghiệp');
    assert.equal((await api('sa', 'GET', '/bank/rules')).json.data.length, 3, 'SUPER_ADMIN sees the same rules');
    const w = await api('sa', 'GET', '/bank/worklist');
    assert.equal(w.status, 200);
    const line = w.json.classifiedNotBooked.items.find((l: any) => l.id === L.s1);
    assert.equal(line?.ruleId, smsRuleId);
    assert.equal(line?.rulePattern, 'phi sms banking');
    assert.equal(w.json.funding.items.find((l: any) => l.id === L.s4)?.ruleId, fundingRuleId);
  });

  await test('Another organisation: sees no rule; cannot save a rule on our account, turn ours off or undo our lines (404)', async () => {
    assert.deepEqual((await api('saB', 'GET', '/bank/rules')).json.data, []);
    assert.equal((await api('saB', 'POST', '/bank/rules', { ...ruleSms, id: randomUUID(), fromLineId: undefined })).status, 404);
    assert.equal((await api('saB', 'POST', `/bank/rules/${smsRuleId}/disable`, {})).status, 404);
    assert.equal((await api('saB', 'POST', '/bank/classify', { ids: [L.s1], classification: 'UNCLASSIFIED' })).status, 404);
    assert.equal((await ruleRows(`AND "disabledAt" IS NULL`)).length, 3);
    assert.equal((await lineOf('S1')).classifiedByRuleId, smsRuleId);
  });

  await test('Import: new lines the rules fit are labelled (bank history IMPORT + CLASSIFY by the rule); importing the file again changes nothing', async () => {
    const rows = [
      { date: day(-1), reference: 'S7', direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING THANG 11/2026' },
      { date: day(-1), reference: 'S8', direction: 'OUT', amount: '300000', description: 'Tien an trua cong trinh' },
    ];
    const first = await importRows('sa', acc1, rows);
    assert.equal(first.imported, 2);
    assert.equal(first.autoClassified, 1);
    const s7 = await lineOf('S7');
    assert.deepEqual([s7.classification, s7.classifiedByRuleId], ['EXPENSE', smsRuleId]);
    assert.equal((await lineOf('S8')).classification, 'UNCLASSIFIED');
    // Both rows are written in the import's one transaction, so they share "createdAt" (NOW() is the transaction start):
    // their order is not observable. Check exactly one of each, and what the CLASSIFY row says.
    const trail = (await db.$queryRaw`SELECT "action","detail" FROM "AccountingBankHistory" WHERE "transactionId"=${s7.id}`) as any[];
    assert.deepEqual(trail.map((t) => t.action).sort(), ['CLASSIFY', 'IMPORT']);
    const byRule = trail.find((t) => t.action === 'CLASSIFY').detail;
    assert.deepEqual([byRule.before, byRule.after, byRule.ruleId], ['UNCLASSIFIED', 'EXPENSE', smsRuleId]);
    const again = await importRows('sa', acc1, rows);
    assert.deepEqual([again.imported, again.duplicate, again.autoClassified], [0, 2, 0]);
    assert.equal((await classifyHistory(s7.id)).length, 1);
  });

  await test('One press undoes a rule\'s label (back to unclassified, rule id cleared in the same statement); pressing again changes nothing', async () => {
    const s7 = await lineOf('S7');
    const r = await api('sa', 'POST', '/bank/classify', { ids: [s7.id], classification: 'UNCLASSIFIED' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.updated, 1);
    const after = await lineOf('S7');
    assert.deepEqual([after.classification, after.classifiedByRuleId], ['UNCLASSIFIED', null]);
    const h = await classifyHistory(s7.id);
    assert.equal(h.length, 2);
    assert.equal(h[1].detail.replacesRuleId, smsRuleId);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s7.id], classification: 'UNCLASSIFIED' })).json.unchanged, 1);
    const w = await api('sa', 'GET', '/bank/worklist');
    assert.ok(w.json.unclassified.items.some((l: any) => l.id === s7.id && l.ruleId === null), 'back in "Chưa phân loại"');
    // a person confirming a rule's label takes it over (the rule id goes, the label stays)
    const s2 = await api('sa', 'POST', '/bank/classify', { ids: [L.s2], classification: 'EXPENSE' });
    assert.equal(s2.json.updated, 1);
    assert.deepEqual([(await lineOf('S2')).classification, (await lineOf('S2')).classifiedByRuleId], ['EXPENSE', null]);
  });

  await test('Saving the same rule again from one line labels only that line (never other lines set back by hand)', async () => {
    const s7 = await lineOf('S7');
    const r = await api('sa', 'POST', '/bank/rules', { ...ruleSms, id: randomUUID(), fromLineId: s7.id });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual([r.json.already, r.json.classified, r.json.rule.id], [true, 1, smsRuleId]);
    assert.deepEqual([(await lineOf('S7')).classification, (await lineOf('S7')).classifiedByRuleId], ['EXPENSE', smsRuleId]);
    assert.equal((await ruleRows(`AND "pattern"='phi sms banking'`)).length, 1, 'no second rule');
    // set it back again for the next case
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s7.id], classification: 'UNCLASSIFIED' })).json.updated, 1);
  });

  await test('Turning a rule off stops it for new lines, keeps what it labelled, and lets the same words be saved again', async () => {
    const off = await api('sa', 'POST', `/bank/rules/${smsRuleId}/disable`, {});
    assert.equal(off.status, 200);
    assert.equal(off.json.already, false);
    assert.equal((await api('sa', 'POST', `/bank/rules/${smsRuleId}/disable`, {})).json.already, true);
    const imp = await importRows('sa', acc1, [{ date: day(-1), reference: 'S9', direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING THANG 12' }]);
    assert.equal(imp.autoClassified, 0);
    assert.equal((await lineOf('S9')).classification, 'UNCLASSIFIED');
    assert.deepEqual([(await lineOf('S1')).classification, (await lineOf('S1')).classifiedByRuleId], ['EXPENSE', smsRuleId]);
    assert.ok(!(await api('sa', 'GET', '/bank/rules')).json.data.some((x: any) => x.id === smsRuleId), 'no longer listed');
    const again = await api('sa', 'POST', '/bank/rules', { ...ruleSms, id: randomUUID(), fromLineId: L.s5, accountId: acc2 });
    assert.equal(again.status, 201, 'other account, same words');
    const same = await api('sa', 'POST', '/bank/rules', { ...ruleSms, id: randomUUID(), fromLineId: undefined });
    assert.equal(same.status, 201, JSON.stringify(same.json));
    assert.equal(same.json.classified, 2, 'S7 (undone before) and S9 are labelled by the new rule — the person asked again');
  });

  await test('Two rules that disagree on a line leave it for the person; a line only one rule fits is labelled', async () => {
    const mkRule = async (pattern: string, classification: string) => {
      const r = await api('sa', 'POST', '/bank/rules', { id: randomUUID(), accountId: acc2, direction: 'OUT', pattern, classification });
      assert.equal(r.status, 201, JSON.stringify(r.json));
    };
    await mkRule('dich vu', 'EXPENSE');
    await mkRule('phi dich vu ky thuat', 'PURCHASE');
    const imp = await importRows('sa', acc2, [
      { date: day(-1), reference: 'S10', direction: 'OUT', amount: '90000', description: 'PHI DICH VU KY THUAT T11' },
      { date: day(-1), reference: 'S11', direction: 'OUT', amount: '80000', description: 'DICH VU VE SINH' },
    ]);
    assert.equal(imp.autoClassified, 1);
    assert.equal((await lineOf('S10')).classification, 'UNCLASSIFIED');
    assert.equal((await lineOf('S11')).classification, 'EXPENSE');
  });

  await test('A personal account: the accountant cannot save a rule on it (403, statements are the SUPER_ADMIN\u2019s); the SUPER_ADMIN can', async () => {
    await importRows('sa', accP, [{ date: day(-1), reference: 'P1', direction: 'OUT', amount: '15000', description: 'PHI QUAN LY TAI KHOAN' }]);
    const body = { id: randomUUID(), accountId: accP, direction: 'OUT', pattern: 'phi quan ly tai khoan', classification: 'EXPENSE' };
    const acct = await api('acct', 'POST', '/bank/rules', body);
    assert.equal(acct.status, 403); assert.equal(acct.json.code, 'OWNER_ONLY');
    const sa = await api('sa', 'POST', '/bank/rules', body);
    assert.equal(sa.status, 201, JSON.stringify(sa.json));
    assert.equal(sa.json.classified, 1);
  });

  await test('The database itself refuses a PERSONAL rule, a label that does not fit, and a rule id on a personal or unclassified line', async () => {
    const insert = (direction: string, label: string) => db.$executeRawUnsafe(`INSERT INTO "AccountingBankRule" ("id","organizationId","accountId","direction","pattern","classification","createdBy") VALUES ($1,$2,$3,$4,'tu choi',$5,$6)`, randomUUID(), org.id, acc1, direction, label, users.acct.id);
    await assert.rejects(insert('OUT', 'PERSONAL'));
    await assert.rejects(insert('IN', 'EXPENSE'));
    const s1 = await lineOf('S1');
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingBankTransaction" SET "classification"='PERSONAL' WHERE "id"=$1`, s1.id));
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingBankTransaction" SET "classification"='UNCLASSIFIED' WHERE "id"=$1`, s1.id));
    assert.equal((await lineOf('S1')).classification, 'EXPENSE');
  });
}

main()
  .catch((error) => { console.error(error); results.push(['main', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
